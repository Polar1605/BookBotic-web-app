import { NextRequest, NextResponse } from 'next/server'
import { clerkClient } from '@clerk/nextjs/server'
import { google } from 'googleapis'
import { createAdminSupabaseClient } from '@/Backend/supabase-admin'
import { verifyWebhookSecret } from '@/Backend/verify-webhook-secret'
import { checkWithinBusinessHours } from '@/Backend/business-hours'
import { recordCallOutcome } from '@/Backend/call-outcome'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const unauthorized = verifyWebhookSecret(req)
  if (unauthorized) return unauthorized

  const { userId } = await params
  const body = await req.json()
  const { date, time, customer_name, phone_number, service_id, conversation_id } = body

  if (!service_id) {
    return NextResponse.json({ error: 'service_id is required. Please ask the customer which service they want.' }, { status: 400 })
  }
  if (!date || !time || !customer_name || !phone_number) {
    return NextResponse.json({ error: 'date, time, customer_name, and phone_number are all required.' }, { status: 400 })
  }

  const admin = createAdminSupabaseClient()

  // Fetch tenant to get elevenlabs_agent_id
  const { data: tenant, error: tenantErr } = await admin
    .from('tenants')
    .select('elevenlabs_agent_id')
    .eq('id', userId)
    .maybeSingle()
  if (tenantErr) return NextResponse.json({ error: tenantErr.message }, { status: 500 })
  if (!tenant?.elevenlabs_agent_id) {
    return NextResponse.json({ error: 'Agent not found for this user' }, { status: 404 })
  }

  // Fetch service to get duration. Scoped to this tenant's agent so one tenant can
  // never book against another tenant's service (name/duration).
  const { data: service, error: serviceErr } = await admin
    .from('services')
    .select('id, name, duration')
    .eq('id', service_id)
    .eq('elevenlabs_agent_id', tenant.elevenlabs_agent_id)
    .maybeSingle()
  if (serviceErr) return NextResponse.json({ error: serviceErr.message }, { status: 500 })
  if (!service) {
    return NextResponse.json({ error: 'Service not found. Please call get_services and use a valid service ID.' }, { status: 404 })
  }

  const duration_minutes: number = service.duration ?? 60

  const hoursCheck = await checkWithinBusinessHours(admin, tenant.elevenlabs_agent_id, date, time, duration_minutes)
  if (!hoursCheck.ok) {
    return NextResponse.json({ error: hoursCheck.message }, { status: 409 })
  }

  // Connect to Google Calendar
  const clerk = await clerkClient()
  const { data: tokens } = await clerk.users.getUserOauthAccessToken(userId, 'google')
  if (!tokens.length) {
    return NextResponse.json({ error: 'Google Calendar not connected' }, { status: 401 })
  }

  const auth = new google.auth.OAuth2()
  auth.setCredentials({ access_token: tokens[0].token })
  const calendar = google.calendar({ version: 'v3', auth })

  const calInfo = await calendar.calendars.get({ calendarId: 'primary' })
  const tz = calInfo.data.timeZone ?? 'UTC'

  const scheduledAtUtc = localToUtc(`${date}T${time}:00`, tz)
  const startUtc = new Date(scheduledAtUtc)
  const endUtc = new Date(startUtc.getTime() + duration_minutes * 60000)

  // Verify the requested slot doesn't overlap an existing calendar event
  const { data: freebusy } = await calendar.freebusy.query({
    requestBody: {
      timeMin: startUtc.toISOString(),
      timeMax: endUtc.toISOString(),
      items: [{ id: 'primary' }],
    },
  })
  const conflicts = freebusy.calendars?.primary?.busy ?? []
  if (conflicts.length > 0) {
    return NextResponse.json({
      error: `That time is not available — it overlaps an existing booking (${service.name} takes ${duration_minutes} minutes). Call check_availability again and choose a different time.`,
    }, { status: 409 })
  }

  const eventRes = await calendar.events.insert({
    calendarId: 'primary',
    requestBody: {
      summary: `${service.name} - ${customer_name}`,
      start: { dateTime: startUtc.toISOString() },
      end: { dateTime: endUtc.toISOString() },
    },
  })

  const googleEventId = eventRes.data.id ?? null

  // Insert booking record into Supabase
  const { error: bookingErr } = await admin
    .from('bookings')
    .insert({
      elevenlabs_agent_id: tenant.elevenlabs_agent_id,
      service: service.name,
      customer_name,
      scheduled_at: localWallClockIso(date, time),
      phone_numer: parseInt(phone_number.replace(/\D/g, ''), 10) || null,
      google_event_id: googleEventId,
      status: 'confirmed',
      elevenlabs_conversation_id: conversation_id ?? null,
    })

  if (bookingErr) {
    console.error('Failed to save booking record:', bookingErr)
    // Calendar event already created — return success but note the DB issue
    return NextResponse.json({
      result: `Appointment booked for ${customer_name} on ${date} at ${time} for ${service.name} (${duration_minutes} min). Note: booking record could not be saved: ${bookingErr.message}`,
    })
  }

  await recordCallOutcome(admin, tenant.elevenlabs_agent_id, conversation_id, 'booked', {
    name: customer_name,
    phone: phone_number,
  })

  return NextResponse.json({
    result: `Appointment booked for ${customer_name} on ${date} at ${time} for ${service.name} (${duration_minutes} min).`,
  })
}

// Stores the Singapore wall-clock date/time as-is (no UTC conversion), so Supabase
// displays the actual local appointment time instead of a UTC-shifted instant.
function localWallClockIso(date: string, time: string): string {
  return new Date(`${date}T${time}:00Z`).toISOString()
}

function localToUtc(localStr: string, tz: string): string {
  const asIfUtc = new Date(localStr + 'Z')
  const formatted = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false,
  }).format(asIfUtc)
  // en-CA gives "YYYY-MM-DD, HH:MM:SS" — append Z so it's parsed as UTC regardless of system timezone
  const localAsUtc = new Date(formatted.replace(', ', 'T') + 'Z')
  const offsetMs = asIfUtc.getTime() - localAsUtc.getTime()
  return new Date(asIfUtc.getTime() + offsetMs).toISOString()
}

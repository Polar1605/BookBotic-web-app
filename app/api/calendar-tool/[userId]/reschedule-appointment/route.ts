import { NextRequest, NextResponse } from 'next/server'
import { clerkClient } from '@clerk/nextjs/server'
import { google } from 'googleapis'
import { createAdminSupabaseClient } from '@/Backend/supabase-admin'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const { userId } = await params
  const body = await req.json()
  const { google_event_id, date, time, service_id } = body

  if (!google_event_id || !date || !time) {
    return NextResponse.json({ error: 'google_event_id, date, and time are all required. Call get_bookings first to retrieve the google_event_id.' }, { status: 400 })
  }

  const admin = createAdminSupabaseClient()

  // Find the existing booking
  const { data: booking, error: fetchErr } = await admin
    .from('bookings')
    .select('id, customer_name, phone_numer, service_id, status')
    .eq('google_event_id', google_event_id)
    .maybeSingle()

  if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 })
  if (!booking) return NextResponse.json({ error: 'Booking not found. Call get_bookings first to retrieve a valid google_event_id.' }, { status: 404 })
  if (booking.status === 'cancelled') {
    return NextResponse.json({ error: 'That appointment is already cancelled — there is nothing to reschedule. Call book_appointment to make a new booking instead.' }, { status: 400 })
  }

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

  // Fetch service to get duration (use the new service_id if the customer is switching services, otherwise keep the original)
  const effectiveServiceId = service_id || booking.service_id
  const { data: service, error: serviceErr } = await admin
    .from('services')
    .select('id, name, duration')
    .eq('id', effectiveServiceId)
    .maybeSingle()
  if (serviceErr) return NextResponse.json({ error: serviceErr.message }, { status: 500 })
  if (!service) {
    return NextResponse.json({ error: 'Service not found. Please call get_services and use a valid service ID.' }, { status: 404 })
  }

  const duration_minutes: number = service.duration ?? 60

  // Connect to Google Calendar
  const clerk = await clerkClient()
  const { data: tokens } = await clerk.users.getUserOauthAccessToken(userId, 'google')
  if (!tokens.length) {
    return NextResponse.json({ error: 'Google Calendar not connected' }, { status: 401 })
  }

  const auth = new google.auth.OAuth2()
  auth.setCredentials({ access_token: tokens[0].token })
  const calendar = google.calendar({ version: 'v3', auth })

  // Cancel the old event and mark the old booking cancelled first, so a stale
  // hold on the original slot can never block checking/booking the new one.
  try {
    await calendar.events.delete({ calendarId: 'primary', eventId: google_event_id })
  } catch (calErr: any) {
    if (calErr?.code !== 410 && calErr?.status !== 404) {
      return NextResponse.json({ error: `Failed to cancel the original appointment: ${calErr.message}` }, { status: 500 })
    }
  }

  const { error: cancelErr } = await admin
    .from('bookings')
    .update({ status: 'cancelled' })
    .eq('id', booking.id)
  if (cancelErr) return NextResponse.json({ error: cancelErr.message }, { status: 500 })

  const calInfo = await calendar.calendars.get({ calendarId: 'primary' })
  const tz = calInfo.data.timeZone ?? 'UTC'

  const scheduledAtUtc = localToUtc(`${date}T${time}:00`, tz)
  const startUtc = new Date(scheduledAtUtc)
  const endUtc = new Date(startUtc.getTime() + duration_minutes * 60000)

  // Verify the new slot doesn't overlap another existing event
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
      error: `The original appointment has been cancelled, but the new requested time is not available — it overlaps an existing booking (${service.name} takes ${duration_minutes} minutes). Call check_availability and then book_appointment with a new time to finish rescheduling.`,
    }, { status: 409 })
  }

  const eventRes = await calendar.events.insert({
    calendarId: 'primary',
    requestBody: {
      summary: `${service.name} - ${booking.customer_name}`,
      start: { dateTime: startUtc.toISOString() },
      end: { dateTime: endUtc.toISOString() },
    },
  })

  const googleEventId = eventRes.data.id ?? null

  const { error: bookingErr } = await admin
    .from('bookings')
    .insert({
      elevenlabs_agent_id: tenant.elevenlabs_agent_id,
      service_id: service.id,
      customer_name: booking.customer_name,
      scheduled_at: startUtc.toISOString(),
      phone_numer: booking.phone_numer,
      google_event_id: googleEventId,
      status: 'confirmed',
    })

  if (bookingErr) {
    console.error('Failed to save rescheduled booking record:', bookingErr)
    return NextResponse.json({
      result: `Appointment rescheduled for ${booking.customer_name} to ${date} at ${time} for ${service.name} (${duration_minutes} min). Note: booking record could not be saved: ${bookingErr.message}`,
    })
  }

  return NextResponse.json({
    result: `Appointment rescheduled for ${booking.customer_name} to ${date} at ${time} for ${service.name} (${duration_minutes} min). The original appointment has been cancelled.`,
  })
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

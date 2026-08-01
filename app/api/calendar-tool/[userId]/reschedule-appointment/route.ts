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
  const { google_event_id, date, time, service_id, phone_number, old_service, current_date, conversation_id } = body

  if (!date || !time || !phone_number) {
    return NextResponse.json({ error: 'date, time, and phone_number are all required.' }, { status: 400 })
  }
  if (!google_event_id && !old_service) {
    return NextResponse.json({ error: 'Either google_event_id or old_service is required to identify the existing booking. Ask the customer which service their current appointment is for.' }, { status: 400 })
  }

  const admin = createAdminSupabaseClient()

  const phoneDigits = parseInt(String(phone_number).replace(/\D/g, ''), 10)
  if (isNaN(phoneDigits)) {
    return NextResponse.json({ error: 'Invalid phone number.' }, { status: 400 })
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

  // Find the existing booking: either directly by google_event_id, or deterministically
  // by phone number + service name (scoped to this agent), disambiguating ties with current_date.
  let booking: { id: string; customer_name: string; phone_numer: number; service: string; status: string; google_event_id: string } | null = null

  if (google_event_id) {
    const { data, error: fetchErr } = await admin
      .from('bookings')
      .select('id, customer_name, phone_numer, service, status, google_event_id')
      .eq('google_event_id', google_event_id)
      .eq('elevenlabs_agent_id', tenant.elevenlabs_agent_id)
      .maybeSingle()
    if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 })
    booking = data
  } else {
    const { data: matches, error: matchErr } = await admin
      .from('bookings')
      .select('id, customer_name, phone_numer, service, status, google_event_id, scheduled_at')
      .eq('elevenlabs_agent_id', tenant.elevenlabs_agent_id)
      .eq('phone_numer', phoneDigits)
      .eq('status', 'confirmed')
      .ilike('service', old_service)
      .order('scheduled_at', { ascending: true })
    if (matchErr) return NextResponse.json({ error: matchErr.message }, { status: 500 })

    let candidates = matches ?? []
    if (current_date && candidates.length > 1) {
      candidates = candidates.filter((b) => b.scheduled_at.slice(0, 10) === current_date)
    }

    if (candidates.length === 0) {
      return NextResponse.json({ error: 'No matching confirmed booking found for that phone number and service. Confirm the details with the customer, or call get_bookings to see what is on file.' }, { status: 404 })
    }
    if (candidates.length > 1) {
      return NextResponse.json({
        error: 'Multiple bookings match that phone number and service. Ask the customer what date their current appointment is on, then call again with current_date set.',
        candidates: candidates.map((b) => ({ scheduled_at: b.scheduled_at, service: b.service })),
      }, { status: 409 })
    }
    booking = candidates[0]
  }

  if (!booking) return NextResponse.json({ error: 'Booking not found. Confirm the details with the customer, or call get_bookings to see what is on file.' }, { status: 404 })
  if (booking.status === 'cancelled') {
    return NextResponse.json({ error: 'That appointment is already cancelled — there is nothing to reschedule. Call book_appointment to make a new booking instead.' }, { status: 400 })
  }
  if (booking.phone_numer !== phoneDigits) {
    return NextResponse.json({ error: 'That phone number does not match the booking found. Please re-confirm the phone number and booking details with the customer.' }, { status: 400 })
  }

  // Fetch service to get duration: use the new service_id if the customer is switching services,
  // otherwise look up the original service by name, scoped to this agent
  let service: { id: string; name: string; duration: number } | null = null
  if (service_id) {
    const { data, error: serviceErr } = await admin
      .from('services')
      .select('id, name, duration')
      .eq('id', service_id)
      .eq('elevenlabs_agent_id', tenant.elevenlabs_agent_id)
      .maybeSingle()
    if (serviceErr) return NextResponse.json({ error: serviceErr.message }, { status: 500 })
    service = data
  } else {
    const { data, error: serviceErr } = await admin
      .from('services')
      .select('id, name, duration')
      .eq('name', booking.service)
      .eq('elevenlabs_agent_id', tenant.elevenlabs_agent_id)
      .limit(1)
      .maybeSingle()
    if (serviceErr) return NextResponse.json({ error: serviceErr.message }, { status: 500 })
    service = data
  }
  if (!service) {
    return NextResponse.json({ error: `Could not find the original service ("${booking.service}") — it may have been renamed or removed. Call get_services and ask the customer to confirm which service they want, then pass its service_id.` }, { status: 404 })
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

  // The appointment being moved still holds its original slot, so read its real times
  // and subtract them from the busy blocks before judging whether the new slot is free.
  // Checking BEFORE deleting is what keeps a failed reschedule non-destructive: the
  // customer's existing booking survives instead of being cancelled with no replacement.
  let oldInterval: Interval | null = null
  try {
    const { data: oldEvent } = await calendar.events.get({
      calendarId: 'primary',
      eventId: booking.google_event_id,
    })
    if (oldEvent.start?.dateTime && oldEvent.end?.dateTime) {
      oldInterval = {
        start: new Date(oldEvent.start.dateTime).getTime(),
        end: new Date(oldEvent.end.dateTime).getTime(),
      }
    }
  } catch {
    // Event already gone from Calendar — there is no old hold to discount.
  }

  const { data: freebusy } = await calendar.freebusy.query({
    requestBody: {
      timeMin: startUtc.toISOString(),
      timeMax: endUtc.toISOString(),
      items: [{ id: 'primary' }],
    },
  })
  const conflicts = (freebusy.calendars?.primary?.busy ?? [])
    .flatMap((b) =>
      subtractInterval({ start: new Date(b.start!).getTime(), end: new Date(b.end!).getTime() }, oldInterval)
    )
    .filter((r) => r.end > r.start && r.start < endUtc.getTime() && r.end > startUtc.getTime())

  if (conflicts.length > 0) {
    return NextResponse.json({
      error: `That time is not available — it overlaps a different existing booking (${service.name} takes ${duration_minutes} minutes). The customer's original appointment has NOT been changed and is still confirmed. Call check_availability and then call reschedule_appointment again with a different time.`,
    }, { status: 409 })
  }

  // The new slot is genuinely free, so it is now safe to release the original one.
  try {
    await calendar.events.delete({ calendarId: 'primary', eventId: booking.google_event_id })
  } catch (calErr) {
    const err = calErr as GoogleApiError
    if (err?.code !== 410 && err?.status !== 404) {
      return NextResponse.json({ error: `Failed to cancel the original appointment: ${err?.message}` }, { status: 500 })
    }
  }

  const { error: cancelErr } = await admin
    .from('bookings')
    .update({ status: 'cancelled' })
    .eq('id', booking.id)
  if (cancelErr) return NextResponse.json({ error: cancelErr.message }, { status: 500 })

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
      service: service.name,
      customer_name: booking.customer_name,
      scheduled_at: localWallClockIso(date, time),
      phone_numer: booking.phone_numer,
      google_event_id: googleEventId,
      status: 'confirmed',
      elevenlabs_conversation_id: conversation_id ?? null,
    })

  if (bookingErr) {
    console.error('Failed to save rescheduled booking record:', bookingErr)
    return NextResponse.json({
      result: `Appointment rescheduled for ${booking.customer_name} to ${date} at ${time} for ${service.name} (${duration_minutes} min). Note: booking record could not be saved: ${bookingErr.message}`,
    })
  }

  // Only this call is stamped. The call that originally made the appointment is deliberately
  // left alone: the appointment still exists, it just moved, so that call is still a booking.
  await recordCallOutcome(admin, tenant.elevenlabs_agent_id, conversation_id, 'rescheduled', {
    name: booking.customer_name,
    phone: booking.phone_numer,
  })

  return NextResponse.json({
    result: `Appointment rescheduled for ${booking.customer_name} to ${date} at ${time} for ${service.name} (${duration_minutes} min). The original appointment has been cancelled.`,
  })
}

type Interval = { start: number; end: number }

// googleapis rejects with an error carrying an HTTP code rather than a typed class,
// so this is the shape we actually read off it. Optional throughout because a
// non-Google failure (network, abort) lands in the same catch.
type GoogleApiError = { code?: number; status?: number; message?: string } | null | undefined

// Removes `cut` from `block`, returning whatever busy time is left over. Used to
// discount the appointment being rescheduled from its own conflict check.
function subtractInterval(block: Interval, cut: Interval | null): Interval[] {
  if (!cut || cut.end <= block.start || cut.start >= block.end) return [block]
  const remaining: Interval[] = []
  if (block.start < cut.start) remaining.push({ start: block.start, end: cut.start })
  if (cut.end < block.end) remaining.push({ start: cut.end, end: block.end })
  return remaining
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

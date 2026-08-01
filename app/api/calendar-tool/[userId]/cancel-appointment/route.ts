import { NextRequest, NextResponse } from 'next/server'
import { clerkClient } from '@clerk/nextjs/server'
import { google } from 'googleapis'
import { createAdminSupabaseClient } from '@/Backend/supabase-admin'
import { verifyWebhookSecret } from '@/Backend/verify-webhook-secret'
import { recordCallOutcome, markBookingCallCancelled } from '@/Backend/call-outcome'

// googleapis rejects with an error carrying an HTTP code rather than a typed class,
// so this is the shape we actually read off it. Optional throughout because a
// non-Google failure (network, abort) lands in the same catch.
type GoogleApiError = { code?: number; status?: number; message?: string } | null | undefined

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const unauthorized = verifyWebhookSecret(req)
  if (unauthorized) return unauthorized

  const { userId } = await params
  const { google_event_id, phone_number, service, date, conversation_id } = await req.json()

  if (!phone_number) {
    return NextResponse.json({ error: 'phone_number is required.' }, { status: 400 })
  }
  if (!google_event_id && !service) {
    return NextResponse.json({ error: 'Either google_event_id or service is required to identify the booking. Ask the customer which service the appointment is for.' }, { status: 400 })
  }

  const admin = createAdminSupabaseClient()

  const phoneDigits = parseInt(String(phone_number).replace(/\D/g, ''), 10)
  if (isNaN(phoneDigits)) {
    return NextResponse.json({ error: 'Invalid phone number.' }, { status: 400 })
  }

  const { data: tenant, error: tenantErr } = await admin
    .from('tenants')
    .select('elevenlabs_agent_id')
    .eq('id', userId)
    .maybeSingle()
  if (tenantErr) return NextResponse.json({ error: tenantErr.message }, { status: 500 })
  if (!tenant?.elevenlabs_agent_id) {
    return NextResponse.json({ error: 'Agent not found for this user' }, { status: 404 })
  }

  // Find the booking record: either directly by google_event_id, or deterministically
  // by phone number + service name (scoped to this agent), disambiguating ties with date.
  let booking: { id: string; customer_name: string; scheduled_at: string; status: string; phone_numer: number; google_event_id: string; elevenlabs_conversation_id: string | null } | null = null

  if (google_event_id) {
    const { data, error: fetchErr } = await admin
      .from('bookings')
      .select('id, customer_name, scheduled_at, status, phone_numer, google_event_id, elevenlabs_conversation_id')
      .eq('google_event_id', google_event_id)
      .eq('elevenlabs_agent_id', tenant.elevenlabs_agent_id)
      .maybeSingle()
    if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 })
    booking = data
  } else {
    const { data: matches, error: matchErr } = await admin
      .from('bookings')
      .select('id, customer_name, scheduled_at, status, phone_numer, google_event_id, elevenlabs_conversation_id')
      .eq('elevenlabs_agent_id', tenant.elevenlabs_agent_id)
      .eq('phone_numer', phoneDigits)
      .eq('status', 'confirmed')
      .ilike('service', service)
      .order('scheduled_at', { ascending: true })
    if (matchErr) return NextResponse.json({ error: matchErr.message }, { status: 500 })

    let candidates = matches ?? []
    if (date && candidates.length > 1) {
      candidates = candidates.filter((b) => b.scheduled_at.slice(0, 10) === date)
    }

    if (candidates.length === 0) {
      return NextResponse.json({ error: 'No matching confirmed booking found for that phone number and service. Confirm the details with the customer, or call get_bookings to see what is on file.' }, { status: 404 })
    }
    if (candidates.length > 1) {
      return NextResponse.json({
        error: 'Multiple bookings match that phone number and service. Ask the customer what date the appointment is on, then call again with date set.',
        candidates: candidates.map((b) => ({ scheduled_at: b.scheduled_at })),
      }, { status: 409 })
    }
    booking = candidates[0]
  }

  if (!booking) return NextResponse.json({ error: 'Booking not found.' }, { status: 404 })
  if (booking.status === 'cancelled') {
    return NextResponse.json({ result: 'This appointment is already cancelled.' })
  }
  if (booking.phone_numer !== phoneDigits) {
    return NextResponse.json({ error: 'That phone number does not match the booking found. Please re-confirm the phone number and booking details with the customer.' }, { status: 400 })
  }

  // Delete from Google Calendar
  const clerk = await clerkClient()
  const { data: tokens } = await clerk.users.getUserOauthAccessToken(userId, 'google')
  if (!tokens.length) {
    return NextResponse.json({ error: 'Google Calendar not connected.' }, { status: 401 })
  }

  const auth = new google.auth.OAuth2()
  auth.setCredentials({ access_token: tokens[0].token })
  const calendar = google.calendar({ version: 'v3', auth })

  try {
    await calendar.events.delete({ calendarId: 'primary', eventId: booking.google_event_id })
  } catch (calErr) {
    // If the event is already gone from Calendar, still mark it cancelled in DB
    const err = calErr as GoogleApiError
    if (err?.code !== 410 && err?.status !== 404) {
      return NextResponse.json({ error: `Failed to delete calendar event: ${err?.message}` }, { status: 500 })
    }
  }

  // Mark as cancelled in Supabase
  const { error: updateErr } = await admin
    .from('bookings')
    .update({ status: 'cancelled' })
    .eq('id', booking.id)

  if (updateErr) return NextResponse.json({ error: updateErr.message }, { status: 500 })

  // Two separate calls are affected. First the one that originally made this booking: it no
  // longer counts as a booking. Then this call, which is a cancellation rather than a missed
  // booking opportunity. When both are the same conversation (booked and cancelled in one
  // call), the second write wins and the call reads as a cancellation.
  await markBookingCallCancelled(admin, tenant.elevenlabs_agent_id, booking.elevenlabs_conversation_id)
  await recordCallOutcome(admin, tenant.elevenlabs_agent_id, conversation_id, 'cancelled', {
    name: booking.customer_name,
    phone: booking.phone_numer,
  })

  return NextResponse.json({
    result: `Appointment for ${booking.customer_name} on ${booking.scheduled_at} has been cancelled.`,
  })
}

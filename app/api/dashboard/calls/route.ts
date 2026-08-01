import { auth } from '@clerk/nextjs/server'
import { createServerSupabaseClient } from '@/Backend/supabase-server'
import { createAdminSupabaseClient } from '@/Backend/supabase-admin'
import { BOOKED_CALL_FILTER, NON_OPPORTUNITY_OUTCOMES } from '@/Backend/call-outcome'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 100

export async function GET(req: Request) {
  const { userId } = await auth()
  if (!userId) {
    return new Response(JSON.stringify({ error: 'Not authenticated' }), { status: 401 })
  }

  const supabase = createServerSupabaseClient()
  const { data: tenant, error: tenantErr } = await supabase
    .from('tenants')
    .select('elevenlabs_agent_id')
    .eq('id', userId)
    .maybeSingle()
  if (tenantErr) {
    return new Response(JSON.stringify({ error: tenantErr.message }), { status: 500 })
  }

  const agentId = tenant?.elevenlabs_agent_id as string | undefined
  if (!agentId) {
    return new Response(
      JSON.stringify({ calls: [], total: 0, page: 1, limit: DEFAULT_LIMIT, stats: { total_calls: 0, booked_calls: 0, conversion_rate: 0, avg_duration_secs: 0 } }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )
  }

  const url = new URL(req.url)
  const page = Math.max(1, parseInt(url.searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(url.searchParams.get('limit') ?? String(DEFAULT_LIMIT), 10) || DEFAULT_LIMIT))
  const from = (page - 1) * limit
  const to = from + limit - 1

  // Month/year filter — defaults to the current month. Bounds (no year before 2026, no
  // month beyond the current one) are enforced by the Dashboard's own dropdowns; this
  // just needs a valid range to query, so it clamps rather than rejects bad input.
  const now = new Date()
  const year = Math.max(2026, parseInt(url.searchParams.get('year') ?? '', 10) || now.getUTCFullYear())
  const month = Math.min(12, Math.max(1, parseInt(url.searchParams.get('month') ?? '', 10) || now.getUTCMonth() + 1))
  const rangeStart = new Date(Date.UTC(year, month - 1, 1)).toISOString()
  const rangeEnd = new Date(Date.UTC(year, month, 1)).toISOString()

  const admin = createAdminSupabaseClient()

  const [
    { data: calls, error: callsErr, count: total },
    { count: bookedCount },
    { count: nonOpportunityCount },
    { data: durations },
  ] = await Promise.all([
    admin
      .from('calls')
      .select('conversation_id, caller_number, call_duration_secs, booked, outcome, customer_name, customer_phone, call_successful, started_at, created_at', { count: 'exact' })
      .eq('elevenlabs_agent_id', agentId)
      .gte('created_at', rangeStart)
      .lt('created_at', rangeEnd)
      .order('created_at', { ascending: false })
      .range(from, to),
    admin
      .from('calls')
      .select('*', { count: 'exact', head: true })
      .eq('elevenlabs_agent_id', agentId)
      .or(BOOKED_CALL_FILTER)
      .gte('created_at', rangeStart)
      .lt('created_at', rangeEnd),
    // Cancellations and reschedules were never a chance to win a booking, so they come out
    // of the conversion-rate denominator rather than counting as a failure to convert.
    admin
      .from('calls')
      .select('*', { count: 'exact', head: true })
      .eq('elevenlabs_agent_id', agentId)
      .in('outcome', NON_OPPORTUNITY_OUTCOMES)
      .gte('created_at', rangeStart)
      .lt('created_at', rangeEnd),
    admin
      .from('calls')
      .select('call_duration_secs')
      .eq('elevenlabs_agent_id', agentId)
      .not('call_duration_secs', 'is', null)
      .gte('created_at', rangeStart)
      .lt('created_at', rangeEnd),
  ])

  if (callsErr) {
    return new Response(JSON.stringify({ error: callsErr.message }), { status: 500 })
  }

  const totalCalls = total ?? 0
  const booked = bookedCount ?? 0
  const opportunities = Math.max(0, totalCalls - (nonOpportunityCount ?? 0))
  const durationValues = (durations ?? []).map((d) => d.call_duration_secs as number)
  const avgDuration = durationValues.length
    ? Math.round(durationValues.reduce((sum, d) => sum + d, 0) / durationValues.length)
    : 0

  // Calls made through the text/voice widget never carry a phone_call.external_number, so
  // caller_number is null. Newer rows store the caller on the call itself; this join only
  // covers legacy rows written before that, and is scoped to confirmed bookings because a
  // cancelled booking's row is not a reliable source of identity.
  const conversationIds = (calls ?? []).map((c) => c.conversation_id).filter(Boolean)
  const bookingsByConversation = new Map<string, { customer_name: string | null; phone_numer: number | null }>()
  if (conversationIds.length > 0) {
    const { data: bookings } = await admin
      .from('bookings')
      .select('elevenlabs_conversation_id, customer_name, phone_numer')
      .eq('elevenlabs_agent_id', agentId)
      .eq('status', 'confirmed')
      .in('elevenlabs_conversation_id', conversationIds)
    for (const b of bookings ?? []) {
      if (b.elevenlabs_conversation_id) {
        bookingsByConversation.set(b.elevenlabs_conversation_id, { customer_name: b.customer_name, phone_numer: b.phone_numer })
      }
    }
  }

  const callsWithCaller = (calls ?? []).map((call) => {
    const booking = bookingsByConversation.get(call.conversation_id)
    return {
      ...call,
      customer_name: call.customer_name ?? booking?.customer_name ?? null,
      customer_phone: call.customer_phone ?? (booking?.phone_numer ? String(booking.phone_numer) : null),
    }
  })

  return new Response(
    JSON.stringify({
      calls: callsWithCaller,
      total: totalCalls,
      page,
      limit,
      month,
      year,
      stats: {
        total_calls: totalCalls,
        booked_calls: booked,
        conversion_rate: opportunities ? Math.round((booked / opportunities) * 1000) / 10 : 0,
        avg_duration_secs: avgDuration,
      },
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  )
}

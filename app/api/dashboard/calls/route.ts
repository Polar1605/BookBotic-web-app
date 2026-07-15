import { auth } from '@clerk/nextjs/server'
import { createServerSupabaseClient } from '@/Backend/supabase-server'
import { createAdminSupabaseClient } from '@/Backend/supabase-admin'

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

  const admin = createAdminSupabaseClient()

  const [{ data: calls, error: callsErr, count: total }, { count: bookedCount }, { data: durations }] = await Promise.all([
    admin
      .from('calls')
      .select('conversation_id, caller_number, call_duration_secs, booked, call_successful, started_at, created_at', { count: 'exact' })
      .eq('elevenlabs_agent_id', agentId)
      .order('created_at', { ascending: false })
      .range(from, to),
    admin
      .from('calls')
      .select('*', { count: 'exact', head: true })
      .eq('elevenlabs_agent_id', agentId)
      .eq('booked', true),
    admin
      .from('calls')
      .select('call_duration_secs')
      .eq('elevenlabs_agent_id', agentId)
      .not('call_duration_secs', 'is', null),
  ])

  if (callsErr) {
    return new Response(JSON.stringify({ error: callsErr.message }), { status: 500 })
  }

  const totalCalls = total ?? 0
  const booked = bookedCount ?? 0
  const durationValues = (durations ?? []).map((d) => d.call_duration_secs as number)
  const avgDuration = durationValues.length
    ? Math.round(durationValues.reduce((sum, d) => sum + d, 0) / durationValues.length)
    : 0

  return new Response(
    JSON.stringify({
      calls: calls ?? [],
      total: totalCalls,
      page,
      limit,
      stats: {
        total_calls: totalCalls,
        booked_calls: booked,
        conversion_rate: totalCalls ? Math.round((booked / totalCalls) * 1000) / 10 : 0,
        avg_duration_secs: avgDuration,
      },
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  )
}

import { auth } from '@clerk/nextjs/server'
import { createServerSupabaseClient } from '@/Backend/supabase-server'
import { createAdminSupabaseClient } from '@/Backend/supabase-admin'

export async function GET(
  req: Request,
  { params }: { params: Promise<{ conversationId: string }> }
) {
  const { userId } = await auth()
  if (!userId) {
    return new Response(JSON.stringify({ error: 'Not authenticated' }), { status: 401 })
  }

  const { conversationId } = await params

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
    return new Response(JSON.stringify({ error: 'Agent not found for this user' }), { status: 404 })
  }

  const admin = createAdminSupabaseClient()
  // Scoped by elevenlabs_agent_id so one tenant can never read another tenant's call.
  const { data: call, error: callErr } = await admin
    .from('calls')
    .select('*')
    .eq('conversation_id', conversationId)
    .eq('elevenlabs_agent_id', agentId)
    .maybeSingle()

  if (callErr) {
    return new Response(JSON.stringify({ error: callErr.message }), { status: 500 })
  }
  if (!call) {
    return new Response(JSON.stringify({ error: 'Call not found' }), { status: 404 })
  }

  // Same fallback as the list endpoint: widget conversations have no caller_number,
  // so surface the booking's customer name/phone instead when one exists. limit(1)
  // because a single call can create several bookings — without it maybeSingle()
  // errored and the transcript header fell back to "Unknown" for those calls.
  const { data: booking } = await admin
    .from('bookings')
    .select('customer_name, phone_numer')
    .eq('elevenlabs_agent_id', agentId)
    .eq('elevenlabs_conversation_id', conversationId)
    .eq('status', 'confirmed')
    .limit(1)
    .maybeSingle()

  return new Response(
    JSON.stringify({
      ...call,
      customer_name: booking?.customer_name ?? null,
      customer_phone: booking?.phone_numer ? String(booking.phone_numer) : null,
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }
  )
}

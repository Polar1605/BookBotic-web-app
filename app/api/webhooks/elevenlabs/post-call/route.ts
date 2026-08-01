import { NextRequest, NextResponse } from 'next/server'
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js'
import { createAdminSupabaseClient } from '@/Backend/supabase-admin'
import type { CallOutcome } from '@/Backend/call-outcome'

// The subset of ElevenLabs' post_call_transcription payload this route reads. Every
// field is optional because the payload is validated by signature, not by schema —
// a missing field means "absent", never "trust it".
type PostCallMetadata = {
  call_duration_secs?: number | null
  start_time_unix_secs?: number | null
  phone_call?: { external_number?: string | null } | null
}
type PostCallAnalysis = { call_successful?: string | null }
type PostCallData = {
  agent_id?: string | null
  conversation_id?: string | null
  transcript?: unknown
  metadata?: PostCallMetadata | null
  analysis?: PostCallAnalysis | null
}
type PostCallEvent = { type?: string; data?: PostCallData | null }

// Public route (see proxy.ts's /api/webhooks/(.*) pattern), called by ElevenLabs after
// every call. One shared endpoint for all tenants — resolved via agent_id in the payload.
export async function POST(req: NextRequest) {
  const secret = process.env.ELEVENLABS_POST_CALL_WEBHOOK_SECRET?.trim()
  if (!secret) {
    console.error('ELEVENLABS_POST_CALL_WEBHOOK_SECRET is not set')
    return NextResponse.json({ error: 'Server misconfigured' }, { status: 500 })
  }

  const sigHeader = req.headers.get('elevenlabs-signature')
  if (!sigHeader) {
    return NextResponse.json({ error: 'Missing signature' }, { status: 401 })
  }

  const rawBody = await req.text()

  const elevenlabs = new ElevenLabsClient()
  let event: PostCallEvent
  try {
    event = await elevenlabs.webhooks.constructEvent(rawBody, sigHeader, secret)
  } catch (err) {
    console.error('Invalid ElevenLabs webhook signature:', err)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  }

  if (event?.type !== 'post_call_transcription') {
    // Acknowledge other event types (e.g. audio) so ElevenLabs doesn't retry.
    return NextResponse.json({ received: true })
  }

  const data: PostCallData = event.data ?? {}
  const agentId: string | null = data.agent_id ?? null
  const conversationId: string | null = data.conversation_id ?? null
  if (!agentId || !conversationId) {
    return NextResponse.json({ error: 'Missing agent_id or conversation_id' }, { status: 400 })
  }

  const admin = createAdminSupabaseClient()

  const { data: tenant } = await admin
    .from('tenants')
    .select('id')
    .eq('elevenlabs_agent_id', agentId)
    .maybeSingle()
  if (!tenant) {
    console.error(`No tenant found for elevenlabs_agent_id ${agentId}`)
    return NextResponse.json({ received: true })
  }

  // "Booked" is ground-truthed against real booking data (via the conversation_id the agent
  // passes into book_appointment/reschedule_appointment), not parsed from transcript text.
  // limit(1), not maybeSingle() on its own: one call can legitimately create several
  // bookings, and maybeSingle() errors on multiple rows — which silently recorded the
  // best calls as "not booked".
  const { data: booking } = await admin
    .from('bookings')
    .select('id')
    .eq('elevenlabs_conversation_id', conversationId)
    .eq('status', 'confirmed')
    .limit(1)
    .maybeSingle()

  // An outcome recorded mid-call by the agent's own tool is ground truth and outranks the
  // booking lookup above. Without this, a reschedule would read as "booked" here — the new
  // booking it creates carries this same conversation_id and is confirmed.
  const { data: existingCall } = await admin
    .from('calls')
    .select('outcome')
    .eq('conversation_id', conversationId)
    .maybeSingle()
  const recordedOutcome = (existingCall?.outcome ?? null) as CallOutcome | null

  const metadata: PostCallMetadata = data.metadata ?? {}
  const analysis: PostCallAnalysis = data.analysis ?? {}

  const { error: upsertErr } = await admin
    .from('calls')
    .upsert(
      {
        conversation_id: conversationId,
        elevenlabs_agent_id: agentId,
        caller_number: metadata.phone_call?.external_number ?? null,
        call_duration_secs: metadata.call_duration_secs ?? null,
        booked: recordedOutcome ? recordedOutcome === 'booked' : !!booking,
        call_successful: analysis.call_successful ?? null,
        transcript: data.transcript ?? null,
        started_at: metadata.start_time_unix_secs
          ? new Date(metadata.start_time_unix_secs * 1000).toISOString()
          : null,
      },
      { onConflict: 'conversation_id' }
    )

  if (upsertErr) {
    console.error('Failed to save call record:', upsertErr)
    return NextResponse.json({ error: upsertErr.message }, { status: 500 })
  }

  return NextResponse.json({ received: true })
}

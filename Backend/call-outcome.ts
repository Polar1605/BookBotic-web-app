import type { SupabaseClient } from '@supabase/supabase-js'

// What a call actually did, recorded when the agent's tool runs rather than inferred
// afterwards from whatever state the booking happens to be in:
//
//   booked            - created a booking that still stands
//   booking_cancelled - created a booking that has since been cancelled
//   cancelled         - cancelled an existing appointment
//   rescheduled       - moved an existing appointment
//
// A null outcome means the row predates this column; readers fall back to the legacy
// `booked` boolean for those.
export type CallOutcome = 'booked' | 'booking_cancelled' | 'cancelled' | 'rescheduled'

// Calls that were never a booking opportunity — the caller already had an appointment
// and rang to change it. Excluded from the conversion-rate denominator entirely, so a
// busy month of reschedules cannot drag the rate down.
export const NON_OPPORTUNITY_OUTCOMES: CallOutcome[] = ['cancelled', 'rescheduled']

// Matches calls that count as a live booking: explicitly 'booked', or a legacy row with
// no outcome that the old webhook flagged. PostgREST `.or()` syntax.
export const BOOKED_CALL_FILTER = 'outcome.eq.booked,and(outcome.is.null,booked.is.true)'

export type CallerIdentity = { name?: string | null; phone?: string | number | null }

// Only the fields we actually have are written. A missing name or phone is left out of the
// payload entirely rather than sent as null, because these writes upsert onto the same row
// repeatedly during a call — sending null would blank out an identity captured earlier.
// That is what left cancelled and rescheduled calls anonymous on the dashboard: the
// cancellation wrote last and wrote nothing.
function identityFields(customer: CallerIdentity): Record<string, string> {
  const fields: Record<string, string> = {}

  const name = typeof customer.name === 'string' ? customer.name.trim() : ''
  if (name) fields.customer_name = name

  const phone = customer.phone == null ? '' : String(customer.phone).trim()
  if (phone) fields.customer_phone = phone

  return fields
}

// Attaches the caller's name/phone to the call as soon as the agent has them, without
// waiting for a booking. Callers who never book — or who ring to cancel — are the whole
// point: they used to show as "—" in the dashboard's Caller and Phone columns.
//
// Returns whether anything was written so the route can tell the agent what happened.
export async function recordCallerIdentity(
  admin: SupabaseClient,
  agentId: string,
  conversationId: string | null | undefined,
  customer: CallerIdentity
): Promise<boolean> {
  if (!conversationId) return false

  const fields = identityFields(customer)
  if (Object.keys(fields).length === 0) return false

  // `booked` is NOT NULL but defaults to false, so a row created here before the agent
  // books anything is valid; a later book_appointment upsert flips it.
  const { error } = await admin.from('calls').upsert(
    {
      conversation_id: conversationId,
      elevenlabs_agent_id: agentId,
      ...fields,
    },
    { onConflict: 'conversation_id' }
  )

  if (error) {
    console.error('Failed to record caller identity:', error)
    return false
  }
  return true
}

// Stamps the outcome onto the call. This runs mid-call, before ElevenLabs' post-call
// webhook has created the row, so it upserts. The webhook later upserts the same
// conversation_id and writes only its own columns, leaving `outcome` intact.
//
// Caller identity is copied onto the call row instead of being joined out of bookings at
// read time. A booking's status and conversation_id both move under cancel/reschedule, so
// anything derived from them disappears the moment the appointment changes — which is
// exactly why the Caller and Phone columns used to blank out.
export async function recordCallOutcome(
  admin: SupabaseClient,
  agentId: string,
  conversationId: string | null | undefined,
  outcome: CallOutcome,
  customer: CallerIdentity = {}
): Promise<void> {
  // Widget calls and older agent configs do not pass a conversation_id; there is simply
  // nothing to attach the outcome to.
  if (!conversationId) return

  const { error } = await admin.from('calls').upsert(
    {
      conversation_id: conversationId,
      elevenlabs_agent_id: agentId,
      outcome,
      booked: outcome === 'booked',
      ...identityFields(customer),
    },
    { onConflict: 'conversation_id' }
  )

  // Dashboard bookkeeping must never fail the customer's actual appointment — the
  // calendar operation has already succeeded by the time this runs.
  if (error) console.error(`Failed to record call outcome "${outcome}":`, error)
}

// Invalidates the call that created a booking, once that booking is cancelled.
//
// This is the half that was missing: `booked` was written once and never revisited, so a
// cancelled appointment kept reading — and counting — as a booking indefinitely. Uses
// update rather than upsert so the caller identity already stored on the row survives.
export async function markBookingCallCancelled(
  admin: SupabaseClient,
  agentId: string,
  conversationId: string | null | undefined
): Promise<void> {
  if (!conversationId) return

  const { error } = await admin
    .from('calls')
    .update({ outcome: 'booking_cancelled', booked: false })
    .eq('conversation_id', conversationId)
    .eq('elevenlabs_agent_id', agentId)

  if (error) console.error('Failed to invalidate the call behind a cancelled booking:', error)
}

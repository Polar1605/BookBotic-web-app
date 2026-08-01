import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import {
  recordCallOutcome,
  recordCallerIdentity,
  markBookingCallCancelled,
  BOOKED_CALL_FILTER,
  NON_OPPORTUNITY_OUTCOMES,
} from './call-outcome.ts'
import { createSupabaseStub } from './test-support/supabase-stub.ts'

const AGENT = 'agent_123'
const CONVERSATION = 'conv_abc'

// Both functions log and swallow database errors rather than failing the caller's
// appointment. Silencing console.error keeps that path from polluting test output.
async function withSilencedErrors<T>(fn: () => Promise<T>): Promise<T> {
  const original = console.error
  console.error = () => {}
  try {
    return await fn()
  } finally {
    console.error = original
  }
}

describe('recordCallOutcome', () => {
  test('writes nothing when the tool call carried no conversation_id', async () => {
    const stub = createSupabaseStub()
    await recordCallOutcome(stub.client, AGENT, null, 'booked')
    await recordCallOutcome(stub.client, AGENT, undefined, 'cancelled')
    await recordCallOutcome(stub.client, AGENT, '', 'rescheduled')
    assert.deepEqual(stub.operations, [])
  })

  test('upserts a booking with the caller identity attached', async () => {
    const stub = createSupabaseStub()
    await recordCallOutcome(stub.client, AGENT, CONVERSATION, 'booked', {
      name: 'Ada Lovelace',
      phone: '+65 9123 4567',
    })

    const [op] = stub.on('calls')
    assert.equal(op.kind, 'upsert')
    assert.deepEqual(op.values, {
      conversation_id: CONVERSATION,
      elevenlabs_agent_id: AGENT,
      outcome: 'booked',
      booked: true,
      customer_name: 'Ada Lovelace',
      customer_phone: '+65 9123 4567',
    })
    // Upsert, not insert: this runs mid-call, before the post-call webhook creates the row.
    assert.deepEqual(op.options, { onConflict: 'conversation_id' })
  })

  test('a reschedule is recorded without counting as a booking', async () => {
    const stub = createSupabaseStub()
    await recordCallOutcome(stub.client, AGENT, CONVERSATION, 'rescheduled', { name: 'Ada', phone: 6591234567 })

    const [op] = stub.on('calls')
    assert.equal(op.values?.outcome, 'rescheduled')
    assert.equal(op.values?.booked, false)
    // phone_numer is a numeric column on bookings; the call row stores text.
    assert.equal(op.values?.customer_phone, '6591234567')
  })

  test('a cancellation is recorded without counting as a booking', async () => {
    const stub = createSupabaseStub()
    await recordCallOutcome(stub.client, AGENT, CONVERSATION, 'cancelled', { name: 'Ada', phone: null })

    const [op] = stub.on('calls')
    assert.equal(op.values?.outcome, 'cancelled')
    assert.equal(op.values?.booked, false)
    // The name the cancel route read off the booking is carried onto the call row, so a
    // cancellation is never anonymous on the dashboard.
    assert.equal(op.values?.customer_name, 'Ada')
  })

  // The bug behind anonymous cancellations: this upserts onto a row that may already hold
  // an identity, so writing null would erase it. Omitted keys are left untouched by
  // PostgREST's ON CONFLICT DO UPDATE, which only sets the columns present in the payload.
  test('omits caller fields entirely when there are none, rather than nulling them out', async () => {
    const stub = createSupabaseStub()
    await recordCallOutcome(stub.client, AGENT, CONVERSATION, 'cancelled')

    const [op] = stub.on('calls')
    assert.ok(!('customer_name' in (op.values ?? {})), 'customer_name must not be in the payload')
    assert.ok(!('customer_phone' in (op.values ?? {})), 'customer_phone must not be in the payload')
  })

  test('treats blank and whitespace-only caller details as absent', async () => {
    const stub = createSupabaseStub()
    await recordCallOutcome(stub.client, AGENT, CONVERSATION, 'cancelled', { name: '   ', phone: '' })

    const [op] = stub.on('calls')
    assert.ok(!('customer_name' in (op.values ?? {})))
    assert.ok(!('customer_phone' in (op.values ?? {})))
  })

  test('keeps a known name when only the phone is missing', async () => {
    const stub = createSupabaseStub()
    await recordCallOutcome(stub.client, AGENT, CONVERSATION, 'cancelled', { name: 'Ada Lovelace', phone: null })

    const [op] = stub.on('calls')
    assert.equal(op.values?.customer_name, 'Ada Lovelace')
    assert.ok(!('customer_phone' in (op.values ?? {})))
  })

  test('a failed write never throws at the caller', async () => {
    const stub = createSupabaseStub({ calls: { error: { message: 'permission denied' } } })
    await withSilencedErrors(() => recordCallOutcome(stub.client, AGENT, CONVERSATION, 'booked'))
  })
})

describe('recordCallerIdentity', () => {
  test('records a name and phone with no outcome or booked flag attached', async () => {
    const stub = createSupabaseStub()
    const saved = await recordCallerIdentity(stub.client, AGENT, CONVERSATION, {
      name: 'Ada Lovelace',
      phone: '+65 9123 4567',
    })

    assert.equal(saved, true)
    const [op] = stub.on('calls')
    assert.equal(op.kind, 'upsert')
    assert.deepEqual(op.values, {
      conversation_id: CONVERSATION,
      elevenlabs_agent_id: AGENT,
      customer_name: 'Ada Lovelace',
      customer_phone: '+65 9123 4567',
    })
    // Writing `booked` here would clobber a booking made earlier in the same call.
    assert.ok(!('booked' in (op.values ?? {})), 'must not touch booked')
    assert.ok(!('outcome' in (op.values ?? {})), 'must not touch outcome')
  })

  test('accepts a name before the caller has given a number', async () => {
    const stub = createSupabaseStub()
    const saved = await recordCallerIdentity(stub.client, AGENT, CONVERSATION, { name: 'Ada' })

    assert.equal(saved, true)
    assert.deepEqual(stub.on('calls')[0].values, {
      conversation_id: CONVERSATION,
      elevenlabs_agent_id: AGENT,
      customer_name: 'Ada',
    })
  })

  // Declining is explicitly allowed, so this is a normal path, not an error.
  test('writes nothing when the caller gave neither detail', async () => {
    const stub = createSupabaseStub()
    const saved = await recordCallerIdentity(stub.client, AGENT, CONVERSATION, { name: '  ', phone: null })

    assert.equal(saved, false)
    assert.deepEqual(stub.operations, [])
  })

  test('writes nothing without a conversation_id to attach to', async () => {
    const stub = createSupabaseStub()
    const saved = await recordCallerIdentity(stub.client, AGENT, null, { name: 'Ada' })

    assert.equal(saved, false)
    assert.deepEqual(stub.operations, [])
  })

  test('reports failure instead of throwing when the write fails', async () => {
    const stub = createSupabaseStub({ calls: { error: { message: 'permission denied' } } })
    const saved = await withSilencedErrors(() =>
      recordCallerIdentity(stub.client, AGENT, CONVERSATION, { name: 'Ada' })
    )
    assert.equal(saved, false)
  })
})

describe('markBookingCallCancelled', () => {
  test('writes nothing when the booking has no conversation_id on file', async () => {
    const stub = createSupabaseStub()
    await markBookingCallCancelled(stub.client, AGENT, null)
    assert.deepEqual(stub.operations, [])
  })

  test('invalidates the call that made the now-cancelled booking', async () => {
    const stub = createSupabaseStub()
    await markBookingCallCancelled(stub.client, AGENT, CONVERSATION)

    const [op] = stub.on('calls')
    // update, not upsert: the caller identity already on the row has to survive.
    assert.equal(op.kind, 'update')
    assert.deepEqual(op.values, { outcome: 'booking_cancelled', booked: false })
    assert.deepEqual(op.filters, [
      { method: 'eq', column: 'conversation_id', value: CONVERSATION },
      { method: 'eq', column: 'elevenlabs_agent_id', value: AGENT },
    ])
  })

  test('a failed write never throws at the caller', async () => {
    const stub = createSupabaseStub({ calls: { error: { message: 'permission denied' } } })
    await withSilencedErrors(() => markBookingCallCancelled(stub.client, AGENT, CONVERSATION))
  })
})

describe('dashboard filters', () => {
  test('booked calls are outcome-driven, with a fallback for pre-outcome rows', () => {
    assert.equal(BOOKED_CALL_FILTER, 'outcome.eq.booked,and(outcome.is.null,booked.is.true)')
  })

  test('cancellations and reschedules are excluded from the conversion denominator', () => {
    assert.deepEqual(NON_OPPORTUNITY_OUTCOMES, ['cancelled', 'rescheduled'])
    assert.ok(!NON_OPPORTUNITY_OUTCOMES.includes('booked'))
    // A booking that was later cancelled WAS a booking opportunity — it just failed to stick.
    assert.ok(!NON_OPPORTUNITY_OUTCOMES.includes('booking_cancelled'))
  })
})

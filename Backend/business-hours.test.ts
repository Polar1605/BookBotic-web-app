import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { weekdayOf, isClosedOn, describeDayHours, checkWithinBusinessHours } from './business-hours.ts'
import { createSupabaseStub } from './test-support/supabase-stub.ts'

const MONDAY = '2026-07-27'
const TUESDAY = '2026-07-28'
const SUNDAY = '2026-08-02'

const AGENT = 'agent_123'

// Postgres `time` columns come back as HH:MM:SS, not HH:MM — the code slices them, and
// these fixtures keep that real so a slicing regression shows up here.
const MON_9_TO_5 = { day_of_week: 1, open_time: '09:00:00', close_time: '17:00:00' }
const MON_MORNING = { day_of_week: 1, open_time: '08:00:00', close_time: '13:00:00' }
const MON_AFTERNOON = { day_of_week: 1, open_time: '14:00:00', close_time: '22:00:00' }

describe('weekdayOf', () => {
  test('reads the weekday off a wall-clock date without a timezone shift', () => {
    assert.equal(weekdayOf(MONDAY), 1)
    assert.equal(weekdayOf(TUESDAY), 2)
    assert.equal(weekdayOf(SUNDAY), 0)
  })
})

describe('isClosedOn', () => {
  test('an agent with no windows at all is closed every day', () => {
    assert.equal(isClosedOn(MONDAY, []), true)
    assert.equal(isClosedOn(SUNDAY, []), true)
  })

  test('open only on the days that have a window', () => {
    assert.equal(isClosedOn(MONDAY, [MON_9_TO_5]), false)
    assert.equal(isClosedOn(TUESDAY, [MON_9_TO_5]), true)
  })
})

describe('describeDayHours', () => {
  // The behaviour that was inverted: no configured hours used to mean "unrestricted".
  test('no configured hours reads as closed, not as open 24/7', () => {
    assert.equal(describeDayHours(MONDAY, []), 'The business is closed on Monday.')
  })

  test('names the day the caller asked about when that day has no window', () => {
    assert.equal(describeDayHours(SUNDAY, [MON_9_TO_5]), 'The business is closed on Sunday.')
  })

  test('lists the windows for an open day, trimmed to HH:MM', () => {
    assert.equal(describeDayHours(MONDAY, [MON_9_TO_5]), 'Business hours on Monday: 09:00-17:00.')
  })

  test('joins multiple windows on the same day', () => {
    assert.equal(
      describeDayHours(MONDAY, [MON_MORNING, MON_AFTERNOON]),
      'Business hours on Monday: 08:00-13:00, 14:00-22:00.'
    )
  })
})

describe('checkWithinBusinessHours', () => {
  async function check(rows: object[], date: string, time: string, duration = 60) {
    const stub = createSupabaseStub({ business_hours: { data: rows, error: null } })
    const result = await checkWithinBusinessHours(stub.client, AGENT, date, time, duration)
    return { result, stub }
  }

  test('rejects every booking when no hours are configured', async () => {
    const { result } = await check([], MONDAY, '10:00')
    assert.equal(result.ok, false)
    assert.match(result.ok === false ? result.message : '', /no opening hours/i)
  })

  test('rejects a day that has no window', async () => {
    const { result } = await check([MON_9_TO_5], SUNDAY, '10:00')
    assert.equal(result.ok, false)
    assert.match(result.ok === false ? result.message : '', /closed on Sunday/)
  })

  test('accepts an appointment that fits inside a window', async () => {
    const { result } = await check([MON_9_TO_5], MONDAY, '10:00')
    assert.deepEqual(result, { ok: true })
  })

  test('accepts an appointment ending exactly at closing time', async () => {
    const { result } = await check([MON_9_TO_5], MONDAY, '16:00')
    assert.deepEqual(result, { ok: true })
  })

  test('rejects an appointment that starts inside the window but overruns closing', async () => {
    const { result } = await check([MON_9_TO_5], MONDAY, '16:30')
    assert.equal(result.ok, false)
    const message = result.ok === false ? result.message : ''
    assert.match(message, /outside business hours/)
    assert.match(message, /09:00-17:00/)
    assert.match(message, /60-minute/)
  })

  test('rejects an appointment starting before opening time', async () => {
    const { result } = await check([MON_9_TO_5], MONDAY, '08:30')
    assert.equal(result.ok, false)
  })

  test('accepts a fit in the second of two windows on the same day', async () => {
    const { result } = await check([MON_MORNING, MON_AFTERNOON], MONDAY, '14:30', 90)
    assert.deepEqual(result, { ok: true })
  })

  test('rejects an appointment spanning the gap between two windows', async () => {
    const { result } = await check([MON_MORNING, MON_AFTERNOON], MONDAY, '12:30', 120)
    assert.equal(result.ok, false)
  })

  test('scopes the hours lookup to the tenant agent', async () => {
    const { stub } = await check([MON_9_TO_5], MONDAY, '10:00')
    const [query] = stub.on('business_hours')
    assert.deepEqual(query.filters, [{ method: 'eq', column: 'elevenlabs_agent_id', value: AGENT }])
  })
})

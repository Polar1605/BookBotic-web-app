import type { SupabaseClient } from '@supabase/supabase-js'

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.slice(0, 5).split(':').map(Number)
  return h * 60 + m
}

// date is a "YYYY-MM-DD" wall-clock date (business-local, no tz shift needed to get weekday)
export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay()
}

export async function fetchBusinessHours(admin: SupabaseClient, agentId: string) {
  const { data, error } = await admin
    .from('business_hours')
    .select('id, day_of_week, open_time, close_time')
    .eq('elevenlabs_agent_id', agentId)
    .order('day_of_week', { ascending: true })
    .order('open_time', { ascending: true })
  if (error) throw error
  return data ?? []
}

export function describeDayHours(date: string, hours: { day_of_week: number; open_time: string; close_time: string }[]) {
  const dayOfWeek = weekdayOf(date)
  const windows = hours.filter((h) => h.day_of_week === dayOfWeek)
  if (hours.length === 0) return null // no hours configured for this agent — unrestricted
  if (windows.length === 0) return `The business is closed on ${DAY_NAMES[dayOfWeek]}.`
  const ranges = windows.map((h) => `${h.open_time.slice(0, 5)}-${h.close_time.slice(0, 5)}`).join(', ')
  return `Business hours on ${DAY_NAMES[dayOfWeek]}: ${ranges}.`
}

// Hard gate used by book/reschedule routes. Returns ok:true if no hours are configured
// for the agent at all (unrestricted, so existing tenants aren't broken by this feature).
export async function checkWithinBusinessHours(
  admin: SupabaseClient,
  agentId: string,
  date: string,
  time: string,
  durationMinutes: number
): Promise<{ ok: true } | { ok: false; message: string }> {
  const hours = await fetchBusinessHours(admin, agentId)
  if (hours.length === 0) return { ok: true }

  const dayOfWeek = weekdayOf(date)
  const dayHours = hours.filter((h) => h.day_of_week === dayOfWeek)

  const startMin = toMinutes(time)
  const endMin = startMin + durationMinutes

  const fits = dayHours.some((h) => startMin >= toMinutes(h.open_time) && endMin <= toMinutes(h.close_time))
  if (fits) return { ok: true }

  if (dayHours.length === 0) {
    return { ok: false, message: `The business is closed on ${DAY_NAMES[dayOfWeek]}. Choose a different date.` }
  }
  const ranges = dayHours.map((h) => `${h.open_time.slice(0, 5)}-${h.close_time.slice(0, 5)}`).join(', ')
  return {
    ok: false,
    message: `That time is outside business hours. On ${DAY_NAMES[dayOfWeek]}, this business is open: ${ranges}. Choose a time within those hours (and that fits the full ${durationMinutes}-minute duration).`,
  }
}

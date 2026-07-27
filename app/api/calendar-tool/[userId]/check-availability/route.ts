import { NextRequest, NextResponse } from 'next/server'
import { clerkClient } from '@clerk/nextjs/server'
import { google } from 'googleapis'
import { createAdminSupabaseClient } from '@/Backend/supabase-admin'
import { verifyWebhookSecret } from '@/Backend/verify-webhook-secret'
import { fetchBusinessHours, describeDayHours, isClosedOn } from '@/Backend/business-hours'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const unauthorized = verifyWebhookSecret(req)
  if (unauthorized) return unauthorized

  try {
    const { userId } = await params
    const { date, service_id } = await req.json()

    const admin = createAdminSupabaseClient()

    const { data: tenant } = await admin
      .from('tenants')
      .select('elevenlabs_agent_id')
      .eq('id', userId)
      .maybeSingle()

    // Service lookup is scoped to this tenant's agent so another tenant's service
    // duration can never leak into this tenant's availability calculation.
    let duration_minutes = 60
    if (service_id && tenant?.elevenlabs_agent_id) {
      const { data: service } = await admin
        .from('services')
        .select('duration')
        .eq('id', service_id)
        .eq('elevenlabs_agent_id', tenant.elevenlabs_agent_id)
        .maybeSingle()
      if (service?.duration) duration_minutes = service.duration
    }

    const businessHours = tenant?.elevenlabs_agent_id ? await fetchBusinessHours(admin, tenant.elevenlabs_agent_id) : []

    // No windows at all means the business never takes appointments, and no windows on this
    // weekday means it is closed that day — either way there is nothing to offer, so answer
    // without spending a Google Calendar round-trip.
    if (businessHours.length === 0) {
      return NextResponse.json({
        result: 'This business has no opening hours set up, so no appointments can be booked. Apologise and ask the caller to contact the business directly.',
      })
    }
    if (isClosedOn(date, businessHours)) {
      return NextResponse.json({
        result: `${describeDayHours(date, businessHours)} Do not offer any times on that date — suggest a different day.`,
      })
    }

    const hoursSuffix = ` ${describeDayHours(date, businessHours)} Only offer times within these hours.`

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

    const timeMin = localToUtc(`${date}T00:00:00`, tz)
    const timeMax = localToUtc(`${date}T23:59:59`, tz)

    const { data } = await calendar.freebusy.query({
      requestBody: {
        timeMin,
        timeMax,
        items: [{ id: 'primary' }],
      },
    })

    const busy = data.calendars?.primary?.busy ?? []

    if (!busy.length) {
      return NextResponse.json({ result: `The calendar is completely free on ${date}. A ${duration_minutes}-minute appointment can start at any time.${hoursSuffix}` })
    }

    const busyTimes = busy
      .map(b => `${fmt(b.start!, tz)} - ${fmt(b.end!, tz)}`)
      .join(', ')

    // A booking of duration_minutes can't start anywhere from (busyStart - duration) up to busyEnd,
    // since starting there would run into the busy block. Merge overlapping/adjacent blocked windows.
    const blockedRanges = busy
      .map(b => ({
        start: new Date(b.start!).getTime() - duration_minutes * 60000,
        end: new Date(b.end!).getTime(),
      }))
      .sort((a, b) => a.start - b.start)
      .reduce<{ start: number; end: number }[]>((merged, cur) => {
        const last = merged[merged.length - 1]
        if (last && cur.start <= last.end) {
          last.end = Math.max(last.end, cur.end)
        } else {
          merged.push({ ...cur })
        }
        return merged
      }, [])

    const cannotStartTimes = blockedRanges
      .map(r => `${fmt(new Date(r.start).toISOString(), tz)} - ${fmt(new Date(r.end).toISOString(), tz)}`)
      .join(', ')

    return NextResponse.json({
      result: `On ${date}, the calendar is busy during: ${busyTimes}. For a ${duration_minutes}-minute appointment, do NOT offer a start time within these ranges (it would overlap the busy periods): ${cannotStartTimes}. Any start time outside those ranges is safe to book.${hoursSuffix}`,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: message }, { status: 500 })
  }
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

function fmt(dateStr: string, tz: string) {
  return new Date(dateStr).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: tz,
  })
}

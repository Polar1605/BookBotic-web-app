import { timingSafeEqual } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'

// Confirms the request came from our ElevenLabs agent (which sends this header
// on every tool call) rather than an arbitrary caller who just knows the userId.
export function verifyWebhookSecret(req: NextRequest): NextResponse | null {
  const expected = process.env.CALENDAR_TOOL_WEBHOOK_SECRET?.trim()
  if (!expected) {
    console.error('CALENDAR_TOOL_WEBHOOK_SECRET is not set')
    return NextResponse.json({ error: 'Server misconfigured' }, { status: 500 })
  }

  const provided = req.headers.get('x-webhook-secret')
  const expectedBuf = Buffer.from(expected)
  const providedBuf = Buffer.from(provided ?? '')

  const isValid =
    expectedBuf.length === providedBuf.length &&
    timingSafeEqual(expectedBuf, providedBuf)

  if (!isValid) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  return null
}

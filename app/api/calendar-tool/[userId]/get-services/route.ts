import { NextRequest, NextResponse } from 'next/server'
import { createAdminSupabaseClient } from '@/Backend/supabase-admin'
import { verifyWebhookSecret } from '@/Backend/verify-webhook-secret'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const unauthorized = verifyWebhookSecret(req)
  if (unauthorized) return unauthorized

  const { userId } = await params

  // Admin needed here only to resolve userId → elevenlabs_agent_id (no Clerk session on webhooks)
  const admin = createAdminSupabaseClient()
  const { data: tenant } = await admin
    .from('tenants')
    .select('elevenlabs_agent_id')
    .eq('id', userId)
    .maybeSingle()

  if (!tenant?.elevenlabs_agent_id) {
    return NextResponse.json({ error: 'Agent not found' }, { status: 404 })
  }

  const { data: services, error } = await admin
    .from('services')
    .select('id, name, duration, price')
    .eq('elevenlabs_agent_id', tenant.elevenlabs_agent_id)
    .order('name', { ascending: true })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  if (!services || services.length === 0) {
    return NextResponse.json({ result: 'No services are currently available.' })
  }

  const list = services
    .map((s) => `-${s.id}, ${s.name}: ${s.duration} min, $${Number(s.price).toFixed(2)}`)
    .join('\n')

  return NextResponse.json({
    result: `Available services:\n${list}`,
    services,
  })
}

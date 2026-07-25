import { NextRequest, NextResponse } from 'next/server'
import { createAdminSupabaseClient } from '@/Backend/supabase-admin'

type TenantRow = Record<string, unknown>

function getStringField(data: TenantRow, keys: string[]) {
  return keys
    .map((key) => data[key])
    .find((value): value is string => typeof value === 'string')
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const { userId } = await params

  const admin = createAdminSupabaseClient()
  const { data: tenant, error } = await admin
    .from('tenants')
    .select('*')
    .eq('id', userId)
    .maybeSingle()

  if (error) {
    console.error(error)
    return NextResponse.json({ error: 'Lookup failed' }, { status: 500 })
  }

  if (!tenant) {
    return NextResponse.json({ error: 'Agent not found' }, { status: 404 })
  }

  const business_name = getStringField(tenant, ['business_name', 'business name']) ?? null
  const ai_name = getStringField(tenant, ['ai_name', 'ai name']) ?? null
  const elevenlabs_agent_id = getStringField(tenant, ['elevenlabs_agent_id', 'elevenlabs agent id'])

  if (!elevenlabs_agent_id) {
    return NextResponse.json({ error: 'Agent not found' }, { status: 404 })
  }

  return NextResponse.json({
    business_name,
    ai_name,
    elevenlabs_agent_id,
  })
}

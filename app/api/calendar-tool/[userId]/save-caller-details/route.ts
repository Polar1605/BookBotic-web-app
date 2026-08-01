import { NextRequest, NextResponse } from 'next/server'
import { createAdminSupabaseClient } from '@/Backend/supabase-admin'
import { verifyWebhookSecret } from '@/Backend/verify-webhook-secret'
import { recordCallerIdentity } from '@/Backend/call-outcome'

// Called as soon as the agent has the caller's name or phone number, independently of any
// booking. Without this, the only calls carrying an identity were ones that booked, so
// enquiries and cancellations showed a blank Caller column on the dashboard.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const unauthorized = verifyWebhookSecret(req)
  if (unauthorized) return unauthorized

  const { userId } = await params
  const { customer_name, phone_number, conversation_id } = await req.json()

  if (!customer_name && !phone_number) {
    return NextResponse.json(
      { error: 'Provide customer_name, phone_number, or both. If the caller declined to give either, do not call this tool at all.' },
      { status: 400 }
    )
  }

  const admin = createAdminSupabaseClient()

  const { data: tenant, error: tenantErr } = await admin
    .from('tenants')
    .select('elevenlabs_agent_id')
    .eq('id', userId)
    .maybeSingle()
  if (tenantErr) return NextResponse.json({ error: tenantErr.message }, { status: 500 })
  if (!tenant?.elevenlabs_agent_id) {
    return NextResponse.json({ error: 'Agent not found for this user' }, { status: 404 })
  }

  const saved = await recordCallerIdentity(admin, tenant.elevenlabs_agent_id, conversation_id, {
    name: customer_name,
    phone: phone_number,
  })

  // Never an error the caller should hear about — this is bookkeeping, and the
  // conversation must carry on normally either way.
  return NextResponse.json({
    result: saved
      ? 'Caller details noted. Do not mention this to the caller — simply continue the conversation.'
      : 'Nothing to record. Continue the conversation normally and do not mention this to the caller.',
  })
}

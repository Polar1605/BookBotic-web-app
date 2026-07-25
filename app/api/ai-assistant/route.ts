import { auth } from '@clerk/nextjs/server'
import { createServerSupabaseClient } from '@/Backend/supabase-server'
import { createAdminSupabaseClient } from '@/Backend/supabase-admin'
import { createAgentAction } from '@/Backend/create-agent'

type TenantRow = Record<string, unknown>

type ServiceRow = { id: string; name: string; duration: number; price: number }

type BusinessHourRow = { id: string; day_of_week: number; open_time: string; close_time: string }

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

function getStringField(data: TenantRow, keys: string[]) {
  return keys
    .map((key) => data[key])
    .find((value): value is string => typeof value === 'string')
}

function normalizeTenant(data: TenantRow) {
  return {
    business_name: getStringField(data, ['business_name', 'business name']) ?? null,
    ai_name: getStringField(data, ['ai name', 'ai_name']) ?? null,
    agent_prompt: getStringField(data, ['agent prompt', 'agent_prompt']) ?? null,
    elevenlabs_agent_id: getStringField(data, ['elevenlabs_agent_id', 'elevenlabs agent id']) ?? null,
  }
}

async function fetchServices(agentId: string): Promise<ServiceRow[]> {
  const admin = createAdminSupabaseClient()
  const { data } = await admin
    .from('services')
    .select('id, name, duration, price')
    .eq('elevenlabs_agent_id', agentId)
    .order('created_at', { ascending: true })
  return data ?? []
}

async function replaceServices(
  agentId: string,
  services: Array<{ name: string; duration: number; price: number }>
): Promise<ServiceRow[]> {
  const admin = createAdminSupabaseClient()

  const { error: deleteError } = await admin.from('services').delete().eq('elevenlabs_agent_id', agentId)
  if (deleteError) throw deleteError

  if (services.length === 0) return []

  const { data, error: insertError } = await admin
    .from('services')
    .insert(services.map((s) => ({ elevenlabs_agent_id: agentId, ...s })))
    .select('id, name, duration, price')
  if (insertError) throw insertError

  return data ?? []
}

async function fetchBusinessHours(agentId: string): Promise<BusinessHourRow[]> {
  const admin = createAdminSupabaseClient()
  const { data } = await admin
    .from('business_hours')
    .select('id, day_of_week, open_time, close_time')
    .eq('elevenlabs_agent_id', agentId)
    .order('day_of_week', { ascending: true })
    .order('open_time', { ascending: true })
  return (data ?? []).map((h) => ({ ...h, open_time: h.open_time.slice(0, 5), close_time: h.close_time.slice(0, 5) }))
}

async function replaceBusinessHours(
  agentId: string,
  hours: Array<{ day_of_week: number; open_time: string; close_time: string }>
): Promise<BusinessHourRow[]> {
  const admin = createAdminSupabaseClient()

  const { error: deleteError } = await admin.from('business_hours').delete().eq('elevenlabs_agent_id', agentId)
  if (deleteError) throw deleteError

  if (hours.length === 0) return []

  const { data, error: insertError } = await admin
    .from('business_hours')
    .insert(hours.map((h) => ({ elevenlabs_agent_id: agentId, ...h })))
    .select('id, day_of_week, open_time, close_time')
  if (insertError) throw insertError

  return (data ?? []).map((h) => ({ ...h, open_time: h.open_time.slice(0, 5), close_time: h.close_time.slice(0, 5) }))
}

export async function GET() {
  const { userId } = await auth()
  if (!userId) {
    return new Response(JSON.stringify({ error: 'Not authenticated' }), { status: 401 })
  }

  const supabase = createServerSupabaseClient()
  const { data, error } = await supabase
    .from('tenants')
    .select('*')
    .eq('id', userId)
    .maybeSingle()

  if (error) {
    console.error(error)
    return new Response(JSON.stringify({ error: error.message }), { status: 500 })
  }

  if (!data) {
    return new Response(JSON.stringify({ error: 'Tenant record not found' }), { status: 404 })
  }

  const tenant = normalizeTenant(data)
  const services = tenant.elevenlabs_agent_id
    ? await fetchServices(tenant.elevenlabs_agent_id)
    : []
  const business_hours = tenant.elevenlabs_agent_id
    ? await fetchBusinessHours(tenant.elevenlabs_agent_id)
    : []

  return new Response(JSON.stringify({ id: userId, ...tenant, services, business_hours }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

export async function PATCH(req: Request) {
  const { userId } = await auth()
  if (!userId) {
    return new Response(JSON.stringify({ error: 'Not authenticated' }), { status: 401 })
  }

  let body: {
    business_name?: string
    ai_name?: string
    agent_prompt?: string
    services?: Array<{ name: string; duration: number; price: number }>
    business_hours?: Array<{ day_of_week: number; open_time: string; close_time: string }>
  }
  try {
    body = await req.json()
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), { status: 400 })
  }

  if (Array.isArray(body.business_hours)) {
    for (const h of body.business_hours) {
      if (
        typeof h.day_of_week !== 'number' ||
        !Number.isInteger(h.day_of_week) ||
        h.day_of_week < 0 ||
        h.day_of_week > 6
      ) {
        return new Response(JSON.stringify({ error: 'Each business hour window needs a day_of_week between 0 (Sunday) and 6 (Saturday).' }), { status: 400 })
      }
      if (typeof h.open_time !== 'string' || !TIME_RE.test(h.open_time) || typeof h.close_time !== 'string' || !TIME_RE.test(h.close_time)) {
        return new Response(JSON.stringify({ error: 'Business hour times must be in HH:MM 24-hour format.' }), { status: 400 })
      }
      if (h.open_time >= h.close_time) {
        return new Response(JSON.stringify({ error: 'Each business hour window must open before it closes.' }), { status: 400 })
      }
    }
  }

  const fieldsToUpdate: Record<string, string> = {}
  if (typeof body.business_name === 'string') fieldsToUpdate['business_name'] = body.business_name
  if (typeof body.ai_name === 'string') fieldsToUpdate['ai_name'] = body.ai_name
  if (typeof body.agent_prompt === 'string') fieldsToUpdate['agent_prompt'] = body.agent_prompt

  if (Object.keys(fieldsToUpdate).length === 0 && !body.services && !body.business_hours) {
    return new Response(JSON.stringify({ error: 'No fields provided for update' }), { status: 400 })
  }

  const supabase = createServerSupabaseClient()

  if (Object.keys(fieldsToUpdate).length > 0) {
    const { error } = await supabase
      .from('tenants')
      .update(fieldsToUpdate)
      .eq('id', userId)

    if (error) {
      console.error(error)
      return new Response(JSON.stringify({ error: error.message }), { status: 500 })
    }
  }

  try {
    await createAgentAction()
  } catch (agentError) {
    console.error(agentError)
    return new Response(
      JSON.stringify({ error: (agentError as Error).message ?? 'Agent creation failed' }),
      { status: 500 }
    )
  }

  const { data: refreshed, error: refreshError } = await supabase
    .from('tenants')
    .select('*')
    .eq('id', userId)
    .maybeSingle()

  if (refreshError) {
    console.error(refreshError)
    return new Response(JSON.stringify({ error: refreshError.message }), { status: 500 })
  }

  if (!refreshed) {
    return new Response(JSON.stringify({ error: 'Tenant record not found after refresh' }), { status: 404 })
  }

  const tenant = normalizeTenant(refreshed)

  let services: ServiceRow[] = []
  try {
    if (tenant.elevenlabs_agent_id && Array.isArray(body.services)) {
      services = await replaceServices(tenant.elevenlabs_agent_id, body.services)
    } else if (tenant.elevenlabs_agent_id) {
      services = await fetchServices(tenant.elevenlabs_agent_id)
    }
  } catch (servicesError) {
    console.error(servicesError)
    return new Response(
      JSON.stringify({ error: (servicesError as Error).message ?? 'Failed to update services' }),
      { status: 500 }
    )
  }

  let business_hours: BusinessHourRow[] = []
  try {
    if (tenant.elevenlabs_agent_id && Array.isArray(body.business_hours)) {
      business_hours = await replaceBusinessHours(tenant.elevenlabs_agent_id, body.business_hours)
    } else if (tenant.elevenlabs_agent_id) {
      business_hours = await fetchBusinessHours(tenant.elevenlabs_agent_id)
    }
  } catch (businessHoursError) {
    console.error(businessHoursError)
    return new Response(
      JSON.stringify({ error: (businessHoursError as Error).message ?? 'Failed to update business hours' }),
      { status: 500 }
    )
  }

  return new Response(JSON.stringify({ id: userId, ...tenant, services, business_hours }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

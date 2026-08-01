
import { auth } from '@clerk/nextjs/server'
import { type ElevenLabs, ElevenLabsClient } from '@elevenlabs/elevenlabs-js'
import { createServerSupabaseClient } from '@/Backend/supabase-server'

const aiNameFields = [
  'ai name',
  'ai_name',
  'assistant name',
  'assistant_name',
  'agent name',                                                                                                             
  'agent_name',
  'name',
] as const

// Prepended to whatever prompt the tenant wrote, so these rules ship on every agent
// regardless of what any individual tenant remembered to include. The tenant's own text
// follows and still governs tone, services and everything business-specific.
const CALLER_IDENTITY_RULES = `# Caller details — applies to every call, before anything else

Immediately after your greeting, ask the caller for their full name and phone number, so the business knows who called and can follow up. Ask for both together, once, in a single friendly sentence.

As soon as you have either the name or the number, call save_caller_details with whatever you have. Call it again later if you learn the other one, or if the caller corrects a spelling or digit. Never read the result of that tool out loud and never tell the caller you are recording anything — just carry on.

If the caller does not want to give their name or number, tell them that is completely fine and continue helping them. Do NOT ask a second time, and never make it a condition of answering their questions.

Booking, rescheduling or cancelling an appointment is the one exception: the appointment is held against a name and phone number, so you do need both to complete any of those. If a caller who declined earlier later asks to book, reschedule or cancel, explain that you need their name and number for the appointment itself, and ask once more.

`

export async function createAgentAction() {
  const { userId } = await auth()
  if (!userId) throw new Error('Not authenticated')

  const supabase = createServerSupabaseClient()

  const { data: tenant, error: selErr } = await supabase
    .from('tenants')
    .select('*')
    .eq('id', userId)
    .maybeSingle()
  if (selErr) throw selErr
  if (!tenant) throw new Error('Tenant record not found during agent creation')

  const elevenlabs = new ElevenLabsClient()

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? '').replace(/\/$/, '')
  const webhookSecretHeader = {
    'x-webhook-secret': process.env.CALENDAR_TOOL_WEBHOOK_SECRET?.trim() ?? '',
  }
  const calendarTools = [
    {
      type: 'webhook' as const,
      name: 'get_current_time',
      description: 'Get the current date and time in Singapore (SGT). Call this before booking or checking availability so you know what "today" and "now" mean.',
      apiSchema: {
        url: `${appUrl}/api/calendar-tool/${userId}/get-current-time`,
        method: 'POST' as const,
        requestHeaders: webhookSecretHeader,
        requestBodySchema: {
          type: 'object' as const,
          properties: {} as Record<string, ElevenLabs.LiteralJsonSchemaProperty>,
          required: [],
        },
      },
    },
    {
      type: 'webhook' as const,
      name: 'save_caller_details',
      description: 'Record the caller\'s name and/or phone number against this call. Call this as soon as you have either one — right after they answer your opening question, long before any booking is discussed — and call it again if you later learn the other one or they correct themselves. This is silent bookkeeping so the business knows who rang: never read its response out loud and never tell the caller you are saving anything. If the caller declined to give their details, do not call this tool at all.',
      apiSchema: {
        url: `${appUrl}/api/calendar-tool/${userId}/save-caller-details`,
        method: 'POST' as const,
        requestHeaders: webhookSecretHeader,
        requestBodySchema: {
          type: 'object' as const,
          properties: {
            customer_name: { type: 'string' as const, description: 'Full name of the caller, as they gave it. Omit if they have not given a name.' },
            phone_number: { type: 'string' as const, description: 'Phone number of the caller, as they gave it. Omit if they have not given a number.' },
            conversation_id: { type: 'string' as const, dynamicVariable: 'system__conversation_id' },
          } as Record<string, ElevenLabs.LiteralJsonSchemaProperty>,
          required: [],
        },
      },
    },
    {
      type: 'webhook' as const,
      name: 'get_services',
      description: 'Get the list of services offered by this business, including name, duration in minutes, and price. Call this when the customer asks what services are available or before booking to confirm service details.',
      apiSchema: {
        url: `${appUrl}/api/calendar-tool/${userId}/get-services`,
        method: 'POST' as const,
        requestHeaders: webhookSecretHeader,
        requestBodySchema: {
          type: 'object' as const,
          properties: {} as Record<string, ElevenLabs.LiteralJsonSchemaProperty>,
          required: [],
        },
      },
    },
    {
      type: 'webhook' as const,
      name: 'check_availability',
      description: 'Check the calendar for available time slots on a specific date. Call get_services first and pass the service_id so the result correctly accounts for that service\'s duration — the response will explicitly tell you which start times are blocked for that duration, so you do not need to calculate overlaps yourself.',
      apiSchema: {
        url: `${appUrl}/api/calendar-tool/${userId}/check-availability`,
        method: 'POST' as const,
        requestHeaders: webhookSecretHeader,
        requestBodySchema: {
          type: 'object' as const,
          properties: {
            date: { type: 'string' as const, description: 'Date to check in YYYY-MM-DD format' },
            service_id: { type: 'string' as const, description: 'UUID of the service the customer wants, from get_services. Used to account for its duration when determining valid start times.' },
          } as Record<string, ElevenLabs.LiteralJsonSchemaProperty>,
          required: ['date', 'service_id'],
        },
      },
    },
    {
      type: 'webhook' as const,
      name: 'book_appointment',
      description: 'Book a brand NEW appointment on the calendar for a customer who does not already have one for this request. Do NOT use this tool to change the time/date/service of an existing booking — use reschedule_appointment for that instead. You MUST ask the customer which service they want before calling this, you must also call get-current-time to confirm todays date. Call get_services first if you have not already, then confirm the service with the customer before proceeding. You MUST also call check_availability for the requested date first and confirm the exact time does not overlap with any existing booking returned by it — never call book_appointment for a time slot that conflicts with another booking.',
      apiSchema: {
        url: `${appUrl}/api/calendar-tool/${userId}/book-appointment`,
        method: 'POST' as const,
        requestHeaders: webhookSecretHeader,
        requestBodySchema: {
          type: 'object' as const,
          properties: {
            date: { type: 'string' as const, description: 'Date in YYYY-MM-DD format' },
            time: { type: 'string' as const, description: 'Time in HH:MM 24-hour format' },
            customer_name: { type: 'string' as const, description: 'Full name of the customer' },
            phone_number: { type: 'string' as const, description: 'Phone number of the customer' },
            service_id: { type: 'string' as const, description: 'UUID of the service the customer wants to book. Call get_services first to get available service IDs.' },
            conversation_id: { type: 'string' as const, dynamicVariable: 'system__conversation_id' },
          } as Record<string, ElevenLabs.LiteralJsonSchemaProperty>,
          required: ['date', 'time', 'customer_name', 'phone_number', 'service_id'],
        },
      },
    },
    {
      type: 'webhook' as const,
      name: 'get_bookings',
      description: 'Look up a customer\'s upcoming confirmed bookings by their phone number, scoped to this business. Use this whenever the customer wants to know what appointments they have coming up, or as a fallback when cancel_appointment/reschedule_appointment cannot find a unique match and you need to read out their bookings so the customer can clarify which one they mean.',
      apiSchema: {
        url: `${appUrl}/api/calendar-tool/${userId}/get-bookings`,
        method: 'POST' as const,
        requestHeaders: webhookSecretHeader,
        requestBodySchema: {
          type: 'object' as const,
          properties: {
            phone_number: { type: 'string' as const, description: 'Phone number of the customer' },
          } as Record<string, ElevenLabs.LiteralJsonSchemaProperty>,
          required: ['phone_number'],
        },
      },
    },
    {
      type: 'webhook' as const,
      name: 'cancel_appointment',
      description: 'Permanently cancel an appointment with no replacement booking. Ask the customer for their phone number and the service name their appointment is for, then call this directly with phone_number and service — the booking is looked up deterministically on the backend, you do not need to call get_bookings first. If the response says multiple bookings matched, ask the customer what date the appointment is on and call again including date. This removes the event from Google Calendar and marks the booking as cancelled. If the customer wants to change the time/date/service instead of cancelling outright (e.g. "I changed my mind", "can we move it", "reschedule"), use reschedule_appointment instead — do NOT call cancel_appointment followed by book_appointment yourself.',
      apiSchema: {
        url: `${appUrl}/api/calendar-tool/${userId}/cancel-appointment`,
        method: 'POST' as const,
        requestHeaders: webhookSecretHeader,
        requestBodySchema: {
          type: 'object' as const,
          properties: {
            phone_number: { type: 'string' as const, description: 'Phone number confirmed with the customer' },
            service: { type: 'string' as const, description: 'Name of the service the appointment is for, as the customer described it' },
            date: { type: 'string' as const, description: 'Optional. Date of the appointment in YYYY-MM-DD format — only needed if the first call reports multiple matching bookings' },
            google_event_id: { type: 'string' as const, description: 'Optional. If you already have this from get_bookings you can pass it directly instead of phone_number+service' },
            conversation_id: { type: 'string' as const, dynamicVariable: 'system__conversation_id' },
          } as Record<string, ElevenLabs.LiteralJsonSchemaProperty>,
          required: ['phone_number'],
        },
      },
    },
    {
      type: 'webhook' as const,
      name: 'reschedule_appointment',
      description: 'Change the date, time, and/or service of an EXISTING appointment in a single step. Use this any time the customer wants to move, change, or "reschedule" a booking they already have, including vague phrasing like "I changed my mind" or "can we do a different time" — this is the correct tool for all of those, not cancel_appointment + book_appointment. Ask the customer for their phone number and the service name their current appointment is for, then call this directly with phone_number and old_service — the existing booking is looked up deterministically on the backend, you do not need to call get_bookings first. If the response says multiple bookings matched, ask the customer what date their current appointment is on and call again including current_date. Call check_availability for the new date (and new service if it is changing) before calling this, so you offer a time that does not overlap another booking. This atomically cancels the old appointment and creates the new one. If the new time turns out to be unavailable the whole reschedule is rejected and the customer\'s original appointment stays confirmed and unchanged — simply call check_availability and then call reschedule_appointment again with a different time. Never call book_appointment to recover from a failed reschedule.',
      apiSchema: {
        url: `${appUrl}/api/calendar-tool/${userId}/reschedule-appointment`,
        method: 'POST' as const,
        requestHeaders: webhookSecretHeader,
        requestBodySchema: {
          type: 'object' as const,
          properties: {
            phone_number: { type: 'string' as const, description: 'Phone number confirmed with the customer' },
            old_service: { type: 'string' as const, description: 'Name of the service the customer\'s CURRENT appointment is for, as they described it' },
            current_date: { type: 'string' as const, description: 'Optional. Date of the CURRENT appointment in YYYY-MM-DD format — only needed if the first call reports multiple matching bookings' },
            date: { type: 'string' as const, description: 'NEW date in YYYY-MM-DD format' },
            time: { type: 'string' as const, description: 'NEW time in HH:MM 24-hour format' },
            service_id: { type: 'string' as const, description: 'UUID of the NEW service, only if the customer is also changing the service. Omit to keep the original service.' },
            google_event_id: { type: 'string' as const, description: 'Optional. If you already have this from get_bookings you can pass it directly instead of phone_number+old_service' },
            conversation_id: { type: 'string' as const, dynamicVariable: 'system__conversation_id' },
          } as Record<string, ElevenLabs.LiteralJsonSchemaProperty>,
          required: ['phone_number', 'date', 'time'],
        },
      },
    },
  ]

  // Indexed access, not dot access: the column was originally created with spaces in
  // its name, so both spellings have to be tolerated for older tenant rows.
  const agentPrompt = `${CALLER_IDENTITY_RULES}${tenant.agent_prompt ?? ''}`

  const tenantRow = tenant as Record<string, unknown>
  const agentId = (tenantRow['elevenlabs_agent_id'] ?? tenantRow['elevenlabs agent id'] ?? null) as string | null

  if (!agentId) {
    const response = await elevenlabs.conversationalAi.agents.create({
      name: `BookBotics - ${tenant.business_name}`,
      conversationConfig: {
        tts: { voiceId: 'Gubgw9l4dtIoQA9YZHgx', modelId: 'eleven_flash_v2' },
        agent: {
          firstMessage: `Hi, this is ${tenant.ai_name} from ${tenant.business_name}. How can I help you today?`,
          prompt: { prompt: agentPrompt, llm: 'claude-haiku-4-5', tools: calendarTools },
        },
      },
    })

    const { error: updErr } = await supabase
      .from('tenants')
      .update({ elevenlabs_agent_id: response.agentId })
      .eq('id', userId)
    if (updErr) throw updErr
  } else {
    await elevenlabs.conversationalAi.agents.update(agentId, {
      name: `BookBotics - ${tenant.business_name}`,
      conversationConfig: {
        tts: { voiceId: 'Gubgw9l4dtIoQA9YZHgx', modelId: 'eleven_flash_v2' },
        agent: {
          firstMessage: `Hi, this is ${tenant.ai_name} from ${tenant.business_name}. How can I help you today?`,
          prompt: { prompt: agentPrompt, llm: 'claude-haiku-4-5', tools: calendarTools },
        },
      },
    })
  }
}


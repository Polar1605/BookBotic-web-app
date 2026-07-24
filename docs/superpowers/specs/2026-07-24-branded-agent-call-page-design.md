# Branded Agent Call Page

## Problem

The "Agent Link" shown on the AI Assistant Setup page currently points to
`https://elevenlabs.io/app/talk-to?agent_id=<id>`. When a business shares this
link with their customers, it visibly redirects to an ElevenLabs-branded page,
which undercuts the sense that the AI assistant is the business's (and
BookBotic's) own product.

## Goal

Replace that link with a page hosted on our own domain that runs the same
ElevenLabs conversational agent, styled entirely as our own product, with no
ElevenLabs UI or branding visible to the end caller.

## Approach

`@elevenlabs/react` is already a project dependency (unused so far). It
exposes a `useConversation` hook that opens a call session directly against
ElevenLabs' realtime API from the browser — audio never proxies through our
server, and no ElevenLabs-hosted page is ever loaded. We build our own call
UI around that hook.

The existing agent link already worked without any authentication, so agents
are public (`startSession({ agentId })` needs no signed URL).

## Architecture

Three pieces:

1. **Public call page** — `app/talk/[userId]/page.tsx` (client component, no
   Clerk auth — the business's customers aren't logged in).
2. **Public agent-info API** — `GET /api/public/talk/[userId]` (no auth),
   returns just enough to brand the page and start the call.
3. **Updated Agent Link field** — `app/AI_Assistant/page.tsx` now displays
   `${NEXT_PUBLIC_APP_URL}/talk/${userId}` instead of the elevenlabs.io URL.

### `GET /api/public/talk/[userId]`

Mirrors the existing `app/api/calendar-tool/[userId]/*` pattern: no Clerk
session, resolve `userId` → tenant row via `createAdminSupabaseClient()`.

- 200: `{ business_name: string | null, ai_name: string | null, elevenlabs_agent_id: string }`
- 404: `{ error: string }` when the tenant doesn't exist or has no
  `elevenlabs_agent_id` yet (agent not created).

No prompt, services, or business hours are exposed — only what's needed to
label the page and open the call, matching what was already implicitly
public in the old link (the raw `agent_id`).

### `app/talk/[userId]/page.tsx`

On mount, fetches `/api/public/talk/[userId]`.

- **Loading** — shimmer skeleton (same visual pattern as `AI_Assistant/page.tsx`).
- **Not found** (404 or missing `elevenlabs_agent_id`) — static "This
  assistant isn't available" message, no call button.
- **Ready** — header "Talk to `{ai_name}`" / "`{business_name}`", centered
  card styled with the existing dark theme tokens (`bg-canvas`, `bg-surface`,
  `border-line`, `text-ink`, `text-muted`, `animate-fade-in-up`), and a single
  circular call control with three states:
  - **Idle** — "Start Call" button.
  - **Connecting** — spinner + "Connecting…" (same spinner pattern used for
    the "Saving…" state elsewhere).
  - **Active** — pulsing orb around the button, animating differently for
    "listening" vs "agent speaking" (driven by `conversation.isSpeaking`),
    plus an "End Call" button.

Call flow: on "Start Call", request mic permission via
`navigator.mediaDevices.getUserMedia({ audio: true })`, then
`conversation.startSession({ agentId })` from `useConversation()`. On "End
Call" (or the SDK ending the session on its own), call `endSession()` and
return to idle so the user can call again.

### Error handling

- Public API 404 → page renders the "not available" state; no retry needed
  since nothing will change without the business configuring an agent.
- Mic permission denied, `getUserMedia` unavailable, or `startSession`
  throws/disconnects unexpectedly → inline error text under the call button,
  state resets to idle, user can press "Start Call" again.

### Changes to existing code

- `app/api/ai-assistant/route.ts`: `normalizeTenant`'s callers (`GET` and
  `PATCH` handlers) include `id: userId` in the JSON response so the client
  page can build the new link without a separate lookup.
- `app/AI_Assistant/page.tsx`: agent link display changes from
  `https://elevenlabs.io/app/talk-to?agent_id=${agentLink}` to
  `${process.env.NEXT_PUBLIC_APP_URL}/talk/${userId}`, using the `id` now
  returned by `/api/ai-assistant`.

## Out of scope

- Live transcript display (status indicator only, per decision).
- Copy-to-clipboard / QR code for the link (field stays read-only text, same
  as today).
- Any change to how the agent itself is created/configured
  (`Backend/create-agent.ts` is untouched).

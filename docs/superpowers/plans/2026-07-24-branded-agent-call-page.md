# Branded Agent Call Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the ElevenLabs-hosted agent link with a page on our own domain (`/talk/[userId]`) that runs the same conversational agent through a fully custom, ElevenLabs-branding-free call UI.

**Architecture:** A public (no-Clerk) API route resolves `userId` → tenant branding + `elevenlabs_agent_id` via the admin Supabase client. A public client page fetches that, then opens a browser-direct realtime session with `useConversation()` from `@elevenlabs/react` — audio never proxies through our server and no ElevenLabs page is ever loaded. The AI Assistant setup page swaps its displayed link to point at the new page.

**Tech Stack:** Next.js 16.2.6 (App Router, modified — see Global Constraints), React 19, `@elevenlabs/react` `^1.6.4` (`useConversation` hook), Supabase (`createAdminSupabaseClient`), Tailwind v4 with the project's dark theme tokens.

## Global Constraints

- **Modified Next.js:** This is NOT stock Next.js (per `AGENTS.md`). Before writing route/page code, read `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md` and `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/dynamic-routes.md`. Heed any deprecation notices.
- **Dynamic route params are async:** Every existing route in `app/api/calendar-tool/[userId]/*` types the second handler arg as `{ params: Promise<{ userId: string }> }` and `await params`. Match that exactly. Page components under dynamic segments receive `params` as a Promise too.
- **No new dependencies.** `@elevenlabs/react` is already installed. Do not add a test runner or any other package.
- **No test framework exists** in this repo. Each task's verification is `npm run lint`, `npm run build`, and the explicit manual check written into that task — there are no unit-test files to write.
- **Public routes use the admin client, never Clerk.** The business's customers are not logged in. Resolve `userId` → tenant with `createAdminSupabaseClient()` from `@/Backend/supabase-admin`, exactly like `app/api/calendar-tool/[userId]/get-services/route.ts`.
- **Theme tokens (verbatim):** `bg-canvas`, `bg-surface`, `bg-surface-2`, `bg-surface-3`, `border-line`, `border-line-strong`, `text-ink`, `text-muted`, `text-faint`, `border-accent`, `ring-accent`, `animate-fade-in-up`. Use these; do not introduce raw hex colors.
- **Link format (verbatim):** `${process.env.NEXT_PUBLIC_APP_URL}/talk/${userId}`. `NEXT_PUBLIC_APP_URL` is already set in `.env`.

---

## File Structure

- **Create** `app/api/public/talk/[userId]/route.ts` — public `GET`; returns `{ business_name, ai_name, elevenlabs_agent_id }` or 404. One responsibility: expose the minimum needed to brand + start a call.
- **Create** `app/talk/[userId]/page.tsx` — public client page; the branded call UI wrapping `useConversation()`. Self-contained; only dependency is the public API above.
- **Modify** `app/api/ai-assistant/route.ts` — `normalizeTenant` returns `id` so the setup page can build the link. GET/PATCH responses already spread `normalizeTenant` output, so they inherit `id` automatically.
- **Modify** `app/AI_Assistant/page.tsx` — store `id`, display the new `/talk/${id}` link instead of the elevenlabs.io URL.

---

### Task 1: Public agent-info API route

**Files:**
- Create: `app/api/public/talk/[userId]/route.ts`

**Interfaces:**
- Consumes: `createAdminSupabaseClient` from `@/Backend/supabase-admin`.
- Produces: `GET /api/public/talk/[userId]` →
  - 200 `{ business_name: string | null, ai_name: string | null, elevenlabs_agent_id: string }`
  - 404 `{ error: string }` when the tenant row is missing or has no `elevenlabs_agent_id`.
  - Column-name resilience: tenant columns may be stored as either snake_case (`ai_name`) or spaced (`ai name`), per `normalizeTenant` in `app/api/ai-assistant/route.ts`. Read defensively with the same key fallbacks.

- [ ] **Step 1: Read the modified-Next.js docs**

Read `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md` and `.../03-api-reference/03-file-conventions/dynamic-routes.md`. Confirm the async-`params` signature still matches the pattern below; if a deprecation notice changes it, follow the docs and note it in the commit.

- [ ] **Step 2: Write the route**

Create `app/api/public/talk/[userId]/route.ts`:

```typescript
import { NextResponse } from 'next/server'
import { createAdminSupabaseClient } from '@/Backend/supabase-admin'

type TenantRow = Record<string, unknown>

function getString(data: TenantRow, keys: string[]): string | null {
  for (const key of keys) {
    const value = data[key]
    if (typeof value === 'string' && value.length > 0) return value
  }
  return null
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ userId: string }> }
) {
  const { userId } = await params

  const admin = createAdminSupabaseClient()
  const { data, error } = await admin
    .from('tenants')
    .select('*')
    .eq('id', userId)
    .maybeSingle()

  if (error) {
    console.error(error)
    return NextResponse.json({ error: 'Lookup failed' }, { status: 500 })
  }

  const agentId = data ? getString(data, ['elevenlabs_agent_id', 'elevenlabs agent id']) : null
  if (!data || !agentId) {
    return NextResponse.json({ error: 'Assistant not available' }, { status: 404 })
  }

  return NextResponse.json({
    business_name: getString(data, ['business_name', 'business name']),
    ai_name: getString(data, ['ai name', 'ai_name']),
    elevenlabs_agent_id: agentId,
  })
}
```

- [ ] **Step 3: Lint + typecheck via build**

Run: `npm run lint`
Expected: no errors for the new file.

- [ ] **Step 4: Manual verification**

Start the dev server (`npm run dev`) if not running. With a known good `userId` that has an agent, run:

Run: `curl -s http://localhost:3000/api/public/talk/<REAL_USER_ID>`
Expected: `200` JSON with `business_name`, `ai_name`, and a non-null `elevenlabs_agent_id`.

Run: `curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/public/talk/does-not-exist`
Expected: `404`.

- [ ] **Step 5: Commit**

```bash
git add app/api/public/talk/[userId]/route.ts
git commit -m "feat: add public agent-info API for branded call page"
```

---

### Task 2: Return tenant `id` from the AI Assistant API

**Files:**
- Modify: `app/api/ai-assistant/route.ts` (the `normalizeTenant` function, ~lines 20-27)

**Interfaces:**
- Produces: `GET /api/ai-assistant` and `PATCH /api/ai-assistant` responses now include `id: string` (the Clerk `userId`), alongside the existing `business_name`, `ai_name`, `agent_prompt`, `elevenlabs_agent_id`, `services`, `business_hours`.

**Why `id` and not just reuse `elevenlabs_agent_id`:** the new link is keyed on the tenant `userId` (so the public route can resolve services/branding the same way the calendar-tool routes do), not on the raw agent id.

- [ ] **Step 1: Thread `userId` into `normalizeTenant`**

In `app/api/ai-assistant/route.ts`, change `normalizeTenant` to accept the id and include it. Replace the current function (lines 20-27):

```typescript
function normalizeTenant(data: TenantRow, id: string) {
  return {
    id,
    business_name: getStringField(data, ['business_name', 'business name']) ?? null,
    ai_name: getStringField(data, ['ai name', 'ai_name']) ?? null,
    agent_prompt: getStringField(data, ['agent prompt', 'agent_prompt']) ?? null,
    elevenlabs_agent_id: getStringField(data, ['elevenlabs_agent_id', 'elevenlabs agent id']) ?? null,
  }
}
```

- [ ] **Step 2: Update both callers to pass `userId`**

In the `GET` handler, change the `normalizeTenant(data)` call (~line 112) to:

```typescript
  const tenant = normalizeTenant(data, userId)
```

In the `PATCH` handler, change the `normalizeTenant(refreshed)` call (~line 212) to:

```typescript
  const tenant = normalizeTenant(refreshed, userId)
```

(Both handlers already have `userId` in scope from `await auth()`.)

- [ ] **Step 3: Lint + build**

Run: `npm run build`
Expected: compiles with no type errors. The `id` field flows through the existing `{ ...tenant, services, business_hours }` response spreads automatically.

- [ ] **Step 4: Manual verification**

With the dev server running and signed in, in the browser devtools Network tab load `/AI_Assistant` and inspect the `GET /api/ai-assistant` response.
Expected: response JSON contains an `id` matching your Clerk user id.

- [ ] **Step 5: Commit**

```bash
git add app/api/ai-assistant/route.ts
git commit -m "feat: return tenant id from ai-assistant API"
```

---

### Task 3: Branded public call page

**Files:**
- Create: `app/talk/[userId]/page.tsx`

**Interfaces:**
- Consumes: `GET /api/public/talk/[userId]` (Task 1); `useConversation` from `@elevenlabs/react`.
- Produces: the public route `/talk/[userId]` (no further consumers).

**Behavior (from spec):** on mount fetch the public API. States: loading (skeleton) → not-available (404 / missing agent) → ready. Ready shows "Talk to {ai_name}" / "{business_name}" and one call control with idle / connecting / active sub-states. Start Call requests mic permission then `startSession({ agentId })`; End Call (or an unexpected disconnect) calls `endSession()` and returns to idle. Any failure (mic denied, `getUserMedia` missing, `startSession` throws) shows inline error text under the button and resets to idle. No live transcript.

- [ ] **Step 1: Read the modified-Next.js client-component + dynamic-page docs**

Confirm from the docs read in Task 1 how a page under `app/talk/[userId]/` receives `params` and how `"use client"` pages access route params in this Next version. In stock Next 16 a client page reads params via the `useParams()` hook (from `next/navigation`) rather than awaiting a prop; verify this against the docs and use whatever the docs specify. The code below assumes `useParams()`.

- [ ] **Step 2: Write the page**

Create `app/talk/[userId]/page.tsx`:

```tsx
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { useConversation } from "@elevenlabs/react";

type TalkInfo = {
  business_name: string | null;
  ai_name: string | null;
  elevenlabs_agent_id: string;
};

type LoadState =
  | { status: "loading" }
  | { status: "unavailable" }
  | { status: "ready"; info: TalkInfo };

export default function TalkPage() {
  const params = useParams<{ userId: string }>();
  const userId = params.userId;

  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [callError, setCallError] = useState<string | null>(null);
  const startingRef = useRef(false);

  const conversation = useConversation();
  const { status: convStatus, isSpeaking } = conversation;
  const isConnected = convStatus === "connected";
  const isConnecting = convStatus === "connecting";

  useEffect(() => {
    let cancelled = false;
    async function loadInfo() {
      try {
        const res = await fetch(`/api/public/talk/${userId}`, { cache: "no-store" });
        if (!res.ok) {
          if (!cancelled) setLoad({ status: "unavailable" });
          return;
        }
        const info: TalkInfo = await res.json();
        if (!cancelled) setLoad({ status: "ready", info });
      } catch {
        if (!cancelled) setLoad({ status: "unavailable" });
      }
    }
    loadInfo();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const startCall = useCallback(async () => {
    if (load.status !== "ready" || startingRef.current) return;
    startingRef.current = true;
    setCallError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Microphone access isn't supported in this browser.");
      }
      await navigator.mediaDevices.getUserMedia({ audio: true });
      await conversation.startSession({ agentId: load.info.elevenlabs_agent_id });
    } catch (err) {
      setCallError(
        err instanceof Error && err.name === "NotAllowedError"
          ? "Microphone permission is required to start the call."
          : err instanceof Error
            ? err.message
            : "Couldn't start the call. Please try again."
      );
    } finally {
      startingRef.current = false;
    }
  }, [conversation, load]);

  const endCall = useCallback(async () => {
    try {
      await conversation.endSession();
    } catch {
      /* already ended */
    }
  }, [conversation]);

  if (load.status === "loading") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <div className="w-full max-w-md animate-fade-in-up rounded-3xl border border-line bg-surface p-8">
          <div className="mx-auto mb-4 h-6 w-40 animate-pulse rounded-full bg-surface-3" />
          <div className="mx-auto mb-8 h-4 w-28 animate-pulse rounded-full bg-surface-3" />
          <div className="mx-auto h-28 w-28 animate-pulse rounded-full bg-surface-3" />
        </div>
      </main>
    );
  }

  if (load.status === "unavailable") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <div className="w-full max-w-md animate-fade-in-up rounded-3xl border border-line bg-surface p-8 text-center">
          <p className="text-lg font-medium text-ink">This assistant isn&apos;t available</p>
          <p className="mt-2 text-sm text-muted">
            The link may be incorrect or the assistant hasn&apos;t been set up yet.
          </p>
        </div>
      </main>
    );
  }

  const { info } = load;
  const orbState = isConnected ? (isSpeaking ? "speaking" : "listening") : "idle";

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="w-full max-w-md animate-fade-in-up rounded-3xl border border-line bg-surface p-8 text-center">
        <h1 className="text-2xl font-semibold text-ink">
          Talk to {info.ai_name ?? "our assistant"}
        </h1>
        {info.business_name && (
          <p className="mt-1 text-sm text-muted">{info.business_name}</p>
        )}

        <div className="my-10 flex justify-center">
          <div
            className={[
              "relative flex h-32 w-32 items-center justify-center rounded-full border transition-colors",
              isConnected ? "border-accent" : "border-line-strong",
              orbState === "speaking" ? "animate-pulse" : "",
            ].join(" ")}
          >
            {isConnected && (
              <span
                className={[
                  "absolute inset-0 rounded-full",
                  orbState === "speaking"
                    ? "animate-ping bg-accent/20"
                    : "bg-accent/5",
                ].join(" ")}
                aria-hidden
              />
            )}
            <span className="relative text-sm font-medium text-ink">
              {isConnecting
                ? "Connecting…"
                : isConnected
                  ? isSpeaking
                    ? "Speaking"
                    : "Listening"
                  : "Ready"}
            </span>
          </div>
        </div>

        {!isConnected ? (
          <button
            type="button"
            onClick={startCall}
            disabled={isConnecting}
            className="inline-flex items-center justify-center rounded-full border border-accent bg-surface-2 px-8 py-3 text-sm font-medium text-ink transition hover:bg-surface-3 disabled:opacity-60"
          >
            {isConnecting ? "Connecting…" : "Start Call"}
          </button>
        ) : (
          <button
            type="button"
            onClick={endCall}
            className="inline-flex items-center justify-center rounded-full border border-line-strong bg-surface-2 px-8 py-3 text-sm font-medium text-ink transition hover:bg-surface-3"
          >
            End Call
          </button>
        )}

        {callError && <p className="mt-4 text-sm text-muted">{callError}</p>}
      </div>
    </main>
  );
}
```

- [ ] **Step 3: Verify the `useConversation` API shape against the installed SDK**

The property/method names above (`status`, `isSpeaking`, `startSession({ agentId })`, `endSession()`) are the `@elevenlabs/react` v1.6.x public API. Confirm by opening `node_modules/@elevenlabs/react/dist/index.d.ts` (or the package's `.d.ts`) and checking the `useConversation` return type. If a name differs in the installed version, use the installed name and keep the same behavior.

Run: `npm run build`
Expected: compiles with no type errors. If a name mismatch surfaces as a type error, fix it per the `.d.ts`.

- [ ] **Step 4: Manual verification in the browser**

With the dev server running, open `http://localhost:3000/talk/<REAL_USER_ID>`.
Expected: branded card shows "Talk to {ai_name}" / "{business_name}", no ElevenLabs logo anywhere. Click **Start Call**, allow the mic → orb switches to Listening/Speaking, agent responds through your speakers. Click **End Call** → returns to Ready.

Then open `http://localhost:3000/talk/does-not-exist`.
Expected: "This assistant isn't available" card, no call button.

Finally, deny mic permission on a fresh Start Call.
Expected: inline "Microphone permission is required…" text, state back to Ready.

- [ ] **Step 5: Commit**

```bash
git add "app/talk/[userId]/page.tsx"
git commit -m "feat: add branded public call page"
```

---

### Task 4: Point the Agent Link at the branded page

**Files:**
- Modify: `app/AI_Assistant/page.tsx` (state + link field, lines ~19-26, ~43, ~59-65, ~160-172, ~252-257)

**Interfaces:**
- Consumes: `id` from `GET /api/ai-assistant` (Task 2).
- Produces: the read-only Agent Link input now shows `${NEXT_PUBLIC_APP_URL}/talk/${userId}`.

- [ ] **Step 1: Add `id` to the data type**

In `app/AI_Assistant/page.tsx`, add `id` to the `AiAssistantData` type (currently lines 19-26):

```tsx
type AiAssistantData = {
  id: string;
  business_name: string | null;
  ai_name: string | null;
  agent_prompt: string | null;
  elevenlabs_agent_id: string | null;
  services: Service[];
  business_hours: Array<{ id?: string; day_of_week: number; open_time: string; close_time: string }>;
};
```

- [ ] **Step 2: Replace the `agentLink` state with a `userId` state**

Change the state declaration (line ~43) from:

```tsx
  const [agentLink, setAgentLink] = useState("");
```

to:

```tsx
  const [userId, setUserId] = useState("");
```

- [ ] **Step 3: Set `userId` from both load and save responses**

In `loadData` (line ~63) replace:

```tsx
        setAgentLink(data.elevenlabs_agent_id ?? "");
```

with:

```tsx
        setUserId(data.id ?? "");
```

In the save/PATCH success handler (line ~170) replace:

```tsx
      setAgentLink(updated.elevenlabs_agent_id ?? "");
```

with:

```tsx
      setUserId(updated.id ?? "");
```

(If the `updated` variable there is typed, add `id: string` to that type too, matching Step 1.)

- [ ] **Step 4: Render the new link**

Replace the input value (line ~254):

```tsx
                    value={agentLink ? `https://elevenlabs.io/app/talk-to?agent_id=${agentLink}` : ""}
```

with:

```tsx
                    value={userId ? `${process.env.NEXT_PUBLIC_APP_URL}/talk/${userId}` : ""}
```

- [ ] **Step 5: Build**

Run: `npm run build`
Expected: no type errors (no lingering references to `agentLink`).

- [ ] **Step 6: Manual verification**

With the dev server running and signed in, open `/AI_Assistant`.
Expected: the Agent Link field reads `https://<your NEXT_PUBLIC_APP_URL>/talk/<your userId>` — not an elevenlabs.io URL. Copy it into a new tab and confirm it opens the branded page from Task 3.

- [ ] **Step 7: Commit**

```bash
git add app/AI_Assistant/page.tsx
git commit -m "feat: point agent link at branded call page"
```

---

## Self-Review

**Spec coverage:**
- Public call page (`app/talk/[userId]/page.tsx`) → Task 3. ✅
- Public agent-info API (`GET /api/public/talk/[userId]`) → Task 1. ✅
- Updated Agent Link field → Task 4. ✅
- `normalizeTenant` returns `id` in GET + PATCH → Task 2. ✅
- Loading / not-found / ready states, idle/connecting/active call control, mic-permission + error handling, no transcript → Task 3 behavior block + code. ✅
- Out-of-scope items (transcript, copy/QR, agent-creation changes) → not implemented, as required. ✅

**Placeholder scan:** No TBD/TODO; all code is complete; "add error handling" is replaced by concrete try/catch and inline error text. ✅

**Type consistency:** `elevenlabs_agent_id` (never null on the 200 path), `id: string`, `useConversation()` fields (`status`, `isSpeaking`, `startSession`, `endSession`) used consistently across Tasks 1-4. `setUserId`/`userId` replace `agentLink` everywhere it appeared. ✅

**Deviations from skill defaults:** No TDD unit tests — the repo has no test runner and adding one is out of scope; verification uses `npm run build`/`lint` + explicit manual checks, matching the codebase's zero-test convention. Flagged to the user before writing.

-- Run this in the Supabase SQL editor before deploying.
--
-- Two independent defects, both caused by a column that could not express the state
-- the app needed:
--
-- 1. calls.booked was a snapshot taken once by the post-call webhook and never
--    revisited, so cancelling an appointment left its call reading "Booked" forever.
--    It also had no way to say "this call cancelled/moved an appointment", so those
--    calls landed in the anonymous "Not booked" bucket.
--
-- 2. Zero rows in business_hours meant both "never configured" (treat as unrestricted)
--    and "deliberately closed every day". The code could not tell them apart, so
--    deselecting every day silently produced a 24/7 agent.
--
--    SUPERSEDED: the app now reads zero rows as "closed, book nothing" in every case,
--    so the distinction below is no longer needed. The tenants.business_hours_configured
--    column is kept only so this migration stays safe to re-run against a database that
--    already has it; nothing in the app reads it.

-- What each call actually did: 'booked' | 'booking_cancelled' | 'cancelled' | 'rescheduled'.
-- NULL means the row predates this column; the dashboard falls back to `booked` for those.
alter table calls add column if not exists outcome text;

-- Caller identity captured at tool-invocation time. Previously the dashboard joined this
-- out of bookings filtered to status='confirmed', so the Caller and Phone columns went
-- blank the instant an appointment was cancelled or moved.
alter table calls add column if not exists customer_name text;
alter table calls add column if not exists customer_phone text;

-- Speeds up the dashboard's outcome-based stat counts.
create index if not exists calls_agent_outcome_idx
  on calls (elevenlabs_agent_id, outcome);

-- Separates "deliberately closed" from "never set up".
alter table tenants
  add column if not exists business_hours_configured boolean not null default false;

-- Any tenant that already has hours rows has demonstrably configured them. Existing
-- tenants who never opened the hours UI stay false, and so stay unrestricted rather
-- than having their agent abruptly refuse every booking.
update tenants t
   set business_hours_configured = true
 where t.elevenlabs_agent_id is not null
   and exists (
     select 1 from business_hours b
      where b.elevenlabs_agent_id = t.elevenlabs_agent_id
   );

-- Backfill outcomes for existing rows so historic calls render consistently.
update calls set outcome = 'booked' where outcome is null and booked is true;

-- Calls whose booking has since been cancelled are no longer "booked".
update calls c
   set outcome = 'booking_cancelled', booked = false
 where c.outcome = 'booked'
   and exists (
     select 1 from bookings b
      where b.elevenlabs_conversation_id = c.conversation_id
        and b.status = 'cancelled'
   )
   and not exists (
     select 1 from bookings b
      where b.elevenlabs_conversation_id = c.conversation_id
        and b.status = 'confirmed'
   );

# BookBotics: AI-Powered Voice Appointment Setting System — NUS Orbital Project CP2106

## 1. Motivation

BookBotics addresses a critical business challenge: missed calls represent lost revenue opportunities. The system automates appointment scheduling for service-oriented businesses through conversational AI, eliminating the need for manual call handling and enabling 24/7 customer accessibility.

## 2. Target Industries

Primary markets include medical clinics, restaurants, beauty salons, tuition centers, real estate consultations, fitness services, and home maintenance providers—essentially any business where phone-based appointment scheduling drives customer acquisition.

## 3. Project Scope

**Core Capabilities:**
- Autonomous phone call handling with real-time speech recognition
- Natural language processing via Claude Haiku for contextual responses
- Calendar integration preventing double-bookings
- Complete appointment lifecycle management (booking, rescheduling, cancellation)
- Conversation logging and analytics

**Intentional Limitations:**
The system explicitly excludes payment processing, CRM functionality, and walk-in queue management to maintain focused scope.

## 4. User Stories & Requirements

Ten primary user stories drive feature development, covering:
- Automatic call answering (US-01)
- Guided booking workflows (US-02)
- Calendar synchronization (US-03)
- Real-time availability checking (US-04)
- Rescheduling capabilities (US-05)
- Cancellation workflows (US-06)
- 24/7 operation (US-07)
- Call transcript access (US-08)
- Failed call logging (US-09)
- Analytics dashboards (US-10)

**Non-Functional Requirements:**
Voice latency under 1.5 seconds; 99.5% monthly uptime; ≥80% caller success rate; 24/7 availability.

## 5. System Architecture

**Technology Stack:**
- Frontend/Backend: Next.js 16 with Server Actions
- Authentication: Clerk with Google SSO
- Database: Supabase (PostgreSQL with Row-Level Security)
- Voice AI: ElevenLabs Conversational AI
- Calendar: Google Calendar API v3
- Deployment: Vercel

**Architecture Flow:**
Phone call initiates ElevenLabs conversational pipeline (STT → LLM → TTS), triggering Next.js backend for business logic, which queries Supabase and Google Calendar APIs for availability and booking confirmation.

## 6. Key Design Decisions

1. **Next.js Server Actions** over separate REST API for reduced latency
2. **ElevenLabs Conversational AI** replacing custom STT/LLM/TTS pipeline for reliability
3. **Supabase Row-Level Security** enforcing database-level tenant isolation
4. **Google-only authentication** simplifying calendar access requirements
5. **Web link over Twilio numbers** navigating Singapore regulatory complexity
6. **Soft deletes** preserving complete audit trails for rescheduling/cancellation

## 7. Implemented Features

### 7.1 Tenant Onboarding
Clerk webhooks provision tenant records with validated HMAC signatures, immediately routing owners to agent configuration.

### 7.2 Voice Pipeline
Streaming speech-to-text feeds Claude Haiku with tenant-specific system prompts; text-to-speech streams responses in real-time. Agent behavior dynamically adapts to business name, services, and hours.

### 7.3 Google Calendar Integration
- Free-busy queries prevent double-booking
- Event creation embeds booking details automatically
- Token refresh maintains persistent connections
- Event IDs enable reliable cancellations

### 7.4 Appointment Lifecycle
- **New booking:** Collects preferences, checks availability, creates calendar event, confirms verbally
- **Cancellation:** Identifies booking by phone/date, confirms intent, removes calendar event, marks status as cancelled
- **Rescheduling:** Locates existing booking, proposes alternatives, creates new event, removes original

### 7.5 Dashboard Analytics
Displays call statistics (total calls, booking rate, conversion percentage, duration averages), filterable by month/year with pagination; call transcripts available on-demand.

### 7.6 Services & Hours Configuration
Owners define service durations (directly flowing to calendar event lengths) and multi-window business hours (supporting lunch breaks or split shifts).

## 8. User Acceptance Testing Results

**System Tests (24 cases):**
- 21 passed
- 1 failed (ST-12: no business hours restricts all bookings)
- 2 partial passes (cancellation messaging, rescheduling language)

**Key Findings:**
- Double-booking prevention verified
- Outside-hours refusal validated
- Multi-booking edge cases handled correctly
- Tenant isolation confirmed
- Dashboard statistics accurate

**User Tests (10 cases):**
All critical business-owner and customer tasks validated:
- Unaided setup completed successfully
- Split-shift hours moderately intuitive
- Natural conversation flow confirmed
- Alternative time offers reduce abandonment
- Agent gracefully declines out-of-scope requests

**Known Issues:**
- Cancelled bookings still count toward conversion metrics
- Missing caller names/phones default to "unknown" in dashboard
- ST-12 test case failure (no hours = all bookings allowed)

## 9. Development Timeline

**13-week sprint** (May–July):
- Weeks 1–4: React/Next.js fundamentals and authentication
- Weeks 5–8: Backend integration (Supabase, ElevenLabs, Google Calendar)
- Weeks 9–12: Feature refinement (rescheduling, cancellation, dashboard)
- Week 13: Documentation and polish

**Key Learning:** Shifted from infrastructure to product quality—improving conversation naturalness and onboarding UX.

## 10. Future Improvements

1. Fix ST-12 test failure (unrestricted bookings with no configured hours)
2. Manual web-based booking for returning customers
3. Enhanced analytics (monthly/yearly trends, repeat-customer identification)
4. Additional calendar providers (Outlook, Apple Calendar)
5. Customizable AI voices

## Deployment

**Live at:** https://book-botic-web-app-six.vercel.app/
*(Note: Google verification pending; proceed through browser security warnings)*

---

**Level of Achievement:** Apollo 11 (Highest distinction)

import type { Metadata } from "next";
import Link from "next/link";
import Waveform from "../components/Waveform";
import Reveal from "../components/Reveal";

export const metadata: Metadata = {
  title: "How it works — BookBotics",
  description:
    "A walk through one real phone call, second by second: what your AI assistant says, what it checks, and what ends up on your calendar.",
};

// The page's spine: one call, annotated. Timestamps are real structure here — a call is a
// sequence in time — rather than decorative step numbers.
const MOMENTS: {
  at: string;
  speaker: "agent" | "caller";
  line: string;
  note: string;
}[] = [
  {
    at: "0:02",
    speaker: "agent",
    line: "Hi, this is Robin from Northside Barbers. How can I help you today?",
    note: "It picks up on the first ring, at any hour — evenings, weekends, and while you are mid-appointment. It introduces itself with your business name and the name you chose for it.",
  },
  {
    at: "0:09",
    speaker: "caller",
    line: "Hey — got anything for a fade tomorrow evening?",
    note: "Callers talk normally. There is no menu, no “press 1 for bookings”, and no need to say anything in a particular way.",
  },
  {
    at: "0:14",
    speaker: "agent",
    line: "We do fades — that's 45 minutes, $35. Let me check tomorrow for you.",
    note: "The price and the length come straight from the service list you filled in. It quotes your numbers and cannot invent its own.",
  },
  {
    at: "0:23",
    speaker: "agent",
    line: "I've got 6:15 or 7:00 free. Which suits you better?",
    note: "Before offering anything it reads your real calendar and your opening hours for that day. Times you are busy or closed are never offered.",
  },
  {
    at: "0:31",
    speaker: "caller",
    line: "Seven o'clock. It's Marcus, on 9019 2231.",
    note: "It takes the name and number it needs to hold the appointment, and reads them back if anything was unclear.",
  },
  {
    at: "0:44",
    speaker: "agent",
    line: "You're booked in, Marcus — fade, tomorrow at 7:00. See you then.",
    note: "The appointment is written to your calendar during the call. If a second caller asks for 7:00 a moment later, they are told it has gone.",
  },
  {
    at: "0:49",
    speaker: "caller",
    line: "Perfect, thanks.",
    note: "Once the call ends, it appears in your dashboard — who rang, how long it lasted, whether it turned into a booking, and the full conversation.",
  },
];

const CAPABILITIES = [
  {
    title: "Answers every call",
    body: "Day, night, weekends, and while you are busy with someone else. Nothing reaches voicemail, so nothing is lost.",
  },
  {
    title: "Quotes your prices",
    body: "It knows only the services you added, with your durations and your prices. It will not guess at a job it has never heard of.",
  },
  {
    title: "Never double-books",
    body: "Every time it offers is checked against your live calendar first, so two people cannot end up in the same slot.",
  },
  {
    title: "Stays inside your hours",
    body: "Set the windows you are open, day by day. It will not book outside them, even when a caller asks nicely.",
  },
  {
    title: "Moves and cancels bookings",
    body: "Callers can change or cancel what they already have. If the new time turns out to be taken, their original appointment is left exactly as it was.",
  },
  {
    title: "Writes everything down",
    body: "Each call is saved as a transcript you can read back later, alongside its length and whether it ended in a booking.",
  },
];

const SETUP = [
  {
    title: "Who it is",
    body: "Your business name, and the name your assistant introduces itself with on every call.",
  },
  {
    title: "What it knows",
    body: "Your assistant knows your business only through what you write in its instructions — everything else is a blank. Tell it what you would tell someone on their first day behind the counter: how you like customers greeted, where to park, what you do not take on, anything you always get asked. The more you put in, the fewer calls end with “let me get someone to ring you back”.",
  },
  {
    title: "What you sell",
    body: "Each service with how long it takes and what it costs. It needs at least one before it can book anything.",
  },
  {
    title: "When you're open",
    body: "One or more windows per day. A day with no windows is treated as closed.",
  },
];

export default function HowItWorksPage() {
  return (
    <main className="min-h-screen bg-canvas text-ink">
      <section className="bg-canvas-wash">
        <div className="mx-auto max-w-5xl px-6 pb-16 pt-16 md:pb-24 md:pt-24">
          <p className="animate-fade-in-up font-mono text-xs uppercase tracking-[0.2em] text-accent-bright">
            How it works
          </p>
          <h1
            className="animate-fade-in-up mt-5 max-w-3xl font-display text-4xl font-semibold leading-[1.1] tracking-tight text-ink md:text-5xl"
            style={{ animationDelay: "60ms" }}
          >
            Your phone rings at 7:40pm.
            <br />
            Nobody has to pick it up.
          </h1>
          <p
            className="animate-fade-in-up mt-6 max-w-xl text-lg leading-relaxed text-muted"
            style={{ animationDelay: "120ms" }}
          >
            Your assistant answers instead — it knows what you charge, what you have free, and when you are open.
            Here is one call from the first ring to the appointment in your calendar.
          </p>

          <div
            className="animate-fade-in-up mt-10 inline-flex items-center gap-3 rounded-full border border-line bg-surface/90 px-4 py-2.5 shadow-2xl shadow-black/40 backdrop-blur-md"
            style={{ animationDelay: "180ms" }}
          >
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-ok" />
            </span>
            <span className="text-xs font-medium text-ink">Call in progress</span>
            <Waveform bars={4} size="sm" />
            <span className="font-mono text-xs text-faint">0:49</span>
          </div>
        </div>
      </section>

      {/* The signature: one call, annotated second by second. */}
      <section>
        <div className="mx-auto max-w-5xl px-6 py-20">
          <Reveal>
            <h2 className="font-display text-3xl font-semibold text-ink">The call, second by second</h2>
            {/* Deliberately not "on the left / on the right" — the two columns stack on
                phones, where that would describe a layout the reader cannot see. */}
            <p className="mt-3 max-w-xl text-muted">
              What the caller hears, paired with what your assistant is doing at that moment.
            </p>
          </Reveal>

          <div className="relative mt-12">
            {/* The spine the timestamps sit on. Hidden from assistive tech — the mm:ss
                labels already carry the ordering. */}
            <div
              className="absolute bottom-6 left-[7px] top-2 w-px bg-gradient-to-b from-accent/50 via-line to-transparent"
              aria-hidden
            />

            <ol className="space-y-10">
              {MOMENTS.map((moment, i) => (
                <li key={moment.at} className="relative pl-8 md:pl-12">
                  <span
                    className="absolute left-0 top-1.5 h-[15px] w-[15px] rounded-full border-2 border-canvas bg-surface-3"
                    aria-hidden
                  />
                  <Reveal delay={40}>
                    <div className="grid gap-4 md:grid-cols-2 md:gap-8">
                      <div>
                        <div className="mb-2 flex items-center gap-2">
                          <span className="font-mono text-xs text-faint">{moment.at}</span>
                          <span className="text-xs font-medium uppercase tracking-wide text-faint">
                            {moment.speaker === "agent" ? "AI Assistant" : "Caller"}
                          </span>
                          {moment.speaker === "agent" ? <Waveform bars={3} size="sm" className="scale-75" /> : null}
                        </div>
                        <p
                          className={`rounded-2xl px-4 py-3 text-sm leading-relaxed text-ink ${
                            moment.speaker === "agent" ? "bg-accent/10" : "bg-surface-2"
                          }`}
                        >
                          {moment.line}
                        </p>
                      </div>
                      <p className="text-sm leading-relaxed text-muted md:pt-7">{moment.note}</p>
                    </div>
                  </Reveal>
                  {i === MOMENTS.length - 1 ? (
                    <Reveal delay={80}>
                      <p className="mt-8 font-mono text-xs text-faint">0:52 · call ended</p>
                    </Reveal>
                  ) : null}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section>
        <div className="mx-auto max-w-5xl px-6 py-20">
          <Reveal>
            <h2 className="font-display text-3xl font-semibold text-ink">What it can handle</h2>
          </Reveal>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {CAPABILITIES.map((item, i) => (
              <Reveal key={item.title} delay={i * 90}>
                <div className="h-full rounded-3xl border border-line bg-surface p-6 transition-all duration-200 hover:-translate-y-1 hover:border-line-strong">
                  <h3 className="text-base font-semibold text-ink">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{item.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section>
        <div className="mx-auto max-w-5xl px-6 pb-28 pt-20">
          <div className="grid gap-12 md:grid-cols-2 md:gap-16">
            {/* Linked to from the AI Assistant form. scroll-mt clears the sticky header,
                which would otherwise land on top of the heading. */}
            <div id="what-you-set-up" className="scroll-mt-28">
              <Reveal>
                <h2 className="font-display text-3xl font-semibold text-ink">What you set up</h2>
                <p className="mt-3 text-muted">
                  Four things, once. Change any of them and your assistant follows the new version on the very next
                  call.
                </p>
              </Reveal>
              <div className="mt-8 space-y-4">
                {SETUP.map((item, i) => (
                  <Reveal key={item.title} delay={i * 90}>
                    <div className="rounded-2xl border border-line bg-surface p-5 transition-colors duration-150 hover:border-line-strong">
                      <h3 className="text-sm font-semibold text-ink">{item.title}</h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-muted">{item.body}</p>
                    </div>
                  </Reveal>
                ))}
              </div>
              <Reveal delay={270}>
                <Link
                  href="/AI_Assistant"
                  className="mt-6 inline-flex items-center gap-1.5 rounded-full text-sm font-medium text-accent-bright transition-colors duration-150 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
                >
                  Set these up on the AI Assistant page
                  <span aria-hidden>→</span>
                </Link>
              </Reveal>
            </div>

            <div>
              <Reveal>
                <h2 className="font-display text-3xl font-semibold text-ink">What you see afterwards</h2>
                <p className="mt-3 text-muted">
                  Every call lands in your dashboard, whether it booked or not — so you can hear what your customers
                  are actually asking for.
                </p>
              </Reveal>
              <Reveal delay={90}>
                <div className="mt-8 overflow-hidden rounded-3xl border border-line bg-surface p-5 shadow-2xl shadow-black/40">
                  <div className="mb-4 flex items-center justify-between">
                    <span className="text-sm font-medium text-ink">Call Log</span>
                    <span className="text-xs text-faint">Yesterday</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="text-xs text-faint">
                          <th className="pb-3 pr-4 font-medium">Caller</th>
                          <th className="pb-3 pr-4 font-medium">Duration</th>
                          <th className="pb-3 font-medium">Outcome</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-t border-line">
                          <td className="py-3 pr-4 font-mono text-xs text-muted">Marcus</td>
                          <td className="py-3 pr-4 font-mono text-xs text-muted">0:52</td>
                          <td className="py-3">
                            <span className="inline-flex items-center rounded-full bg-ok/10 px-2.5 py-1 text-xs font-medium text-ok">
                              Booked
                            </span>
                          </td>
                        </tr>
                        <tr className="border-t border-line">
                          <td className="py-3 pr-4 font-mono text-xs text-muted">—</td>
                          <td className="py-3 pr-4 font-mono text-xs text-muted">0:18</td>
                          <td className="py-3">
                            <span className="inline-flex items-center rounded-full bg-surface-2 px-2.5 py-1 text-xs font-medium text-faint">
                              Not booked
                            </span>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <p className="mt-5 text-sm leading-relaxed text-muted">
                    Open any row to read the conversation word for word. Above the log you get the month&rsquo;s totals:
                    calls taken, calls booked, and how long the average one lasted.
                  </p>
                </div>
              </Reveal>
            </div>
          </div>
        </div>
      </section>

    </main>
  );
}

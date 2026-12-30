import type { Metadata } from "next";
import Link from "next/link";
import Reveal from "../components/Reveal";

export const metadata: Metadata = {
  title: "How it works | BookBotics",
  description: "See what your assistant says and does on a call from the first ring to the booking.",
};

const HERO_TITLE = ["Your phone rings at 7:40pm", "and you don't have to pick it up"];
const HERO_BODY =
  "Your assistant takes the call for you because it already knows your prices and when you're free. Here's what one call sounds like from the first ring to the booking.";

// The page's spine: one call, annotated. Timestamps are real structure here — a call is a
// sequence in time — rather than decorative step numbers.
const MOMENTS: {
  at: string;
  speaker: "agent" | "caller";
  line: string;
  note: string;
  booked?: boolean;
}[] = [
  {
    at: "0:02",
    speaker: "agent",
    line: "Hi this is Robin from Northside Barbers, how can I help?",
    note: "It picks up on the first ring at any hour even if you're halfway through an appointment. It greets people with your business name and whatever name you gave it.",
  },
  {
    at: "0:09",
    speaker: "caller",
    line: "Hey have you got anything for a fade tomorrow evening?",
    note: "People can talk the way they normally do because there's no menu to get through or special phrase to remember.",
  },
  {
    at: "0:14",
    speaker: "agent",
    line: "Yeah a fade is $35 and takes 45 minutes. Let me check tomorrow for you.",
    note: "The price and duration come from the service list you filled in so it only quotes your own numbers.",
  },
  {
    at: "0:23",
    speaker: "agent",
    line: "I've got 6:15 or 7:00 free so which one works better?",
    note: "It checks your calendar and opening hours first so it only offers times when you're actually free.",
  },
  {
    at: "0:31",
    speaker: "caller",
    line: "7:00 works and it's Marcus on 9019 2231",
    note: "It asks for the name and number it needs to hold the booking and reads them back if something wasn't clear.",
  },
  {
    at: "0:44",
    speaker: "agent",
    line: "All done Marcus, you're booked in for a fade tomorrow at 7:00",
    note: "The booking goes into your calendar while the caller is still on the phone so the next person who asks for 7:00 will be told it has gone.",
    booked: true,
  },
  {
    at: "0:49",
    speaker: "caller",
    line: "Perfect thanks",
    note: "After the call you can open your dashboard to see who rang and read the whole conversation.",
  },
];

const CAPABILITIES = [
  {
    title: "Answers every call",
    body: "It picks up at night and on weekends and while you're with another customer so calls don't end up in voicemail.",
  },
  {
    title: "Quotes your prices",
    body: "It only knows the services you've added so it won't make up a price for something you don't do.",
  },
  {
    title: "Never double-books",
    body: "It checks your live calendar before offering a time so two people can't end up in the same slot.",
  },
  {
    title: "Stays inside your hours",
    body: "You choose when you're open each day and it won't book outside that even if a caller asks nicely.",
  },
  {
    title: "Moves and cancels bookings",
    body: "Callers can ring back to change or cancel. If the new time is already taken their original booking stays put.",
  },
  {
    title: "Writes everything down",
    body: "Every call is saved as a transcript you can read later along with how long it took and whether they booked.",
  },
];

const SETUP = [
  {
    title: "Who it is",
    body: "Your business name and the name your assistant gives when it picks up.",
  },
  {
    title: "What it knows",
    body: "Your assistant only knows what you write in its instructions so tell it what you'd tell someone on their first day. That could be where customers can park or the jobs you don't take on. The more you add the less often it has to say “let me get someone to ring you back”.",
  },
  {
    title: "What you sell",
    body: "List each service with its price and how long it takes. You need at least one before it can book anything.",
  },
  {
    title: "When you're open",
    body: "Add the hours you're open each day and leave a day empty if you're closed.",
  },
];

const AFTERWARDS =
  "Click any call to read the full conversation. You'll also see how many calls came in that month and how many turned into bookings.";

const SECTION_HEADING = "text-[clamp(30px,3.2vw,44px)] font-normal leading-[1.1] tracking-[-0.03em]";
const HALF_HEADING = "text-[clamp(28px,2.7vw,38px)] font-normal leading-[1.1] tracking-[-0.03em]";

function bubbleClass(moment: (typeof MOMENTS)[number]) {
  if (moment.booked) return "bg-accent text-white";
  if (moment.speaker === "agent") return "bg-[#EFEDE8]";
  return "bg-surface shadow-[inset_0_0_0_1px_#DDD9D1]";
}

export default function HowItWorksPage() {
  return (
    <main className="min-h-screen bg-canvas text-[17px] text-ink">
      <section className="mx-auto max-w-[1200px] px-6 pb-[88px] pt-16">
        <h1 className="animate-fade-in-up text-[clamp(36px,4.4vw,60px)] font-normal leading-[1.04] tracking-[-0.045em]">
          {HERO_TITLE[0]}
          <br />
          <span className="text-[#7B766D]">{HERO_TITLE[1]}</span>
        </h1>
        <p
          className="animate-fade-in-up mt-7 max-w-[620px] text-[19px] text-muted text-pretty"
          style={{ animationDelay: "120ms" }}
        >
          {HERO_BODY}
        </p>
      </section>

      {/* The signature: one call, annotated second by second. */}
      <section className="border-y border-line">
        <div className="mx-auto max-w-[1200px] px-6 py-[88px]">
          <Reveal>
            <h2 className={SECTION_HEADING}>What happens on a call</h2>
            <p className="mb-10 mt-[14px] max-w-[560px] text-muted text-pretty">
              You can read what gets said along with what your assistant is doing at the time.
            </p>
          </Reveal>

          <ol>
            {MOMENTS.map((moment) => (
              <li key={moment.at}>
                <Reveal delay={40} className="turn">
                  <span className="pt-[14px] font-mono text-[15px] text-muted">{moment.at}</span>
                  <div className={`self-start rounded-[4px_16px_16px_16px] px-[18px] py-[14px] ${bubbleClass(moment)}`}>
                    <div className={`text-[14px] ${moment.booked ? "" : "text-muted"}`}>
                      {moment.speaker === "agent" ? "AI Assistant" : "Caller"}
                    </div>
                    {moment.line}
                  </div>
                  <p className="pt-[14px] text-[16px] text-muted text-pretty">{moment.note}</p>
                </Reveal>
              </li>
            ))}
          </ol>
          <div className="border-t border-line pt-[18px] text-[15px] text-muted">
            <span className="font-mono">0:52</span>&nbsp;&nbsp;Call ended
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1200px] px-6 py-24">
        <Reveal>
          <h2 className={`${SECTION_HEADING} mb-11`}>What it can handle</h2>
        </Reveal>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-[14px]">
          {CAPABILITIES.map((item, i) => (
            <Reveal key={item.title} delay={i * 90}>
              <div className="h-full rounded-[18px] bg-surface-2 px-6 pb-7 pt-6">
                <h3 className="mb-2 text-[18px] font-medium tracking-[-0.02em]">{item.title}</h3>
                <p className="text-[16px] text-muted text-pretty">{item.body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="border-t border-line">
        <div className="mx-auto flex max-w-[1200px] flex-wrap gap-x-20 gap-y-[72px] px-6 py-24">
          {/* Linked to from the AI Assistant form. */}
          <div id="what-you-set-up" className="min-w-0 flex-[1.15_1_420px] scroll-mt-8">
            <Reveal>
              <h2 className={HALF_HEADING}>What you set up</h2>
              <p className="mb-7 mt-[14px] text-muted text-pretty">
                There are only four things to fill in and any change you make is used on the very next call.
              </p>
            </Reveal>
            {SETUP.map((item, i) => (
              <Reveal
                key={item.title}
                delay={i * 90}
                className={`border-t border-line pt-[18px] ${i === SETUP.length - 1 ? "pb-[26px]" : "pb-[18px]"}`}
              >
                <h3 className="mb-1 text-[18px] font-medium">{item.title}</h3>
                <p className="text-[16px] text-muted">{item.body}</p>
              </Reveal>
            ))}
            <Link href="/AI_Assistant" className="btn btn-dark min-h-[52px] px-6 text-[16px]">
              Set up your assistant
            </Link>
          </div>

          <div className="min-w-0 flex-[1_1_380px]">
            <Reveal>
              <h2 className={HALF_HEADING}>What you see afterwards</h2>
              <p className="mb-7 mt-[14px] text-muted text-pretty">
                Every call shows up in your dashboard even if nobody booked so you can see what customers are really
                asking for.
              </p>
            </Reveal>
            <Reveal delay={90}>
              <div className="rounded-[18px] bg-surface-2 px-6 pb-3 pt-[22px]">
                <div className="flex justify-between gap-4 pb-3">
                  <span className="font-medium">Call Log</span>
                  <span className="text-[15px] text-muted">Yesterday</span>
                </div>
                <table className="w-full border-separate border-spacing-0 text-left text-[16px]">
                  <thead>
                    <tr className="text-[14px] text-muted">
                      <th scope="col" className="w-[38%] py-2 font-medium">
                        Caller
                      </th>
                      <th scope="col" className="w-[27%] py-2 font-medium">
                        Duration
                      </th>
                      <th scope="col" className="w-[35%] py-2 font-medium">
                        Outcome
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border-t border-line py-[14px] font-medium">Marcus</td>
                      <td className="border-t border-line py-[14px] font-mono text-[15px]">0:52</td>
                      <td className="border-t border-line py-[14px]">
                        <span className="rounded-full bg-accent px-3 py-1 text-[14px] font-medium text-white">
                          Booked
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <td className="border-t border-line py-[14px]">—</td>
                      <td className="border-t border-line py-[14px] font-mono text-[15px]">0:18</td>
                      <td className="border-t border-line py-[14px]">
                        <span className="rounded-full bg-surface px-3 py-1 text-[14px] font-medium text-muted">
                          Not booked
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="mt-5 text-[16px] text-muted text-pretty">{AFTERWARDS}</p>
            </Reveal>
          </div>
        </div>
      </section>
    </main>
  );
}

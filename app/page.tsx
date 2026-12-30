import Link from "next/link";
import { Show, SignInButton, SignUpButton } from "@clerk/nextjs";
import Reveal from "./components/Reveal";
import RobotHead from "./components/RobotHead";

const EXAMPLE_CALL: { at: string; speaker: "agent" | "caller"; line: string }[] = [
  { at: "0:09", speaker: "caller", line: "Hey have you got anything for a fade tomorrow evening?" },
  { at: "0:14", speaker: "agent", line: "Yeah a fade is $35 and takes 45 minutes. Let me check tomorrow for you." },
  { at: "0:23", speaker: "agent", line: "I've got 6:15 or 7:00 free so which one works better?" },
  { at: "0:31", speaker: "caller", line: "7:00 works and it's Marcus on 9019 2231" },
  { at: "0:44", speaker: "agent", line: "All done Marcus, you're booked in" },
];

// The shape of a conversation: each run of bars is one turn, in pixels.
const WAVEFORM: { speaker: "agent" | "caller"; heights: number[] }[] = [
  { speaker: "agent", heights: [8, 27, 26, 41, 82, 43, 69, 49, 62, 88, 36, 29, 24, 11] },
  { speaker: "caller", heights: [14, 20, 31, 58, 55, 84, 44, 68, 84, 48, 48, 25, 23, 8] },
  {
    speaker: "agent",
    heights: [
      14, 23, 36, 65, 83, 44, 56, 65, 74, 65, 28, 33, 18, 8, 20, 23, 59, 66, 60, 46, 45, 93, 70, 41, 34, 21, 15,
    ],
  },
  { speaker: "caller", heights: [10, 18, 42, 41, 75, 58, 47, 93, 57, 64, 32, 28, 31, 9] },
  { speaker: "agent", heights: [13, 25, 32, 77, 54, 42, 76, 48, 87, 44, 36, 42, 14, 8] },
  { speaker: "caller", heights: [14, 30, 64, 36, 57, 54, 70, 98, 41, 33, 42, 29, 18] },
];

// Flat, not grouped by turn: narrow screens thin the bars out by position (see .rod).
const BARS = WAVEFORM.flatMap(({ speaker, heights }) => heights.map((height) => ({ speaker, height })));

const STEPS = [
  {
    at: "0:00",
    title: "A call comes in",
    body: "A customer rings your business number and gets an answer right away instead of hold music or voicemail.",
  },
  {
    at: "0:14",
    title: "Your assistant picks up",
    body: "It says hello and quotes the right price then looks at your calendar to find a free slot.",
  },
  {
    at: "0:44",
    title: "The job gets booked",
    body: "The appointment goes straight into your calendar and you can read the whole call in your dashboard.",
  },
];

const PRICE_LIST = [
  { name: "Fade", duration: "45 min", price: "$35" },
  { name: "Haircut", duration: "30 min", price: "$25" },
  { name: "Beard trim", duration: "15 min", price: "$15" },
];

const OPEN_HOURS = [
  {
    day: "Mon",
    background:
      "linear-gradient(90deg, var(--surface-3) 12%, var(--accent) 12% 46%, var(--surface-3) 46% 54%, var(--accent) 54% 88%, var(--surface-3) 88%)",
  },
  {
    day: "Tue",
    background: "linear-gradient(90deg, var(--surface-3) 12%, var(--accent) 12% 88%, var(--surface-3) 88%)",
  },
  {
    day: "Wed",
    background: "linear-gradient(90deg, var(--surface-3) 30%, var(--accent) 30% 88%, var(--surface-3) 88%)",
  },
];

const HERO_TITLE = ["Your calls get answered", "even when you're busy"];

const SECTION_HEADING =
  "text-[clamp(30px,3.1vw,42px)] font-normal leading-[1.12] tracking-[-0.035em] text-balance";
const TIMESTAMP = "font-mono text-[13px] leading-[23px] text-muted";

export default function Home() {
  return (
    <main className="min-h-screen bg-canvas text-ink">
      <section className="mx-auto max-w-[1200px] px-6 pb-24 pt-[88px]">
        <div className="flex flex-wrap items-end justify-between gap-x-16 gap-y-7">
          <div className="min-w-0 flex-[1_1_560px]">
            <h1 className="animate-fade-in-up text-[clamp(40px,4.6vw,64px)] font-normal leading-[1.05] tracking-[-0.045em]">
              {HERO_TITLE[0]}
              <br />
              {HERO_TITLE[1]}
            </h1>
            <Show when="signed-out">
              <div
                className="animate-fade-in-up mt-[30px] flex flex-wrap gap-[10px]"
                style={{ animationDelay: "160ms" }}
              >
                <SignUpButton forceRedirectUrl="/AI_Assistant">
                  <button type="button" className="btn btn-dark min-h-[48px] px-6 text-[16px]">
                    Get started free
                  </button>
                </SignUpButton>
                <SignInButton forceRedirectUrl="/Dashboard">
                  <button type="button" className="btn btn-light min-h-[48px] px-6 text-[16px]">
                    Sign in
                  </button>
                </SignInButton>
              </div>
            </Show>
          </div>
          <p
            className="animate-fade-in-up max-w-[440px] flex-[1_1_320px] text-[17px] leading-[1.55] text-pretty"
            style={{ animationDelay: "80ms" }}
          >
            BookBotics is an AI assistant that answers your business phone and books people straight into your calendar
            even at 2am.
          </p>
        </div>

        <div className="mt-[52px] rounded-[24px] bg-surface-2 p-[6px]">
          <div className="page-field rounded-[19px] px-[clamp(14px,6vw,92px)] pb-[60px] pt-[56px]">
            <div className="book relative">
              <RobotHead
                label="The BookBotics robot reading from an open appointment book"
                className="absolute left-1/2 top-0 ml-[-122px] h-[256px] w-[244px]"
              />
              <div className="relative flex flex-wrap gap-[3px] text-[16px] leading-[1.45]">
                <div className="book-page">
                  <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
                    <path d="M0 0C45 0 82 4 100 12V100C82 92 45 89 0 89Z" fill="#FFFFFF" />
                  </svg>
                  <div className="book-page-body relative flex flex-col gap-5">
                    <div className="book-page-head">
                      <div className="text-[14px] text-muted">Incoming call, 7:40pm</div>
                      <div className="text-[19px] font-medium">+65 9019 2231</div>
                    </div>
                    <div className="grid grid-cols-[40px_minmax(0,1fr)] gap-3">
                      {EXAMPLE_CALL.map((turn) => (
                        <div key={turn.at} className="contents">
                          <span className={TIMESTAMP}>{turn.at}</span>
                          <span className={turn.speaker === "caller" ? "text-muted" : ""}>{turn.line}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="book-page">
                  <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
                    <path d="M100 0C55 0 18 4 0 12V100C18 92 55 89 100 89Z" fill="#FFFFFF" />
                  </svg>
                  <div className="book-page-body relative flex flex-col gap-5">
                    <div className="book-page-head">
                      <div className="text-[14px] text-muted">Your calendar</div>
                      <div className="text-[19px] font-medium">Tomorrow evening</div>
                    </div>
                    <div className="grid grid-cols-[52px_minmax(0,1fr)]">
                      <CalendarSlot at="5:30" status="Busy" />
                      <CalendarSlot at="6:15" status="Free" />
                      <span className={`${TIMESTAMP} border-t border-line py-[18px]`}>7:00</span>
                      <div className="border-t border-line py-[6px]">
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-[10px] bg-accent px-[14px] py-[10px] text-white">
                          <div>
                            <div className="font-medium">Fade, Marcus</div>
                            <div className="text-[14px]">45 minutes, $35</div>
                          </div>
                          <span className="rounded-full bg-white px-[11px] py-[3px] text-[14px] font-medium text-accent-bright">
                            Booked
                          </span>
                        </div>
                      </div>
                      <CalendarSlot at="7:45" status="Closed" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-line">
        <div className="mx-auto max-w-[1200px] px-6 py-24">
          <Reveal className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
            <h2 className={`${SECTION_HEADING} max-w-[560px]`}>How it works</h2>
            <Link href="/How_It_Works" className="btn btn-light">
              See a full call
            </Link>
          </Reveal>
          <Reveal delay={80}>
            <div
              className="lift mt-9 flex h-[168px] items-center justify-between overflow-hidden rounded-[20px] bg-surface px-7"
              aria-hidden="true"
            >
              {BARS.map((bar, i) => (
                <span
                  key={i}
                  className={`rod ${bar.speaker === "agent" ? "rod-ai" : ""}`}
                  style={{ height: bar.height }}
                />
              ))}
            </div>
          </Reveal>
          <div className="mt-11 grid grid-cols-[repeat(auto-fit,minmax(min(280px,100%),1fr))] gap-x-10 gap-y-8">
            {STEPS.map((step, i) => (
              <Reveal key={step.title} delay={i * 120}>
                <div className="mb-2 font-mono text-[14px] leading-[23px] text-muted">{step.at}</div>
                <h3 className="mb-[6px] text-[18px] font-medium tracking-[-0.01em]">{step.title}</h3>
                <p className="text-[16px] text-muted text-pretty">{step.body}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-line">
        <div className="mx-auto grid max-w-[1200px] grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-6 px-6 py-24">
          <Reveal>
            <FeatureCard
              title="Sounds like a person"
              body="It replies quickly and naturally so callers can just chat the way they normally would."
              pictureClassName="page-field text-[15px]"
            >
              <div className="box-content max-w-[92%] self-start rounded-[16px_16px_16px_4px] bg-surface px-4 py-3 shadow-[0_10px_20px_-8px_rgba(7,43,85,.55)]">
                Hi this is Robin from Northside Barbers, how can I help?
              </div>
              <div className="mt-[10px] box-content max-w-[84%] self-end rounded-[16px_16px_4px_16px] bg-ink px-4 py-3 text-white shadow-[0_10px_20px_-8px_rgba(7,43,85,.55)]">
                Hey have you got anything for a fade tomorrow evening?
              </div>
            </FeatureCard>
          </Reveal>

          <Reveal delay={120}>
            <FeatureCard
              title="Knows your price list"
              body="Add your services once and it will quote the right price and duration on every call."
              pictureClassName="bg-surface"
            >
              {PRICE_LIST.map((service) => (
                <div
                  key={service.name}
                  className="grid grid-cols-[minmax(0,1fr)_72px_40px] gap-3 border-t border-line px-[2px] py-[15px] text-right first:border-t-0"
                >
                  <span className="text-left font-medium">{service.name}</span>
                  <span className="text-muted">{service.duration}</span>
                  <span>{service.price}</span>
                </div>
              ))}
            </FeatureCard>
          </Reveal>

          <Reveal delay={240}>
            <FeatureCard
              title="Sticks to your hours"
              body="Pick the hours you're open each day and it will only book people in during those times."
              pictureClassName="bg-surface"
            >
              <div className="grid grid-cols-[40px_minmax(0,1fr)] items-center gap-3 text-[15px]">
                {OPEN_HOURS.map((row) => (
                  <div key={row.day} className="contents">
                    <span>{row.day}</span>
                    <span className="h-[34px] rounded-[8px]" style={{ background: row.background }} />
                  </div>
                ))}
                <span>Thu</span>
                <span className="h-[34px] rounded-[8px] bg-surface-3 px-3 text-[14px] leading-[34px] text-muted">
                  Closed
                </span>
              </div>
            </FeatureCard>
          </Reveal>
        </div>
      </section>

      <section className="border-t border-line">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-x-12 gap-y-7 px-6 pb-24 pt-[88px]">
          <Reveal>
            <h2 className={SECTION_HEADING}>Stop losing jobs to voicemail</h2>
            <p className="mt-[10px] text-[17px] text-muted">You can set up your assistant in a few minutes</p>
          </Reveal>
          <Show when="signed-out">
            <SignUpButton forceRedirectUrl="/AI_Assistant">
              <button type="button" className="btn btn-dark min-h-[48px] px-6 text-[16px]">
                Get started free
              </button>
            </SignUpButton>
          </Show>
          <Show when="signed-in">
            <Link href="/AI_Assistant" className="btn btn-dark min-h-[48px] px-6 text-[16px]">
              Go to your AI Assistant
            </Link>
          </Show>
        </div>
      </section>
    </main>
  );
}

function CalendarSlot({ at, status }: { at: string; status: string }) {
  return (
    <>
      <span className={`${TIMESTAMP} border-t border-line py-[11px]`}>{at}</span>
      <span className="border-t border-line py-[11px] text-muted">{status}</span>
    </>
  );
}

function FeatureCard({
  title,
  body,
  pictureClassName,
  children,
}: {
  title: string;
  body: string;
  pictureClassName: string;
  children: React.ReactNode;
}) {
  return (
    <div className="lift lift-card flex h-full flex-col rounded-[20px] bg-[#F6F4F0] p-[6px]">
      <div className={`flex h-[268px] flex-col justify-center rounded-[15px] p-6 ${pictureClassName}`}>{children}</div>
      <div className="px-[18px] pb-6 pt-[22px]">
        <h3 className="mb-[6px] text-[18px] font-medium tracking-[-0.01em]">{title}</h3>
        <p className="text-[16px] text-muted text-pretty">{body}</p>
      </div>
    </div>
  );
}

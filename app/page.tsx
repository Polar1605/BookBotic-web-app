import Image from "next/image";
import Link from "next/link";
import { Show, SignInButton, SignUpButton } from "@clerk/nextjs";
import Waveform from "./components/Waveform";
import Reveal from "./components/Reveal";

const STEPS = [
  {
    title: "A call comes in",
    body: "A customer calls your business number, any time, day or night — no hold music, no voicemail.",
  },
  {
    title: "Your AI answers it",
    body: "It introduces itself, quotes the right service and price, and checks your real calendar for openings.",
  },
  {
    title: "The job gets booked",
    body: "The appointment lands on your calendar automatically, and you can see the whole call in your dashboard.",
  },
];

const FEATURES = [
  {
    title: "Sounds like a person",
    body: "Natural, low-latency conversation — most callers never realize they're talking to an assistant.",
  },
  {
    title: "Knows your price list",
    body: "Add your services once and your assistant quotes duration and price on every call, correctly.",
  },
  {
    title: "Respects your hours",
    body: "Set open/close windows per day and it will never book — or reschedule — outside them.",
  },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-canvas">
      <section className="relative overflow-hidden bg-canvas-wash">
        <div className="mx-auto grid max-w-6xl items-center gap-16 px-6 pb-20 pt-16 md:grid-cols-2 md:pb-28 md:pt-24">
          <div>
            <h1 className="animate-fade-in-up font-display text-5xl font-semibold leading-[1.08] tracking-tight text-ink md:text-6xl">
              Every call answered.
              <br />
              Every job booked.
            </h1>
            <p className="animate-fade-in-up mt-6 max-w-md text-lg leading-relaxed text-muted" style={{ animationDelay: "80ms" }}>
              BookBotics picks up every call to your business, quotes your services, checks your real calendar, and
              books the appointment — even at 2am.
            </p>

            <div className="animate-fade-in-up mt-9 flex items-center gap-5" style={{ animationDelay: "160ms" }}>
              <Show when="signed-out">
                <SignUpButton forceRedirectUrl="/AI_Assistant">
                  <button className="cursor-pointer rounded-full bg-accent px-6 py-3.5 text-sm font-semibold text-white shadow-[0_8px_30px_-8px_rgba(47,111,237,0.65)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-accent-bright hover:shadow-[0_12px_36px_-8px_rgba(47,111,237,0.8)] active:scale-95 active:translate-y-0">
                    Get started free
                  </button>
                </SignUpButton>
                <SignInButton forceRedirectUrl="/Dashboard">
                  <button className="cursor-pointer text-sm font-medium text-muted transition-colors duration-150 hover:text-ink">
                    Sign in
                  </button>
                </SignInButton>
              </Show>
            </div>
          </div>

          <div className="relative mx-auto h-[380px] w-full max-w-sm md:h-[440px]">
            <Image
              src="/bookbotic_robot.png"
              alt="BookBotics assistant"
              width={1024}
              height={1024}
              priority
              className="animate-fade-in animate-float absolute inset-0 m-auto h-64 w-64 md:h-80 md:w-80"
            />

            <div
              className="animate-fade-in-up animate-float-slow absolute left-0 top-2 flex items-center gap-3 rounded-2xl border border-line bg-surface/90 px-4 py-3 shadow-2xl shadow-black/40 backdrop-blur-md md:top-8"
              style={{ animationDelay: "260ms" }}
            >
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-ok" />
              </span>
              <div>
                <p className="text-[11px] text-muted">Incoming call</p>
                <p className="font-mono text-sm text-ink">+65 9019 2231</p>
              </div>
              <Waveform bars={4} size="sm" className="ml-1" />
            </div>

            <div
              className="animate-fade-in-up animate-float absolute bottom-4 right-0 rounded-2xl border border-line bg-surface/90 px-4 py-3 shadow-2xl shadow-black/40 backdrop-blur-md"
              style={{ animationDelay: "480ms" }}
            >
              <p className="text-[11px] font-medium text-ok">Booked</p>
              <p className="text-sm text-ink">Haircut · Tue 2:30pm</p>
            </div>
          </div>
        </div>
      </section>

      <section>
        <div className="mx-auto max-w-6xl px-6 py-20">
          <Reveal>
            <h2 className="font-display text-3xl font-semibold text-ink">How it works</h2>
          </Reveal>
          <div className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
            {STEPS.map((step, i) => (
              <Reveal key={step.title} delay={i * 120}>
                <span className="font-display text-sm font-semibold text-accent-bright">0{i + 1}</span>
                <h3 className="mt-3 font-display text-xl font-semibold text-ink">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{step.body}</p>
              </Reveal>
            ))}
          </div>
          <Reveal delay={360}>
            <Link
              href="/How_It_Works"
              className="mt-10 inline-flex items-center gap-1.5 text-sm font-medium text-accent-bright transition-colors duration-150 hover:text-ink"
            >
              See the whole call pipeline
              <span aria-hidden>→</span>
            </Link>
          </Reveal>
        </div>
      </section>

      <section>
        <div className="mx-auto max-w-6xl px-6 py-20">
          <div className="grid gap-6 md:grid-cols-3">
            {FEATURES.map((feature, i) => (
              <Reveal key={feature.title} delay={i * 120}>
                <div className="h-full rounded-3xl border border-line bg-surface p-6 transition-all duration-200 hover:-translate-y-1 hover:border-line-strong">
                  <h3 className="text-base font-semibold text-ink">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{feature.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section>
        <div className="mx-auto max-w-6xl px-6 py-24 text-center">
          <Reveal className="flex flex-col items-center">
            <h2 className="font-display text-3xl font-semibold text-ink md:text-4xl">Stop losing jobs to voicemail.</h2>
            <p className="mt-3 text-muted">Set up your assistant in a few minutes.</p>
          </Reveal>
          <div className="mt-8 flex justify-center">
            <Show when="signed-out">
              <SignUpButton forceRedirectUrl="/AI_Assistant">
                <button className="cursor-pointer rounded-full bg-accent px-6 py-3.5 text-sm font-semibold text-white shadow-[0_8px_30px_-8px_rgba(47,111,237,0.65)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-accent-bright hover:shadow-[0_12px_36px_-8px_rgba(47,111,237,0.8)] active:scale-95 active:translate-y-0">
                  Get started free
                </button>
              </SignUpButton>
            </Show>
            <Show when="signed-in">
              <Link
                href="/AI_Assistant"
                className="rounded-full bg-accent px-6 py-3.5 text-sm font-semibold text-white shadow-[0_8px_30px_-8px_rgba(47,111,237,0.65)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-accent-bright hover:shadow-[0_12px_36px_-8px_rgba(47,111,237,0.8)] active:scale-95 active:translate-y-0"
              >
                Go to your AI Assistant
              </Link>
            </Show>
          </div>
        </div>
      </section>
    </div>
  );
}

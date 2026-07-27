"use client";

import { Show, SignInButton, SignUpButton, UserButton } from '@clerk/nextjs'
import Link from "next/link";
import { usePathname } from "next/navigation";
import NavLinks from "./NavLinks";

export default function SiteHeader() {
  const pathname = usePathname();

  if (pathname === "/talk" || pathname.startsWith("/talk/")) {
    return null;
  }

  return (
    <header className="sticky top-0 z-40 bg-surface/90 backdrop-blur-md">
      <div className="mx-auto flex h-18 max-w-6xl items-center justify-between px-6">
        <div className="flex items-center gap-8">
          <Link href="/" className="flex items-center gap-2.5">
            <img src="/bookbotic_robot.png" alt="" className="h-14 w-14" />
            <span className="font-display text-xl font-semibold tracking-tight text-ink">
              Book<span className="text-accent-bright">Botics</span>
            </span>
          </Link>
          <Show when="signed-in">
            <NavLinks />
          </Show>
        </div>
        <div className="flex items-center gap-3">
          <Show when="signed-out">
            {/* Hidden on the narrowest screens — three items plus the wordmark collide.
                The landing page carries its own link through to the same page. */}
            <Link
              href="/How_It_Works"
              className="hidden rounded-full px-4 py-2 text-sm font-medium text-muted transition-colors duration-150 hover:text-ink sm:block"
            >
              How it works
            </Link>
            <SignInButton forceRedirectUrl="/Dashboard">
              <button className="rounded-full px-4 py-2 text-sm font-medium text-muted transition-colors duration-150 hover:text-ink cursor-pointer">
                Sign In
              </button>
            </SignInButton>
            <SignUpButton forceRedirectUrl="/AI_Assistant">
              <button className="rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_0_1px_rgba(91,157,255,0.25)] transition-all duration-150 hover:bg-accent-bright active:scale-95 cursor-pointer">
                Sign Up
              </button>
            </SignUpButton>
          </Show>
          <Show when="signed-in">
            <UserButton appearance={{ elements: { avatarBox: { width: 36, height: 36 } } }} />
          </Show>
        </div>
      </div>
      <div
        className="h-px w-full bg-gradient-to-r from-transparent via-accent to-transparent shadow-[0_2px_16px_-2px_rgba(47,111,237,0.5)]"
        aria-hidden
      />
    </header>
  );
}

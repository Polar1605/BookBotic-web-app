"use client";

import { Show, SignInButton, SignUpButton } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname } from "next/navigation";
import AccountButton from "./AccountButton";
import Brand from "./Brand";

export default function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-x-6 gap-y-[10px] px-6 py-[13px]">
        <div className="flex flex-wrap items-center gap-x-7 gap-y-1">
          <Brand />
          <nav>
            <Link
              href="/How_It_Works"
              aria-current={pathname === "/How_It_Works" ? "page" : undefined}
              className="block px-2 py-[11px] text-[15px] text-ink hover:text-accent aria-[current]:text-accent"
            >
              How it works
            </Link>
          </nav>
        </div>
        <div className="flex items-center gap-2">
          <Show when="signed-out">
            <SignInButton forceRedirectUrl="/Dashboard">
              <button type="button" className="btn btn-light">
                Sign In
              </button>
            </SignInButton>
            <SignUpButton forceRedirectUrl="/AI_Assistant">
              <button type="button" className="btn btn-dark">
                Sign Up
              </button>
            </SignUpButton>
          </Show>
          <Show when="signed-in">
            <Link href="/Dashboard" className="btn btn-light mr-1">
              Dashboard
            </Link>
            <AccountButton size={36} />
          </Show>
        </div>
      </div>
    </header>
  );
}

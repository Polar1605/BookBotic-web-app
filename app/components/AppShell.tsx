"use client";

import { usePathname } from "next/navigation";
import AccountButton from "./AccountButton";
import Brand from "./Brand";
import NavLinks from "./NavLinks";
import SiteHeader from "./SiteHeader";

// Signed-in screens. Both are behind sign-in (see proxy.ts), so the sidebar needs no
// signed-out version of itself.
const SIDEBAR_PAGES = ["/Dashboard", "/AI_Assistant"];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  if (pathname === "/talk" || pathname.startsWith("/talk/")) {
    return children;
  }

  if (!SIDEBAR_PAGES.includes(pathname)) {
    return (
      <>
        <SiteHeader />
        {children}
      </>
    );
  }

  // The flex bases do the responsive work: once 236px and 640px no longer fit side by side,
  // the sidebar wraps to a full-width block above the content.
  return (
    <div className="flex min-h-screen flex-wrap items-stretch bg-canvas text-ink max-[900px]:content-start">
      <aside className="flex flex-[1_1_236px] flex-col justify-between gap-5 border-r border-line bg-surface-2 px-[14px] py-5">
        <div>
          <div className="px-[10px] pb-[22px]">
            <Brand />
          </div>
          <NavLinks />
        </div>
        <div className="flex min-h-[48px] items-center px-[10px]">
          <AccountButton size={30} />
        </div>
      </aside>
      <main className="min-w-0 flex-[999_1_640px] px-[clamp(18px,3.4vw,48px)] pb-14 pt-10">{children}</main>
    </div>
  );
}

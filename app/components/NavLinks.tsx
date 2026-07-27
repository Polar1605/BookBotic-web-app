"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/Dashboard", label: "Dashboard", className: "" },
  { href: "/AI_Assistant", label: "AI Assistant", className: "" },
  // Third item only once there is room for it — below `sm` it pushes the wordmark
  // and the account menu into each other.
  { href: "/How_It_Works", label: "How it works", className: "hidden sm:block" },
];

export default function NavLinks() {
  const pathname = usePathname();

  return (
    <nav className="flex items-center gap-1">
      {LINKS.map((link) => {
        const active = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`rounded-full px-4 py-2 text-sm font-medium transition-colors duration-150 ${
              active ? "bg-accent/15 text-accent-bright" : "text-muted hover:bg-surface-2 hover:text-ink"
            } ${link.className}`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AssistantIcon, ChartIcon, InfoIcon } from "./icons";

const LINKS = [
  { href: "/Dashboard", label: "Dashboard", icon: <ChartIcon /> },
  { href: "/AI_Assistant", label: "AI Assistant", icon: <AssistantIcon /> },
  { href: "/How_It_Works", label: "How it works", icon: <InfoIcon /> },
];

export default function NavLinks() {
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-1">
      {LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          aria-current={pathname === link.href ? "page" : undefined}
          className="nav-item"
        >
          {link.icon}
          {link.label}
        </Link>
      ))}
    </nav>
  );
}

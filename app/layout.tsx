import type { Metadata } from "next";
import { Geist, Geist_Mono, Space_Grotesk } from "next/font/google";
import { ClerkProvider, Show, SignInButton, SignUpButton, UserButton } from '@clerk/nextjs'
import './globals.css'
import Link from "next/link";
import NavLinks from "./components/NavLinks";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} ${spaceGrotesk.variable} antialiased`}>
        <ClerkProvider>
          <header className="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur-md">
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
                  <SignInButton forceRedirectUrl="/Dashboard">
                    <button className="rounded-full px-4 py-2 text-sm font-medium text-muted transition-colors duration-150 hover:text-ink cursor-pointer">
                      Sign In
                    </button>
                  </SignInButton>
                  <SignUpButton forceRedirectUrl="/Dashboard">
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
          </header>
          {children}
        </ClerkProvider>
      </body>
    </html>
  )
}

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  title: "BookBotics — AI that answers your phone and books the job",
  description: "BookBotics answers every call, quotes your services, and books the appointment — so nothing goes to voicemail.",
};



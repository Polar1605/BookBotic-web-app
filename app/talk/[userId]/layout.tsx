import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Talk to your AI assistant — BookBotics",
  description: "Start a voice call with the assistant.",
};

export default function TalkLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}

"use client";

import Script from "next/script";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

type TalkInfo = {
  business_name: string | null;
  ai_name: string | null;
  elevenlabs_agent_id: string;
};

type LoadState =
  | { status: "loading" }
  | { status: "unavailable" }
  | { status: "ready"; info: TalkInfo };

export default function TalkPage() {
  const params = useParams<{ userId: string }>();
  const userId = params.userId;

  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [widgetFailed, setWidgetFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function loadInfo() {
      try {
        const res = await fetch(`/api/public/talk/${userId}`, { cache: "no-store" });
        if (!res.ok) {
          if (!cancelled) setLoad({ status: "unavailable" });
          return;
        }
        const info: TalkInfo = await res.json();
        if (!cancelled) setLoad({ status: "ready", info });
      } catch {
        if (!cancelled) setLoad({ status: "unavailable" });
      }
    }
    loadInfo();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (load.status === "loading") {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-canvas px-4">
        <div className="w-full max-w-md animate-fade-in-up rounded-3xl border border-line bg-surface p-8">
          <div className="mx-auto mb-4 h-6 w-40 animate-pulse rounded-full bg-surface-3" />
          <div className="mx-auto h-4 w-28 animate-pulse rounded-full bg-surface-3" />
        </div>
      </main>
    );
  }

  if (load.status === "unavailable") {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-canvas px-4">
        <div className="w-full max-w-md animate-fade-in-up rounded-3xl border border-line bg-surface p-8 text-center">
          <p className="text-lg font-medium text-ink">This assistant isn&apos;t available</p>
          <p className="mt-2 text-sm text-muted">
            The link may be incorrect or the assistant hasn&apos;t been set up yet.
          </p>
        </div>
      </main>
    );
  }

  const { info } = load;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas px-4">
      <Script
        src="https://unpkg.com/@elevenlabs/convai-widget-embed@0.14.12"
        strategy="afterInteractive"
        onError={() => setWidgetFailed(true)}
      />
      <div className="w-full max-w-md animate-fade-in-up rounded-3xl border border-line bg-surface p-8 text-center">
        <h1 className="text-2xl font-semibold text-ink">
          Talk to {info.ai_name ?? "our assistant"}
        </h1>
        {info.business_name && (
          <p className="mt-1 text-sm text-muted">{info.business_name}</p>
        )}
        <p className="mt-6 text-sm text-muted">
          {widgetFailed
            ? "Couldn't load the call widget. Please refresh the page."
            : "Use the call widget below to start talking."}
        </p>
      </div>
      {!widgetFailed && (
        <elevenlabs-convai
          agent-id={info.elevenlabs_agent_id}
          variant="full"
          placement="bottom"
          always-expanded="true"
          dismissible="false"
        />
      )}
    </main>
  );
}

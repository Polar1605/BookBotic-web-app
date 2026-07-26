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
      <main className="min-h-dvh bg-white px-5 pt-10">
        <div className="mx-auto max-w-sm text-center">
          <div className="mx-auto mb-3 h-6 w-40 animate-pulse rounded-full bg-gray-200" />
          <div className="mx-auto h-4 w-28 animate-pulse rounded-full bg-gray-200" />
        </div>
      </main>
    );
  }

  if (load.status === "unavailable") {
    return (
      <main className="min-h-dvh bg-white px-5 pt-10">
        <div className="mx-auto max-w-sm text-center">
          <h1 className="text-lg font-medium text-gray-900">This assistant isn&apos;t available</h1>
          <p className="mt-2 text-sm text-gray-500">
            The link may be incorrect or the assistant hasn&apos;t been set up yet.
          </p>
        </div>
      </main>
    );
  }

  const { info } = load;
  const heading = info.business_name ?? info.ai_name ?? "our AI assistant";
  const showSubtitle = Boolean(info.business_name && info.ai_name);

  return (
    <main className="min-h-dvh bg-white px-5 pt-10">
      <Script
        src="https://unpkg.com/@elevenlabs/convai-widget-embed@0.14.12"
        strategy="afterInteractive"
        onError={() => setWidgetFailed(true)}
      />
      <div className="mx-auto max-w-sm text-center">
        <div className="mb-5 flex items-center justify-center gap-2">
          <img src="/bookbotic_robot.png" alt="" className="h-7 w-7" />
          <span className="text-lg font-semibold text-gray-600">BookBotics</span>
        </div>
        <h1 className="font-display text-2xl font-semibold text-gray-900">{heading}</h1>
        {widgetFailed ? (
          <p className="mt-2 text-sm text-gray-500">
            Couldn&apos;t load the call widget. Please refresh the page.
          </p>
        ) : (
          showSubtitle && (
            <p className="mt-2 text-sm text-gray-500">Talk to {info.ai_name}</p>
          )
        )}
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

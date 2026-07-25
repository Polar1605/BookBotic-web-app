"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { ConversationProvider, useConversation } from "@elevenlabs/react";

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
  // useConversation() (and the granular hooks it composes) must be rendered
  // inside a ConversationProvider in the installed @elevenlabs/react version
  // — it throws "must be used within a ConversationProvider" otherwise.
  return (
    <ConversationProvider>
      <TalkPageContent />
    </ConversationProvider>
  );
}

function TalkPageContent() {
  const params = useParams<{ userId: string }>();
  const userId = params.userId;

  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [callError, setCallError] = useState<string | null>(null);
  const startingRef = useRef(false);

  const conversation = useConversation();
  const { status: convStatus, isSpeaking, message } = conversation;
  const isConnected = convStatus === "connected";
  const isConnecting = convStatus === "connecting";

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

  // startSession()/endSession() in the installed SDK are synchronous (return
  // void) and never throw for connection failures — those surface later as
  // status:"error" with a message, via the callbacks wired into
  // ConversationProvider. Derive the displayed error from that plus any
  // locally-caught error (mic permission, unsupported browser) rather than
  // syncing it into state from an effect.
  const displayError =
    callError ??
    (convStatus === "error" ? message ?? "Couldn't start the call. Please try again." : null);

  const startCall = useCallback(async () => {
    if (load.status !== "ready" || startingRef.current) return;
    startingRef.current = true;
    setCallError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Microphone access isn't supported in this browser.");
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      if (convStatus === "error") {
        conversation.endSession();
      }
      conversation.startSession({ agentId: load.info.elevenlabs_agent_id });
    } catch (err) {
      setCallError(
        err instanceof Error && err.name === "NotAllowedError"
          ? "Microphone permission is required to start the call."
          : err instanceof Error
            ? err.message
            : "Couldn't start the call. Please try again."
      );
    } finally {
      startingRef.current = false;
    }
  }, [conversation, load, convStatus]);

  const endCall = useCallback(() => {
    conversation.endSession();
  }, [conversation]);

  if (load.status === "loading") {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-canvas px-4">
        <div className="w-full max-w-md animate-fade-in-up rounded-3xl border border-line bg-surface p-8">
          <div className="mx-auto mb-4 h-6 w-40 animate-pulse rounded-full bg-surface-3" />
          <div className="mx-auto mb-8 h-4 w-28 animate-pulse rounded-full bg-surface-3" />
          <div className="mx-auto h-28 w-28 animate-pulse rounded-full bg-surface-3" />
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
  const orbState = isConnected ? (isSpeaking ? "speaking" : "listening") : "idle";

  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas px-4">
      <div className="w-full max-w-md animate-fade-in-up rounded-3xl border border-line bg-surface p-8 text-center">
        <h1 className="text-2xl font-semibold text-ink">
          Talk to {info.ai_name ?? "our assistant"}
        </h1>
        {info.business_name && (
          <p className="mt-1 text-sm text-muted">{info.business_name}</p>
        )}

        <div className="my-10 flex justify-center">
          <div
            className={[
              "relative flex h-32 w-32 items-center justify-center rounded-full border transition-colors",
              isConnected ? "border-accent" : "border-line-strong",
              orbState === "speaking" ? "animate-pulse" : "",
            ].join(" ")}
          >
            {isConnected && (
              <span
                className={[
                  "absolute inset-0 rounded-full",
                  orbState === "speaking"
                    ? "animate-ping bg-accent/20"
                    : "bg-accent/5",
                ].join(" ")}
                aria-hidden
              />
            )}
            <span className="relative text-sm font-medium text-ink">
              {isConnecting
                ? "Connecting…"
                : isConnected
                  ? isSpeaking
                    ? "Speaking"
                    : "Listening"
                  : "Ready"}
            </span>
          </div>
        </div>

        {!isConnected ? (
          <button
            type="button"
            onClick={startCall}
            disabled={isConnecting}
            className="inline-flex items-center justify-center rounded-full border border-accent bg-surface-2 px-8 py-3 text-sm font-medium text-ink transition hover:bg-surface-3 disabled:opacity-60"
          >
            {isConnecting ? "Connecting…" : "Start Call"}
          </button>
        ) : (
          <button
            type="button"
            onClick={endCall}
            className="inline-flex items-center justify-center rounded-full border border-line-strong bg-surface-2 px-8 py-3 text-sm font-medium text-ink transition hover:bg-surface-3"
          >
            End Call
          </button>
        )}

        {displayError && <p className="mt-4 text-sm text-muted">{displayError}</p>}
      </div>
    </main>
  );
}

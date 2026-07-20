"use client";

import { useEffect, useState } from "react";
import Waveform from "../components/Waveform";

type CallSummary = {
  conversation_id: string;
  caller_number: string | null;
  call_duration_secs: number | null;
  booked: boolean;
  call_successful: string | null;
  started_at: string | null;
  created_at: string;
};

type CallStats = {
  total_calls: number;
  booked_calls: number;
  conversion_rate: number;
  avg_duration_secs: number;
};

type TranscriptTurn = {
  role?: string;
  message?: string;
  time_in_call_secs?: number;
};

type CallDetail = CallSummary & {
  transcript: TranscriptTurn[] | null;
};

const LIMIT = 20;

function formatDuration(secs: number | null) {
  if (!secs && secs !== 0) return "—";
  const m = Math.floor(secs / 60);
  const s = Math.round(secs % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function formatDateTime(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function useCountUp(target: number, enabled: boolean, duration = 700) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let raf: number;
    const start = performance.now();

    function tick(now: number) {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(target * eased);
      if (progress < 1) raf = requestAnimationFrame(tick);
    }

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, enabled, duration]);

  return value;
}

export default function DashboardPage() {
  const [calls, setCalls] = useState<CallSummary[]>([]);
  const [stats, setStats] = useState<CallStats | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selected, setSelected] = useState<CallDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    async function loadCalls() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/dashboard/calls?page=${page}&limit=${LIMIT}`, { cache: "no-store" });
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData?.error ?? "Failed to load call activity.");
        }
        const data = await response.json();
        setCalls(data.calls ?? []);
        setStats(data.stats ?? null);
        setTotal(data.total ?? 0);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load call activity.");
      } finally {
        setLoading(false);
      }
    }
    loadCalls();
  }, [page]);

  async function openCall(conversationId: string) {
    setDetailLoading(true);
    try {
      const response = await fetch(`/api/dashboard/calls/${conversationId}`, { cache: "no-store" });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData?.error ?? "Failed to load call transcript.");
      }
      const data: CallDetail = await response.json();
      setSelected(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load call transcript.");
    } finally {
      setDetailLoading(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / LIMIT));

  return (
    <main className="min-h-screen bg-canvas p-6 text-ink">
      <div className="mx-auto max-w-5xl">
        <h1 className="animate-fade-in-up mb-1 font-display text-3xl font-semibold">Call Activity</h1>
        <p className="animate-fade-in-up mb-8 text-muted" style={{ animationDelay: "60ms" }}>
          See how many calls your AI assistant is handling and converting into bookings.
        </p>

        <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4">
          <StatCard label="Total Calls" value={stats?.total_calls ?? null} delay={0} />
          <StatCard label="Booked" value={stats?.booked_calls ?? null} delay={80} />
          <StatCard
            label="Conversion Rate"
            value={stats?.conversion_rate ?? null}
            format={(n) => `${n.toFixed(1)}%`}
            delay={160}
          />
          <StatCard
            label="Avg Duration"
            value={stats?.avg_duration_secs ?? null}
            format={(n) => formatDuration(n)}
            delay={240}
            showWaveform
          />
        </div>

        <div className="animate-fade-in-up rounded-3xl border border-line bg-surface p-6 shadow-2xl shadow-black/40" style={{ animationDelay: "120ms" }}>
          <div className="mb-4 flex items-center justify-between">
            <span className="text-sm font-medium text-ink">Call Log</span>
            <span className="text-xs text-faint">Click a call to view its transcript</span>
          </div>

          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 rounded-2xl border border-line px-4 py-3.5">
                  <div className="h-3 w-20 animate-shimmer rounded-md" />
                  <div className="h-3 w-24 animate-shimmer rounded-md" />
                  <div className="h-3 w-12 animate-shimmer rounded-md" />
                  <div className="ml-auto h-5 w-16 animate-shimmer rounded-full" />
                </div>
              ))}
            </div>
          ) : calls.length === 0 ? (
            <div className="animate-fade-in rounded-2xl border border-line bg-surface-2 px-6 py-8 text-center text-faint">
              No calls yet. Once your AI assistant starts taking calls, they will show up here.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-xs text-faint">
                    <th className="pb-3 pr-4 font-medium">Date</th>
                    <th className="pb-3 pr-4 font-medium">Caller</th>
                    <th className="pb-3 pr-4 font-medium">Duration</th>
                    <th className="pb-3 font-medium">Outcome</th>
                  </tr>
                </thead>
                <tbody>
                  {calls.map((call, i) => (
                    <tr
                      key={call.conversation_id}
                      onClick={() => openCall(call.conversation_id)}
                      className="animate-fade-in-up cursor-pointer border-t border-line transition-colors duration-150 hover:bg-surface-2/60"
                      style={{ animationDelay: `${Math.min(i * 35, 350)}ms` }}
                    >
                      <td className="py-3 pr-4 font-mono text-xs text-muted">{formatDateTime(call.started_at ?? call.created_at)}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-muted">{call.caller_number ?? "Unknown"}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-muted">{formatDuration(call.call_duration_secs)}</td>
                      <td className="py-3">
                        {call.booked ? (
                          <span className="inline-flex items-center rounded-full bg-ok/10 px-2.5 py-1 text-xs font-medium text-ok">
                            Booked
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-surface-2 px-2.5 py-1 text-xs font-medium text-faint">
                            Not booked
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 ? (
            <div className="mt-6 flex items-center justify-between text-sm text-muted">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-full border border-line bg-surface-2 px-4 py-2 text-xs font-medium text-ink transition-colors duration-150 hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>
              <span>
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-full border border-line bg-surface-2 px-4 py-2 text-xs font-medium text-ink transition-colors duration-150 hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          ) : null}
        </div>

        {error ? (
          <div className="animate-fade-in-up mt-6 rounded-2xl border border-line bg-surface px-5 py-4 text-sm text-ink">{error}</div>
        ) : null}
      </div>

      {selected || detailLoading ? (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setSelected(null)}
        >
          <div
            className="animate-scale-in max-h-[80vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-line bg-surface p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-ink">Call Transcript</h2>
                {selected ? (
                  <p className="mt-1 font-mono text-xs text-faint">
                    {formatDateTime(selected.started_at ?? selected.created_at)} · {selected.caller_number ?? "Unknown caller"} ·{" "}
                    {formatDuration(selected.call_duration_secs)}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface-2 text-muted transition-colors duration-150 hover:border-line-strong hover:text-ink"
              >
                ×
              </button>
            </div>

            {detailLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-14 animate-shimmer rounded-2xl" />
                ))}
              </div>
            ) : !selected?.transcript || selected.transcript.length === 0 ? (
              <div className="py-8 text-center text-faint">No transcript available for this call.</div>
            ) : (
              <div className="space-y-3">
                {selected.transcript.map((turn, i) => (
                  <div
                    key={i}
                    className={`animate-fade-in-up rounded-2xl px-4 py-3 text-sm ${
                      turn.role === "agent" ? "bg-accent/10 text-ink" : "bg-surface-2 text-ink"
                    }`}
                    style={{ animationDelay: `${Math.min(i * 40, 400)}ms` }}
                  >
                    <span className="mb-1 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-faint">
                      {turn.role === "agent" ? (
                        <>
                          <Waveform bars={3} size="sm" className="scale-75" />
                          AI Assistant
                        </>
                      ) : (
                        "Caller"
                      )}
                    </span>
                    {turn.message ?? ""}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </main>
  );
}

function StatCard({
  label,
  value,
  format,
  delay,
  showWaveform = false,
}: {
  label: string;
  value: number | null;
  format?: (n: number) => string;
  delay: number;
  showWaveform?: boolean;
}) {
  const animated = useCountUp(value ?? 0, value !== null);

  return (
    <div
      className="animate-fade-in-up relative overflow-hidden rounded-3xl border border-line bg-surface p-5 shadow-2xl shadow-black/40 transition-colors duration-150 hover:border-line-strong"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-start justify-between">
        <p className="text-xs text-faint">{label}</p>
        {showWaveform && value !== null ? <Waveform bars={4} size="sm" className="opacity-70" /> : null}
      </div>
      {value === null ? (
        <div className="mt-3 h-8 w-16 animate-shimmer rounded-lg" />
      ) : (
        <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink">
          {format ? format(animated) : String(Math.round(animated))}
        </p>
      )}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";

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
  const s = secs % 60;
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
    <main className="min-h-screen bg-[#000000] p-6 text-white">
      <div className="mx-auto max-w-5xl">
        <h1 className="mb-1 text-3xl font-semibold">Call Activity</h1>
        <p className="mb-8 text-zinc-400">See how many calls your AI assistant is handling and converting into bookings.</p>

        <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4">
          <StatCard label="Total Calls" value={stats ? String(stats.total_calls) : "—"} />
          <StatCard label="Booked" value={stats ? String(stats.booked_calls) : "—"} />
          <StatCard label="Conversion Rate" value={stats ? `${stats.conversion_rate}%` : "—"} />
          <StatCard label="Avg Duration" value={stats ? formatDuration(stats.avg_duration_secs) : "—"} />
        </div>

        <div className="rounded-3xl border border-zinc-700 bg-zinc-900 p-6 shadow-2xl shadow-black/60">
          <div className="mb-4 flex items-center justify-between">
            <span className="text-sm font-medium text-zinc-200">Call Log</span>
            <span className="text-xs text-zinc-500">Click a call to view its transcript</span>
          </div>

          {loading ? (
            <div className="rounded-2xl border border-zinc-700 bg-zinc-800 px-6 py-8 text-center text-zinc-400">
              Loading call activity...
            </div>
          ) : calls.length === 0 ? (
            <div className="rounded-2xl border border-zinc-700 bg-zinc-800 px-6 py-8 text-center text-zinc-500">
              No calls yet. Once your AI assistant starts taking calls, they will show up here.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-xs text-zinc-500">
                    <th className="pb-3 pr-4 font-medium">Date</th>
                    <th className="pb-3 pr-4 font-medium">Caller</th>
                    <th className="pb-3 pr-4 font-medium">Duration</th>
                    <th className="pb-3 font-medium">Outcome</th>
                  </tr>
                </thead>
                <tbody>
                  {calls.map((call) => (
                    <tr
                      key={call.conversation_id}
                      onClick={() => openCall(call.conversation_id)}
                      className="cursor-pointer border-t border-zinc-800 transition hover:bg-zinc-800/60"
                    >
                      <td className="py-3 pr-4 text-zinc-300">{formatDateTime(call.started_at ?? call.created_at)}</td>
                      <td className="py-3 pr-4 text-zinc-300">{call.caller_number ?? "Unknown"}</td>
                      <td className="py-3 pr-4 text-zinc-300">{formatDuration(call.call_duration_secs)}</td>
                      <td className="py-3">
                        {call.booked ? (
                          <span className="inline-flex items-center rounded-full bg-green-500/10 px-2.5 py-1 text-xs font-medium text-green-400">
                            Booked
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-zinc-700/60 px-2.5 py-1 text-xs font-medium text-zinc-400">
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
            <div className="mt-6 flex items-center justify-between text-sm text-zinc-400">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-full border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs font-medium text-white transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-40"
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
                className="rounded-full border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs font-medium text-white transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          ) : null}
        </div>

        {error ? (
          <div className="mt-6 rounded-2xl border border-zinc-700 bg-zinc-800 px-5 py-4 text-sm text-zinc-200">{error}</div>
        ) : null}
      </div>

      {selected || detailLoading ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="max-h-[80vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-zinc-700 bg-zinc-900 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h2 className="text-lg font-semibold">Call Transcript</h2>
                {selected ? (
                  <p className="mt-1 text-xs text-zinc-500">
                    {formatDateTime(selected.started_at ?? selected.created_at)} · {selected.caller_number ?? "Unknown caller"} ·{" "}
                    {formatDuration(selected.call_duration_secs)}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-700 bg-zinc-800 text-zinc-400 transition hover:bg-zinc-700 hover:text-white"
              >
                ×
              </button>
            </div>

            {detailLoading ? (
              <div className="py-8 text-center text-zinc-400">Loading transcript...</div>
            ) : !selected?.transcript || selected.transcript.length === 0 ? (
              <div className="py-8 text-center text-zinc-500">No transcript available for this call.</div>
            ) : (
              <div className="space-y-3">
                {selected.transcript.map((turn, i) => (
                  <div
                    key={i}
                    className={`rounded-2xl px-4 py-3 text-sm ${
                      turn.role === "agent" ? "bg-blue-600/10 text-blue-100" : "bg-zinc-800 text-zinc-200"
                    }`}
                  >
                    <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-zinc-500">
                      {turn.role === "agent" ? "AI Assistant" : "Caller"}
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

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-3xl border border-zinc-700 bg-zinc-900 p-5 shadow-2xl shadow-black/60">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
    </div>
  );
}

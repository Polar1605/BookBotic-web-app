"use client";

import { useEffect, useRef, useState } from "react";
import Waveform from "../components/Waveform";

type CallOutcome = "booked" | "booking_cancelled" | "cancelled" | "rescheduled";

type CallSummary = {
  conversation_id: string;
  caller_number: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  call_duration_secs: number | null;
  booked: boolean;
  // Null on rows written before outcomes were recorded — those fall back to `booked`.
  outcome: CallOutcome | null;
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
const MIN_YEAR = 2026;
const MONTH_LABELS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function formatDuration(secs: number | null) {
  if (!secs && secs !== 0) return "—";
  const m = Math.floor(secs / 60);
  const s = Math.round(secs % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function formatCallerName(call: Pick<CallSummary, "customer_name">) {
  // The agent now asks for a name and number up front and records them via
  // save_caller_details, so most calls carry one whether or not they booked. An em dash
  // means the caller genuinely declined — which is allowed — not that we failed to ask.
  return call.customer_name?.trim() || "—";
}

function formatCallerPhone(call: Pick<CallSummary, "customer_phone" | "caller_number">) {
  return call.customer_phone ?? call.caller_number ?? "—";
}

// What the call did, not merely whether it booked. A reschedule or a cancellation used to
// land in the "Not booked" bucket, which read as a wasted call when it was nothing of the
// sort. Rows with no outcome predate the column and fall back to the `booked` boolean.
const OUTCOME_BADGES: Record<CallOutcome, { label: string; className: string }> = {
  booked: { label: "Booked", className: "bg-ok/10 text-ok" },
  rescheduled: { label: "Rescheduled", className: "bg-accent-bright/10 text-accent-bright" },
  cancelled: { label: "Cancelled", className: "bg-danger/10 text-danger" },
  booking_cancelled: { label: "Booking cancelled", className: "bg-danger/10 text-danger" },
};

function OutcomeBadge({ call }: { call: Pick<CallSummary, "outcome" | "booked"> }) {
  const badge = call.outcome
    ? OUTCOME_BADGES[call.outcome]
    : call.booked
      ? OUTCOME_BADGES.booked
      : null;

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${
        badge?.className ?? "bg-surface-2 text-faint"
      }`}
    >
      {badge?.label ?? "Not booked"}
    </span>
  );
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

function SelectPill({
  value,
  options,
  onChange,
  divider = false,
}: {
  value: number;
  options: { value: number; label: string }[];
  onChange: (value: number) => void;
  divider?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  const current = options.find((o) => o.value === value);

  return (
    <div ref={ref} className={`relative ${divider ? "border-r border-accent/20" : ""}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-accent/10"
      >
        {current?.label}
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 20 20"
          fill="currentColor"
          className={`h-3.5 w-3.5 text-accent-bright transition-transform ${open ? "rotate-180" : ""}`}
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clipRule="evenodd"
          />
        </svg>
      </button>
      {open && (
        <div className="absolute left-0 top-full z-10 min-w-full rounded-b-2xl border border-t-0 border-accent/25 bg-surface-2 p-1 shadow-2xl shadow-black/50">
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => {
                onChange(o.value);
                setOpen(false);
              }}
              className={`block w-full whitespace-nowrap rounded-xl px-3 py-2 text-left text-sm transition-colors ${
                o.value === value ? "bg-accent/20 text-accent-bright" : "text-ink hover:bg-surface-3"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function DashboardPage() {
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth() + 1;

  const [calls, setCalls] = useState<CallSummary[]>([]);
  const [stats, setStats] = useState<CallStats | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);

  const [selected, setSelected] = useState<CallDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const yearOptions = [];
  for (let y = currentYear; y >= MIN_YEAR; y--) yearOptions.push(y);

  const maxMonthForSelectedYear = selectedYear === currentYear ? currentMonth : 12;
  const monthOptions = MONTH_LABELS.slice(0, maxMonthForSelectedYear).map((label, i) => ({ value: i + 1, label }));

  function handleYearChange(year: number) {
    setSelectedYear(year);
    const maxMonth = year === currentYear ? currentMonth : 12;
    setSelectedMonth((m) => Math.min(m, maxMonth));
    setPage(1);
  }

  function handleMonthChange(month: number) {
    setSelectedMonth(month);
    setPage(1);
  }

  useEffect(() => {
    async function loadCalls() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(
          `/api/dashboard/calls?page=${page}&limit=${LIMIT}&month=${selectedMonth}&year=${selectedYear}`,
          { cache: "no-store" }
        );
        if (response.status === 401) {
          // Session expired. Reloading lets the proxy route us through sign-in
          // instead of leaving a stale-looking dashboard on screen.
          window.location.reload();
          return;
        }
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
  }, [page, selectedMonth, selectedYear]);

  async function openCall(conversationId: string) {
    setDetailLoading(true);
    try {
      const response = await fetch(`/api/dashboard/calls/${conversationId}`, { cache: "no-store" });
      if (response.status === 401) {
        window.location.reload();
        return;
      }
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
    <main className="min-h-screen bg-canvas-wash p-6 text-ink">
      <div className="mx-auto max-w-5xl">
        <h1 className="animate-fade-in-up mb-1 font-display text-3xl font-semibold">Call Activity</h1>
        <p className="animate-fade-in-up mb-6 text-muted" style={{ animationDelay: "60ms" }}>
          See how many calls your AI assistant is handling and converting into bookings.
        </p>

        <div
          className="animate-fade-in-up relative z-20 mb-8 flex w-fit items-center overflow-visible rounded-full border border-accent/25 bg-surface-2"
          style={{ animationDelay: "80ms" }}
        >
          <SelectPill value={selectedMonth} options={monthOptions} onChange={handleMonthChange} divider />
          <SelectPill
            value={selectedYear}
            options={yearOptions.map((y) => ({ value: y, label: String(y) }))}
            onChange={handleYearChange}
          />
        </div>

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
                  <div className="h-3 w-16 animate-shimmer rounded-md" />
                  <div className="h-3 w-20 animate-shimmer rounded-md" />
                  <div className="h-3 w-12 animate-shimmer rounded-md" />
                  <div className="ml-auto h-5 w-16 animate-shimmer rounded-full" />
                </div>
              ))}
            </div>
          ) : calls.length === 0 ? (
            <div className="animate-fade-in rounded-2xl border border-line bg-surface-2 px-6 py-8 text-center text-faint">
              No calls in {MONTH_LABELS[selectedMonth - 1]} {selectedYear}.
              {selectedYear === currentYear && selectedMonth === currentMonth
                ? " Once your AI assistant starts taking calls, they will show up here."
                : " Try a different month."}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-xs text-faint">
                    <th className="pb-3 pr-4 font-medium">Date</th>
                    <th className="pb-3 pr-4 font-medium">Caller</th>
                    <th className="pb-3 pr-4 font-medium">Phone</th>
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
                      <td className="py-3 pr-4 font-mono text-xs text-muted">{formatCallerName(call)}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-muted">{formatCallerPhone(call)}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-muted">{formatDuration(call.call_duration_secs)}</td>
                      <td className="py-3">
                        <OutcomeBadge call={call} />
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
                    {formatDateTime(selected.started_at ?? selected.created_at)} · {formatCallerName(selected)} ·{" "}
                    {formatCallerPhone(selected)} · {formatDuration(selected.call_duration_secs)}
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
        <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-accent-bright">
          {format ? format(animated) : String(Math.round(animated))}
        </p>
      )}
    </div>
  );
}

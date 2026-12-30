"use client";

import { useEffect, useRef, useState } from "react";
import RobotHead from "../components/RobotHead";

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
  booked: { label: "Booked", className: "bg-accent-tint text-accent-bright" },
  rescheduled: { label: "Rescheduled", className: "bg-surface-2 text-ink" },
  cancelled: { label: "Cancelled", className: "bg-danger-tint text-danger" },
  booking_cancelled: { label: "Booking cancelled", className: "bg-danger-tint text-danger" },
};

function isBooked(call: Pick<CallSummary, "outcome" | "booked">) {
  return call.outcome ? call.outcome === "booked" : call.booked;
}

function OutcomeBadge({ call }: { call: Pick<CallSummary, "outcome" | "booked"> }) {
  const badge = call.outcome ? OUTCOME_BADGES[call.outcome] : isBooked(call) ? OUTCOME_BADGES.booked : null;

  return (
    <span
      className={`whitespace-nowrap rounded-full px-3 py-1 text-[14px] font-medium ${
        badge?.className ?? "bg-surface-2 text-muted"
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
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: number;
  options: { value: number; label: string }[];
  onChange: (value: number) => void;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="min-h-[44px] rounded-full border border-line-strong bg-surface px-[14px] text-[15px] text-ink"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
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

  // The row that was clicked; `selected` is its transcript once that has loaded.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<CallDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const latestRequest = useRef<string | null>(null);
  const logRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  const yearOptions = [];
  for (let y = currentYear; y >= MIN_YEAR; y--) yearOptions.push(y);

  const maxMonthForSelectedYear = selectedYear === currentYear ? currentMonth : 12;
  const monthOptions = MONTH_LABELS.slice(0, maxMonthForSelectedYear).map((label, i) => ({ value: i + 1, label }));

  function closeCall() {
    latestRequest.current = null;
    setSelectedId(null);
    setSelected(null);
    setDetailLoading(false);
    setDetailError("");
  }

  function handlePageChange(nextPage: number) {
    setPage(nextPage);
    closeCall();
  }

  function handleYearChange(year: number) {
    setSelectedYear(year);
    const maxMonth = year === currentYear ? currentMonth : 12;
    setSelectedMonth((m) => Math.min(m, maxMonth));
    handlePageChange(1);
  }

  function handleMonthChange(month: number) {
    setSelectedMonth(month);
    handlePageChange(1);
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
          throw new Error(errorData?.error ?? "We couldn't load your calls so try refreshing the page");
        }
        const data = await response.json();
        setCalls(data.calls ?? []);
        setStats(data.stats ?? null);
        setTotal(data.total ?? 0);
      } catch (err) {
        setError(err instanceof Error ? err.message : "We couldn't load your calls so try refreshing the page");
      } finally {
        setLoading(false);
      }
    }
    loadCalls();
  }, [page, selectedMonth, selectedYear]);

  // On narrow screens the panel sits under the log, and on wide ones it can be scrolled off the
  // top of a long log. Either way the transcript would open somewhere the user cannot see. This
  // runs again when loading ends, because until the transcript has rendered the page may be too
  // short to scroll the panel all the way up.
  useEffect(() => {
    const log = logRef.current;
    const panel = panelRef.current;
    if (!selectedId || !log || !panel) return;
    const panelTop = panel.getBoundingClientRect().top;
    if (panelTop >= 0 && panelTop < log.getBoundingClientRect().bottom) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    panel.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }, [selectedId, detailLoading]);

  async function openCall(conversationId: string) {
    // The log stays clickable while a transcript loads, so a slow response for an earlier
    // call must not replace the one opened after it.
    latestRequest.current = conversationId;
    const isLatest = () => latestRequest.current === conversationId;

    setSelectedId(conversationId);
    setSelected(null);
    setDetailError("");
    setDetailLoading(true);
    try {
      const response = await fetch(`/api/dashboard/calls/${conversationId}`, { cache: "no-store" });
      if (response.status === 401) {
        window.location.reload();
        return;
      }
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData?.error ?? "We couldn't load that conversation so try opening it again");
      }
      const data: CallDetail = await response.json();
      if (isLatest()) setSelected(data);
    } catch (err) {
      if (isLatest()) {
        setDetailError(
          err instanceof Error ? err.message : "We couldn't load that conversation so try opening it again"
        );
      }
    } finally {
      if (isLatest()) setDetailLoading(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / LIMIT));

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-[18px]">
        <div className="animate-fade-in-up">
          <h1 className="text-[36px] font-normal leading-[1.15] tracking-[-0.04em]">Call Activity</h1>
          <p className="mt-[6px] text-muted">See who&apos;s been calling and how many of them booked</p>
        </div>
        <div className="flex gap-2">
          <SelectPill label="Month" value={selectedMonth} options={monthOptions} onChange={handleMonthChange} />
          <SelectPill
            label="Year"
            value={selectedYear}
            options={yearOptions.map((y) => ({ value: y, label: String(y) }))}
            onChange={handleYearChange}
          />
        </div>
      </div>

      <section aria-label="Month totals" className="mt-7 rounded-[20px] bg-surface-2 p-[6px]">
        <dl className="flex flex-wrap">
          <Stat label="Total Calls" value={stats?.total_calls ?? null} />
          <Stat label="Booked" value={stats?.booked_calls ?? null} />
          <Stat label="Conversion Rate" value={stats?.conversion_rate ?? null} format={(n) => `${n.toFixed(1)}%`} />
          <Stat label="Avg Duration" value={stats?.avg_duration_secs ?? null} format={formatDuration} />
        </dl>
        {loading ? (
          <div className="rounded-[15px] bg-surface px-6 pb-5 pt-6">
            <div className="h-[213px] animate-shimmer rounded-[8px]" />
          </div>
        ) : calls.length > 0 ? (
          <CallLengthChart calls={calls} onePageOfMany={totalPages > 1} />
        ) : null}
      </section>

      <div className="mt-5 flex flex-wrap items-start gap-5">
        <section
          ref={logRef}
          className="min-w-0 flex-[999_1_560px] overflow-hidden rounded-[20px] border border-line bg-surface"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-[22px] pb-2 pt-5">
            <h2 className="text-[18px] font-medium tracking-[-0.01em]">Call Log</h2>
            <span className="text-[14px] text-muted">Click a call to read it</span>
          </div>

          {loading ? (
            <div className="px-[22px] pb-[22px] pt-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 border-t border-line py-[18px]">
                  <div className="h-[14px] w-28 animate-shimmer rounded-[6px]" />
                  <div className="h-[14px] w-16 animate-shimmer rounded-[6px]" />
                  <div className="h-[14px] w-28 animate-shimmer rounded-[6px]" />
                  <div className="ml-auto h-[14px] w-20 animate-shimmer rounded-full" />
                </div>
              ))}
            </div>
          ) : calls.length === 0 ? (
            <p className="animate-fade-in mt-3 border-t border-line px-[22px] py-10 text-center text-[15px] text-muted">
              {selectedYear === currentYear && selectedMonth === currentMonth
                ? `No calls in ${MONTH_LABELS[selectedMonth - 1]} ${selectedYear} yet. They will show up here once your assistant starts answering.`
                : `No calls in ${MONTH_LABELS[selectedMonth - 1]} ${selectedYear} so try another month`}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="call-log w-full min-w-[640px] text-left text-[15px]">
                <thead>
                  <tr>
                    <th scope="col" className="w-[23%]">Date</th>
                    <th scope="col" className="w-[18%]">Caller</th>
                    <th scope="col" className="w-[23%]">Phone</th>
                    <th scope="col" className="w-[13%]">Duration</th>
                    <th scope="col" className="w-[23%]">Outcome</th>
                  </tr>
                </thead>
                <tbody>
                  {calls.map((call) => {
                    const name = formatCallerName(call);
                    const isOpen = call.conversation_id === selectedId;
                    return (
                      <tr
                        key={call.conversation_id}
                        data-selected={isOpen}
                        onClick={() => openCall(call.conversation_id)}
                      >
                        <td>{formatDateTime(call.started_at ?? call.created_at)}</td>
                        <td>
                          {/* Makes the row reachable by keyboard. Its click bubbles up to the row,
                              so a handler here would open the call twice. */}
                          <button
                            type="button"
                            aria-pressed={isOpen}
                            aria-label={name === "—" ? "Caller gave no name" : undefined}
                            className="font-medium"
                          >
                            {name}
                          </button>
                        </td>
                        <td>{formatCallerPhone(call)}</td>
                        <td>{formatDuration(call.call_duration_secs)}</td>
                        <td>
                          <OutcomeBadge call={call} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 ? (
            <div className="flex items-center justify-between gap-3 border-t border-line px-[22px] py-4 text-[14px] text-muted">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => handlePageChange(Math.max(1, page - 1))}
                className="btn btn-light"
              >
                Previous
              </button>
              <span>
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => handlePageChange(Math.min(totalPages, page + 1))}
                className="btn btn-light"
              >
                Next
              </button>
            </div>
          ) : null}
        </section>

        <aside
          ref={panelRef}
          aria-label="Call transcript"
          aria-busy={detailLoading}
          className="min-w-0 flex-[1_1_340px] scroll-mt-4 rounded-[20px] border border-line bg-surface p-[6px]"
        >
          <div className="page-field flex h-[92px] items-end justify-center overflow-hidden rounded-[14px]">
            <RobotHead label="BookBotics robot" className="mb-[-18px] h-[97px] w-[92px] flex-none" />
          </div>
          <TranscriptPanel call={selected} loading={detailLoading} error={detailError} />
        </aside>
      </div>

      {error ? (
        <div
          role="alert"
          className="animate-fade-in-up mt-5 rounded-[10px] bg-danger-tint px-4 py-3 text-[15px] text-danger"
        >
          {error}
        </div>
      ) : null}
    </>
  );
}

function TranscriptPanel({ call, loading, error }: { call: CallDetail | null; loading: boolean; error: string }) {
  if (loading) {
    return (
      <div className="flex flex-col gap-2 px-4 pb-[18px] pt-4">
        <div className="mb-3 h-[45px] w-2/3 animate-shimmer rounded-[8px]" />
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className={`h-[60px] w-[86%] animate-shimmer rounded-[14px] ${i % 2 === 0 ? "self-start" : "self-end"}`}
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <p role="alert" className="px-4 py-10 text-center text-[15px] text-danger">
        {error}
      </p>
    );
  }

  if (!call) {
    return <p className="px-4 py-10 text-center text-[15px] text-muted">Pick a call to read the conversation</p>;
  }

  return (
    <>
      <div className="px-4 pb-[2px] pt-4">
        <h2 className="text-[18px] font-medium tracking-[-0.01em]">{formatCallerName(call)}</h2>
        <div className="text-[14px] text-muted">
          {formatCallerPhone(call)}, {formatDateTime(call.started_at ?? call.created_at)},{" "}
          {formatDuration(call.call_duration_secs)}
        </div>
      </div>
      <div className="flex flex-col gap-2 px-4 pb-[18px] pt-[14px] text-[15px] leading-[1.45]">
        <h3 className="mb-1 font-medium">Call Transcript</h3>
        {!call.transcript || call.transcript.length === 0 ? (
          <p className="text-muted">There&apos;s no transcript for this call</p>
        ) : (
          call.transcript.map((turn, i) =>
            turn.role === "agent" ? (
              <div
                key={i}
                className="box-content max-w-[86%] self-start rounded-[4px_14px_14px_14px] bg-surface-2 px-[14px] py-[10px] wrap-anywhere"
              >
                <span className="block text-[13px] text-muted">AI Assistant</span>
                {turn.message ?? ""}
              </div>
            ) : (
              <div
                key={i}
                className="box-content max-w-[86%] self-end rounded-[14px_4px_14px_14px] bg-ink px-[14px] py-[10px] text-white wrap-anywhere"
              >
                <span className="block text-[13px] text-[#CFCBC2]">Caller</span>
                {turn.message ?? ""}
              </div>
            )
          )
        )}
      </div>
    </>
  );
}

// The longest call on the page fills the chart; the rest are drawn in proportion to it.
const MAX_BAR_HEIGHT = 144;

function CallLengthChart({ calls, onePageOfMany }: { calls: CallSummary[]; onePageOfMany: boolean }) {
  const oldestFirst = [...calls].reverse();
  const longest = Math.max(1, ...calls.map((call) => call.call_duration_secs ?? 0));
  const bookedCount = calls.filter(isBooked).length;
  const scope = onePageOfMany ? "on this page" : "this month";

  return (
    <div className="rounded-[15px] bg-surface px-6 pb-5 pt-6">
      <div className="overflow-x-auto">
        <div
          role="img"
          aria-label={`Length of each call ${scope}, oldest to newest: ${oldestFirst
            .map((call) => (call.call_duration_secs === null ? "unknown" : formatDuration(call.call_duration_secs)))
            .join(", ")}. Booked: ${bookedCount} of ${calls.length}.`}
          className="flex h-[179px] min-w-max items-end gap-3 border-b border-line-strong"
        >
          {oldestFirst.map((call) => (
            <div
              key={call.conversation_id}
              className="flex flex-1 flex-col items-center gap-2 text-[14px] text-muted"
            >
              {formatDuration(call.call_duration_secs)}
              <span
                className={`w-full max-w-[72px] rounded-t-[8px] ${isBooked(call) ? "bg-accent" : "bg-line-strong"}`}
                style={{ height: Math.round(((call.call_duration_secs ?? 0) / longest) * MAX_BAR_HEIGHT) }}
              />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-[14px] flex flex-wrap justify-between gap-x-6 gap-y-2 text-[14px] text-muted">
        <span>Call length from oldest to newest{onePageOfMany ? " on this page" : ""}</span>
        <span className="flex flex-wrap gap-x-5 gap-y-2">
          <span className="flex items-center gap-2">
            <span className="h-[10px] w-[10px] rounded-full bg-accent" />
            Booked
          </span>
          <span className="flex items-center gap-2">
            <span className="h-[10px] w-[10px] rounded-full bg-line-strong" />
            Other outcomes
          </span>
        </span>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  format = (n) => String(Math.round(n)),
}: {
  label: string;
  value: number | null;
  format?: (n: number) => string;
}) {
  const animated = useCountUp(value ?? 0, value !== null);

  return (
    <div className="box-content flex-[1_1_130px] px-5 pb-[18px] pt-4">
      <dt className="text-[14px] text-muted">{label}</dt>
      <dd className="mt-1 text-[30px] leading-[1.15] tracking-[-0.035em]">
        {value === null ? <div className="h-[34.5px] w-16 animate-shimmer rounded-[8px]" /> : format(animated)}
      </dd>
    </div>
  );
}

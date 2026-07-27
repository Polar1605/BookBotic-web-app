"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Service = {
  id?: string;
  name: string;
  duration: number | "";
  price: number | "";
};

type BusinessHourWindow = {
  key: string;
  day_of_week: number;
  open_time: string;
  close_time: string;
};

type AiAssistantData = {
  id: string;
  business_name: string | null;
  ai_name: string | null;
  agent_prompt: string | null;
  elevenlabs_agent_id: string | null;
  services: Service[];
  business_hours: Array<{ id?: string; day_of_week: number; open_time: string; close_time: string }>;
};

const DAY_LABELS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// Offered as a starting point to tenants who have never saved any hours, so the section
// opens with a worked example rather than seven closed days. Nothing is stored until the
// form is saved — day_of_week 1 is Monday, per DAY_LABELS above.
const DEFAULT_BUSINESS_HOURS: AiAssistantData["business_hours"] = [
  { day_of_week: 1, open_time: "09:00", close_time: "17:00" },
];

function SectionBadge({ n }: { n: number }) {
  return <span className="text-xs font-semibold text-accent-bright">{n}.</span>;
}

function withKeys(hours: AiAssistantData["business_hours"]): BusinessHourWindow[] {
  return hours.map((h) => ({
    key: h.id ?? `new-${Math.random().toString(36).slice(2)}`,
    day_of_week: h.day_of_week,
    open_time: h.open_time,
    close_time: h.close_time,
  }));
}

export default function AIAssistantPage() {
  const [companyName, setCompanyName] = useState("");
  const [assistantName, setAssistantName] = useState("");
  const [promptText, setPromptText] = useState("");
  const [userId, setUserId] = useState("");
  const [agentId, setAgentId] = useState("");
  const [services, setServices] = useState<Service[]>([]);
  const [businessHours, setBusinessHours] = useState<BusinessHourWindow[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function loadData() {
      try {
        const response = await fetch("/api/ai-assistant", { cache: "no-store" });
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData?.error ?? "Failed to load AI assistant settings.");
        }

        const data: AiAssistantData = await response.json();
        setCompanyName(data.business_name ?? "");
        setAssistantName(data.ai_name ?? "");
        setPromptText(data.agent_prompt ?? "");
        setUserId(data.id ?? "");
        setAgentId(data.elevenlabs_agent_id ?? "");
        setServices(data.services ?? []);
        // Only seeded on first load, and only when nothing has ever been saved — a tenant
        // who has hours on file always sees exactly what they configured.
        const savedHours = data.business_hours ?? [];
        setBusinessHours(withKeys(savedHours.length > 0 ? savedHours : DEFAULT_BUSINESS_HOURS));
      } catch (error) {
        console.error(error);
        setMessage(typeof error === "string" ? error : (error as Error).message);
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

  function addService() {
    setServices((prev) => [...prev, { name: "", duration: "", price: "" }]);
  }

  function removeService(index: number) {
    setServices((prev) => prev.filter((_, i) => i !== index));
  }

  function updateService(index: number, field: keyof Omit<Service, "id">, value: string) {
    setServices((prev) =>
      prev.map((s, i) => {
        if (i !== index) return s;
        if (field === "duration" || field === "price") {
          return { ...s, [field]: value === "" ? "" : Number(value) };
        }
        return { ...s, [field]: value };
      })
    );
  }

  function addBusinessHourWindow(day: number) {
    setBusinessHours((prev) => [
      ...prev,
      { key: `new-${Math.random().toString(36).slice(2)}`, day_of_week: day, open_time: "09:00", close_time: "17:00" },
    ]);
  }

  function removeBusinessHourWindow(key: string) {
    setBusinessHours((prev) => prev.filter((w) => w.key !== key));
  }

  function updateBusinessHourWindow(key: string, field: "open_time" | "close_time", value: string) {
    setBusinessHours((prev) => prev.map((w) => (w.key === key ? { ...w, [field]: value } : w)));
  }

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage("");

    if (!companyName.trim() || !assistantName.trim() || !promptText.trim()) {
      setMessage("Please complete all fields before confirming and saving.");
      return;
    }

    // book_appointment rejects any call without a service_id, so an assistant saved with
    // an empty service list can answer the phone but can never take a booking.
    if (services.length === 0) {
      setMessage("Add at least one service before saving. Your assistant cannot book anything until it knows what you offer.");
      return;
    }

    for (const s of services) {
      if (!s.name.trim() || s.duration === "" || s.price === "") {
        setMessage("Please fill in all service fields (name, duration, and price).");
        return;
      }
    }

    for (const w of businessHours) {
      if (!w.open_time || !w.close_time) {
        setMessage("Please fill in all business hour fields.");
        return;
      }
      if (w.open_time >= w.close_time) {
        setMessage(`Business hours on ${DAY_LABELS[w.day_of_week]} must open before they close.`);
        return;
      }
    }

    setSaving(true);
    try {
      const response = await fetch("/api/ai-assistant", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          business_name: companyName,
          ai_name: assistantName,
          agent_prompt: promptText,
          services: services.map((s) => ({
            name: s.name,
            duration: Number(s.duration),
            price: Number(s.price),
          })),
          business_hours: businessHours.map((w) => ({
            day_of_week: w.day_of_week,
            open_time: w.open_time,
            close_time: w.close_time,
          })),
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData?.error ?? "Unable to update AI assistant settings.");
      }

      const updated: AiAssistantData = await response.json();
      setCompanyName(updated.business_name ?? "");
      setAssistantName(updated.ai_name ?? "");
      setPromptText(updated.agent_prompt ?? "");
      setUserId(updated.id ?? "");
      setAgentId(updated.elevenlabs_agent_id ?? "");
      setServices(updated.services ?? []);
      setBusinessHours(withKeys(updated.business_hours ?? []));
      setMessage("Settings and services saved successfully.");
    } catch (error) {
      console.error(error);
      setMessage(typeof error === "string" ? error : (error as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const agentLink =
    userId && agentId && process.env.NEXT_PUBLIC_APP_URL
      ? `${process.env.NEXT_PUBLIC_APP_URL}/talk/${userId}`
      : "";

  const handleCopyLink = async () => {
    if (!agentLink) return;
    try {
      await navigator.clipboard.writeText(agentLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error(error);
      setMessage("Could not copy the link. Please copy it manually.");
    }
  };

  return (
    <main className="min-h-screen bg-canvas-wash p-6 text-ink">
      <div className="animate-scale-in mx-auto max-w-3xl rounded-3xl border border-line bg-surface p-8 shadow-2xl shadow-black/40 lg:p-10">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h1 className="animate-fade-in-up font-display text-3xl font-semibold">AI Assistant Setup</h1>
          <Link
            href="/How_It_Works#what-you-set-up"
            className="animate-fade-in-up inline-flex shrink-0 items-center justify-center rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_30px_-8px_rgba(47,111,237,0.55)] transition-all duration-150 hover:bg-accent-bright active:scale-95"
            style={{ animationDelay: "60ms" }}
          >
            What goes here?
          </Link>
        </div>
        <p className="animate-fade-in-up mb-8 text-muted" style={{ animationDelay: "60ms" }}>
          Review and update your company AI assistant settings. The agent link is read-only.
        </p>

        {loading ? (
          <div className="space-y-4">
            <div className="h-16 animate-shimmer rounded-2xl" />
            <div className="h-40 animate-shimmer rounded-3xl" />
            <div className="h-32 animate-shimmer rounded-3xl" />
            <div className="h-40 animate-shimmer rounded-3xl" />
          </div>
        ) : (
          <form className="space-y-8" onSubmit={handleSave}>
            <div className="animate-fade-in-up" style={{ animationDelay: "100ms" }}>
              <div className="mb-3 flex items-center gap-2">
                <SectionBadge n={1} />
                <span className="text-sm font-medium text-ink">Identity</span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink">Company Name</span>
                <p className="mb-2 min-h-[32px] text-xs text-faint">The business the AI will speak on behalf of.</p>
                <input
                  type="text"
                  value={companyName}
                  onChange={(event) => setCompanyName(event.target.value)}
                  placeholder="Acme Corp"
                  className="w-full rounded-2xl border border-line bg-surface-2 px-4 py-3 text-sm text-ink placeholder-faint outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink">AI Name</span>
                <p className="mb-2 min-h-[32px] text-xs text-faint">What the assistant calls itself to callers.</p>
                <input
                  type="text"
                  value={assistantName}
                  onChange={(event) => setAssistantName(event.target.value)}
                  placeholder="Booking Bot"
                  className="w-full rounded-2xl border border-line bg-surface-2 px-4 py-3 text-sm text-ink placeholder-faint outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20"
                />
              </label>
              </div>
            </div>

            <label className="animate-fade-in-up block" style={{ animationDelay: "150ms" }}>
              <div className="mb-1 flex items-center gap-2">
                <SectionBadge n={2} />
                <span className="text-sm font-medium text-ink">AI Prompt</span>
              </div>
              <p className="mb-2 text-xs text-faint">
                Instructions for how the assistant should behave, what tone to use, and anything it should always
                mention or avoid. This drives every conversation the AI has.
              </p>
              <textarea
                value={promptText}
                onChange={(event) => setPromptText(event.target.value)}
                placeholder="Describe the AI assistant's role and behavior for this company."
                rows={10}
                className="w-full rounded-3xl border border-line bg-surface-2 px-4 py-4 text-sm text-ink placeholder-faint outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20"
              />
            </label>

            {/* Services */}
            <div className="animate-fade-in-up" style={{ animationDelay: "200ms" }}>
              <div className="mb-1 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <SectionBadge n={3} />
                  <span className="text-sm font-medium text-ink">Services</span>
                </div>
                <button
                  type="button"
                  onClick={addService}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent-bright transition-colors duration-150 hover:border-accent hover:bg-accent/20 active:scale-95"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    className="h-3.5 w-3.5"
                  >
                    <path d="M10.75 4.75a.75.75 0 0 0-1.5 0v4.5h-4.5a.75.75 0 0 0 0 1.5h4.5v4.5a.75.75 0 0 0 1.5 0v-4.5h4.5a.75.75 0 0 0 0-1.5h-4.5v-4.5Z" />
                  </svg>
                  Add Service
                </button>
              </div>
              <p className="mb-2 text-xs text-faint">
                Add each service you offer with its duration and price. The AI uses this list to book and
                quote customers, so it must have at least one service before it can take bookings.
              </p>
              <div className="rounded-3xl border border-line bg-surface-2 p-6">
              {services.length === 0 ? (
                <p className="py-4 text-center text-sm text-faint">No services added yet.</p>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-[1fr_90px_90px_36px] gap-3 px-1">
                    <span className="text-xs text-faint">Name</span>
                    <span className="text-xs text-faint">Duration (min)</span>
                    <span className="text-xs text-faint">Price ($)</span>
                    <span />
                  </div>

                  {services.map((service, index) => (
                    <div
                      key={index}
                      className="animate-fade-in-up grid grid-cols-[1fr_90px_90px_36px] items-center gap-3"
                      style={{ animationDelay: `${Math.min(index * 40, 200)}ms` }}
                    >
                      <input
                        type="text"
                        value={service.name}
                        onChange={(e) => updateService(index, "name", e.target.value)}
                        placeholder="e.g. Haircut"
                        className="w-full rounded-xl border border-line-strong bg-surface-3 px-3 py-2 text-sm text-ink placeholder-faint outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20"
                      />
                      <input
                        type="number"
                        min="1"
                        value={service.duration}
                        onChange={(e) => updateService(index, "duration", e.target.value)}
                        placeholder="60"
                        className="w-full rounded-xl border border-line-strong bg-surface-3 px-3 py-2 text-sm text-ink placeholder-faint outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={service.price}
                        onChange={(e) => updateService(index, "price", e.target.value)}
                        placeholder="0.00"
                        className="w-full rounded-xl border border-line-strong bg-surface-3 px-3 py-2 text-sm text-ink placeholder-faint outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20"
                      />
                      <button
                        type="button"
                        onClick={() => removeService(index)}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-line-strong bg-surface-3 text-muted transition-colors duration-150 hover:border-danger/50 hover:bg-danger/10 hover:text-danger active:scale-90"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 20 20"
                          fill="currentColor"
                          className="h-4 w-4"
                        >
                          <path
                            fillRule="evenodd"
                            d="M8.75 1A2.75 2.75 0 0 0 6 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 1 0 .23 1.482l.149-.022.841 10.518A2.75 2.75 0 0 0 7.596 19h4.807a2.75 2.75 0 0 0 2.742-2.53l.841-10.52.149.023a.75.75 0 0 0 .23-1.482A41.03 41.03 0 0 0 14 4.193V3.75A2.75 2.75 0 0 0 11.25 1h-2.5ZM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4ZM8.58 7.72a.75.75 0 0 0-1.5.06l.3 7.5a.75.75 0 1 0 1.5-.06l-.3-7.5Zm4.34.06a.75.75 0 1 0-1.5-.06l-.3 7.5a.75.75 0 1 0 1.5.06l.3-7.5Z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </button>
                    </div>
                  ))}
                </div>
              )}
              </div>
            </div>

            {/* Business Hours */}
            <div className="animate-fade-in-up" style={{ animationDelay: "300ms" }}>
              <div className="mb-1 flex items-center gap-2">
                <SectionBadge n={4} />
                <span className="text-sm font-medium text-ink">Business Hours</span>
              </div>
              <p className="mb-2 text-justify text-xs text-faint">
                Add one or more open windows per day (e.g. 8:00–13:00 and 14:00–22:00). The AI will not book or reschedule appointments outside these windows. Leave a day with no windows to mark it closed — and if no day has any windows, the AI will not book anything at all.
              </p>
              <div className="rounded-3xl border border-line bg-surface-2 p-6">
              <div className="space-y-4">
                {DAY_LABELS.map((label, day) => {
                  const windows = businessHours.filter((w) => w.day_of_week === day);
                  return (
                    <div key={day} className="rounded-2xl border border-line bg-surface p-4 transition-colors duration-150 hover:border-line-strong">
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-sm font-medium text-ink">{label}</span>
                        <button
                          type="button"
                          onClick={() => addBusinessHourWindow(day)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-3 py-1 text-xs font-medium text-accent-bright transition-colors duration-150 hover:border-accent hover:bg-accent/20 active:scale-95"
                        >
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 20 20"
                            fill="currentColor"
                            className="h-3.5 w-3.5"
                          >
                            <path d="M10.75 4.75a.75.75 0 0 0-1.5 0v4.5h-4.5a.75.75 0 0 0 0 1.5h4.5v4.5a.75.75 0 0 0 1.5 0v-4.5h4.5a.75.75 0 0 0 0-1.5h-4.5v-4.5Z" />
                          </svg>
                          Add Window
                        </button>
                      </div>

                      {windows.length === 0 ? (
                        <p className="text-xs text-faint">Closed</p>
                      ) : (
                        <div className="space-y-2">
                          {windows.map((w, i) => (
                            <div
                              key={w.key}
                              className="animate-fade-in-up grid grid-cols-[1fr_1fr_36px] items-center gap-3"
                              style={{ animationDelay: `${Math.min(i * 40, 200)}ms` }}
                            >
                              <input
                                type="time"
                                value={w.open_time}
                                onChange={(e) => updateBusinessHourWindow(w.key, "open_time", e.target.value)}
                                className="w-full rounded-xl border border-line-strong bg-surface-3 px-3 py-2 text-sm text-ink outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20"
                              />
                              <input
                                type="time"
                                value={w.close_time}
                                onChange={(e) => updateBusinessHourWindow(w.key, "close_time", e.target.value)}
                                className="w-full rounded-xl border border-line-strong bg-surface-3 px-3 py-2 text-sm text-ink outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20"
                              />
                              <button
                                type="button"
                                onClick={() => removeBusinessHourWindow(w.key)}
                                className="flex h-9 w-9 items-center justify-center rounded-xl border border-line-strong bg-surface-3 text-muted transition-colors duration-150 hover:border-danger/50 hover:bg-danger/10 hover:text-danger active:scale-90"
                              >
                                <svg
                                  xmlns="http://www.w3.org/2000/svg"
                                  viewBox="0 0 20 20"
                                  fill="currentColor"
                                  className="h-4 w-4"
                                >
                                  <path
                                    fillRule="evenodd"
                                    d="M8.75 1A2.75 2.75 0 0 0 6 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 1 0 .23 1.482l.149-.022.841 10.518A2.75 2.75 0 0 0 7.596 19h4.807a2.75 2.75 0 0 0 2.742-2.53l.841-10.52.149.023a.75.75 0 0 0 .23-1.482A41.03 41.03 0 0 0 14 4.193V3.75A2.75 2.75 0 0 0 11.25 1h-2.5ZM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4ZM8.58 7.72a.75.75 0 0 0-1.5.06l.3 7.5a.75.75 0 1 0 1.5-.06l-.3-7.5Zm4.34.06a.75.75 0 1 0-1.5-.06l-.3 7.5a.75.75 0 1 0 1.5.06l.3-7.5Z"
                                    clipRule="evenodd"
                                  />
                                </svg>
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              </div>
            </div>

            <div className="animate-fade-in-up" style={{ animationDelay: "350ms" }}>
              <div className="mb-1 flex items-center gap-2">
                <SectionBadge n={5} />
                <span className="text-sm font-medium text-ink">Agent Link</span>
              </div>
              <p className="mb-2 text-xs text-faint">
                The public link to talk to your AI agent directly. Auto-generated and read-only.
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={agentLink}
                  readOnly
                  className="w-full rounded-2xl border border-line bg-surface-2 px-4 py-3 font-mono text-sm text-faint outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  disabled={!agentLink}
                  aria-label="Copy agent link"
                  className="inline-flex shrink-0 items-center gap-2 rounded-2xl border border-line bg-surface-2 px-4 py-3 text-sm font-medium text-ink transition-all duration-150 hover:border-accent hover:text-accent-bright active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100"
                >
                  {copied ? (
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  ) : (
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="9" y="9" width="13" height="13" rx="2" />
                      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                    </svg>
                  )}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>

            <div className="animate-fade-in-up flex justify-end" style={{ animationDelay: "400ms" }}>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-accent px-6 py-3 text-sm font-semibold text-white shadow-[0_8px_30px_-8px_rgba(47,111,237,0.55)] transition-all duration-150 hover:bg-accent-bright active:scale-95 disabled:cursor-not-allowed disabled:opacity-70 disabled:active:scale-100"
              >
                {saving ? (
                  <>
                    <svg
                      className="h-4 w-4 animate-spin"
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                      />
                    </svg>
                    Saving...
                  </>
                ) : (
                  "Confirm and Save"
                )}
              </button>
            </div>
          </form>
        )}

        {message ? (
          <div className="animate-fade-in-up mt-6 rounded-2xl border border-line bg-surface-2 px-5 py-4 text-sm text-ink">
            {message}
          </div>
        ) : null}
      </div>
    </main>
  );
}

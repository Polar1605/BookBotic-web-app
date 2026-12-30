"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { CheckIcon, CopyIcon, PlusIcon, SpinnerIcon, TrashIcon } from "../components/icons";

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

// Shown Monday first. The stored day_of_week values are unchanged: 0 is still Sunday.
const DISPLAY_DAYS = [1, 2, 3, 4, 5, 6, 0];

const TABS = [
  { id: "identity", label: "Identity" },
  { id: "prompt", label: "AI Prompt" },
  { id: "services", label: "Services" },
  { id: "hours", label: "Business Hours" },
  { id: "link", label: "Agent Link" },
] as const;

type TabId = (typeof TABS)[number]["id"];

// A message with a tab is about something on that tab and is shown there. One without a tab
// is about the whole form and sits beside the save button.
type Message = { text: string; tone: "ok" | "error"; tab?: TabId };

// Offered as a starting point to tenants who have never saved any hours, so the section
// opens with a worked example rather than seven closed days. Nothing is stored until the
// form is saved — day_of_week 1 is Monday, per DAY_LABELS above.
const DEFAULT_BUSINESS_HOURS: AiAssistantData["business_hours"] = [
  { day_of_week: 1, open_time: "09:00", close_time: "17:00" },
];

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
  const [activeTab, setActiveTab] = useState<TabId>("identity");
  const [message, setMessage] = useState<Message | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const tabRefs = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({});

  useEffect(() => {
    async function loadData() {
      try {
        const response = await fetch("/api/ai-assistant", { cache: "no-store" });
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData?.error ?? "We couldn't load your settings so try refreshing the page");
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
        setMessage({ text: typeof error === "string" ? error : (error as Error).message, tone: "error" });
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

  // Rendered synchronously so the tab strip and panel are in their final positions before
  // anything scrolls to them or focuses a field inside.
  function showTab(tab: TabId) {
    flushSync(() => setActiveTab(tab));
    tabRefs.current[tab]?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  function handleTabKeyDown(event: React.KeyboardEvent, index: number) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = TABS[(index + step + TABS.length) % TABS.length].id;
    showTab(next);
    tabRefs.current[next]?.focus();
  }

  function failOnTab(tab: TabId, text: string) {
    setMessage({ text, tone: "error", tab });
    showTab(tab);
  }

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage(null);

    if (!companyName.trim() || !assistantName.trim()) {
      failOnTab("identity", "Fill in everything on this tab before you save");
      return;
    }

    if (!promptText.trim()) {
      failOnTab("prompt", "Fill in everything on this tab before you save");
      return;
    }

    // book_appointment rejects any call without a service_id, so an assistant saved with
    // an empty service list can answer the phone but can never take a booking.
    if (services.length === 0) {
      failOnTab("services", "Add at least one service first because your assistant can't book anything without it");
      return;
    }

    for (const s of services) {
      if (!s.name.trim() || s.duration === "" || s.price === "") {
        failOnTab("services", "Every service needs a name and a price and how long it takes");
        return;
      }
    }

    for (const w of businessHours) {
      if (!w.open_time || !w.close_time) {
        failOnTab("hours", "Some of your hours are missing a start or end time");
        return;
      }
      if (w.open_time >= w.close_time) {
        failOnTab("hours", `Your ${DAY_LABELS[w.day_of_week]} hours can't end before they start`);
        return;
      }
    }

    // The browser enforces min and step on the number fields, but it cannot point at a field on
    // a hidden tab: the save would just silently do nothing. So the form is noValidate and the
    // same check runs here, once the right tab is open.
    const invalidField = formRef.current?.querySelector<HTMLInputElement>("input:invalid");
    if (invalidField) {
      const tab = TABS.find((t) => t.id === invalidField.closest("[role=tabpanel]")?.id);
      if (tab) showTab(tab.id);
      invalidField.reportValidity();
      return;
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
        throw new Error(errorData?.error ?? "We couldn't save that so give it another try");
      }

      const updated: AiAssistantData = await response.json();
      setCompanyName(updated.business_name ?? "");
      setAssistantName(updated.ai_name ?? "");
      setPromptText(updated.agent_prompt ?? "");
      setUserId(updated.id ?? "");
      setAgentId(updated.elevenlabs_agent_id ?? "");
      setServices(updated.services ?? []);
      setBusinessHours(withKeys(updated.business_hours ?? []));
      setMessage({ text: "Saved! Your assistant will use this on the next call", tone: "ok" });
    } catch (error) {
      console.error(error);
      setMessage({ text: typeof error === "string" ? error : (error as Error).message, tone: "error" });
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
      setMessage({
        text: "We couldn't copy the link so you'll need to select it yourself",
        tone: "error",
        tab: "link",
      });
    }
  };

  const panelProps = (tab: TabId) => ({
    id: tab,
    role: "tabpanel",
    "aria-labelledby": `tab-${tab}`,
    // Every panel stays mounted: this is one form, and switching tabs must not lose input.
    className: activeTab === tab ? "flex flex-wrap items-start gap-x-14 gap-y-5" : "hidden",
  });

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5 pb-9">
        <div className="animate-fade-in-up">
          <h1 className="text-[36px] font-normal leading-[1.1] tracking-[-0.03em]">AI Assistant Setup</h1>
          <p className="mt-2 text-muted">This is everything your assistant needs to know about your business</p>
        </div>
        <Link href="/How_It_Works#what-you-set-up" className="btn btn-light">
          What goes here?
        </Link>
      </div>

      {loading ? (
        <div>
          <div className="h-[46px] w-full max-w-[616px] animate-shimmer rounded-t-[14px]" />
          <div className="h-[240px] animate-shimmer rounded-b-[18px] rounded-tr-[18px]" />
        </div>
      ) : (
        <form ref={formRef} onSubmit={handleSave} noValidate>
          <div className="folder">
            <div className="folder-tabs" role="tablist" aria-label="Assistant settings">
              {TABS.map((tab, i) => (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`tab-${tab.id}`}
                  aria-controls={tab.id}
                  aria-selected={activeTab === tab.id}
                  tabIndex={activeTab === tab.id ? 0 : -1}
                  onClick={() => showTab(tab.id)}
                  onKeyDown={(event) => handleTabKeyDown(event, i)}
                  className="folder-tab"
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="min-h-[240px] rounded-[0_18px_18px_18px] border border-[#DDD9D1] bg-surface p-[clamp(20px,3vw,40px)]">
              {message?.tab === activeTab ? (
                <p
                  role="alert"
                  className="animate-fade-in mb-5 rounded-[10px] bg-danger-tint px-4 py-3 text-[15px] text-danger"
                >
                  {message.text}
                </p>
              ) : null}

              <section {...panelProps("identity")}>
                <div className="flex min-w-0 flex-[999_1_460px] flex-wrap gap-5">
                  <div className="min-w-0 flex-[1_1_220px]">
                    <label htmlFor="company" className="block font-medium">
                      Company Name
                    </label>
                    <span id="company-hint" className="mb-2 mt-[2px] block text-[14px] text-muted">
                      The business it answers the phone for
                    </span>
                    <input
                      id="company"
                      type="text"
                      aria-describedby="company-hint"
                      value={companyName}
                      onChange={(event) => setCompanyName(event.target.value)}
                      placeholder="Acme Corp"
                      className="input"
                    />
                  </div>
                  <div className="min-w-0 flex-[1_1_220px]">
                    <label htmlFor="ainame" className="block font-medium">
                      AI Name
                    </label>
                    <span id="ainame-hint" className="mb-2 mt-[2px] block text-[14px] text-muted">
                      What it calls itself on the phone
                    </span>
                    <input
                      id="ainame"
                      type="text"
                      aria-describedby="ainame-hint"
                      value={assistantName}
                      onChange={(event) => setAssistantName(event.target.value)}
                      placeholder="Booking Bot"
                      className="input"
                    />
                  </div>
                </div>
              </section>

              <section {...panelProps("prompt")}>
                <PanelNotes
                  notes={[
                    "Tell your assistant how to talk to customers and anything it should always mention or avoid. It follows this on every call.",
                  ]}
                />
                <div className="min-w-0 flex-[999_1_460px]">
                  <textarea
                    aria-label="AI Prompt"
                    value={promptText}
                    onChange={(event) => setPromptText(event.target.value)}
                    placeholder="Describe the AI assistant's role and behavior for this company."
                    rows={8}
                    className="input block resize-y p-[14px] leading-[1.55]"
                  />
                </div>
              </section>

              <section {...panelProps("services")}>
                <PanelNotes
                  notes={[
                    "Add what you offer with the price and how long it takes. Your assistant needs at least one service before it can book anyone in.",
                  ]}
                />
                <div className="flex min-w-0 flex-[999_1_460px] flex-col gap-[10px]">
                  {services.length === 0 ? (
                    <p className="text-muted">You haven&apos;t added any services yet</p>
                  ) : (
                    <>
                      <div className={`${SERVICE_ROW} items-end text-[14px] text-muted`}>
                        <span>Name</span>
                        <span>Duration (min)</span>
                        <span>Price ($)</span>
                        <span />
                      </div>
                      {services.map((service, index) => {
                        const label = service.name.trim() || `service ${index + 1}`;
                        return (
                          <div key={index} className={`${SERVICE_ROW} items-center`}>
                            <input
                              type="text"
                              aria-label="Service name"
                              value={service.name}
                              onChange={(e) => updateService(index, "name", e.target.value)}
                              placeholder="e.g. Haircut"
                              className="input"
                            />
                            <input
                              type="number"
                              min="1"
                              aria-label={`Duration of ${label} in minutes`}
                              value={service.duration}
                              onChange={(e) => updateService(index, "duration", e.target.value)}
                              placeholder="60"
                              className="input"
                            />
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              aria-label={`Price of ${label} in dollars`}
                              value={service.price}
                              onChange={(e) => updateService(index, "price", e.target.value)}
                              placeholder="0.00"
                              className="input"
                            />
                            <button
                              type="button"
                              aria-label={`Remove ${label}`}
                              onClick={() => removeService(index)}
                              className="btn btn-del"
                            >
                              <TrashIcon />
                            </button>
                          </div>
                        );
                      })}
                    </>
                  )}
                  <div className="pt-[6px]">
                    <button
                      type="button"
                      onClick={addService}
                      className="btn btn-light px-[18px] [--btn-border:var(--line-strong)]"
                    >
                      <PlusIcon />
                      Add Service
                    </button>
                  </div>
                </div>
              </section>

              <section {...panelProps("hours")}>
                <PanelNotes
                  notes={[
                    "Add the times you're open each day. You can add more than one if you close for lunch.",
                    "Your assistant won't book or move anyone outside these hours.",
                    "Leave a day empty if you're closed. If every day is empty it won't book anything at all.",
                  ]}
                />
                <div className="min-w-0 flex-[999_1_460px]">
                  <div className="rounded-[20px] border border-line px-5 py-[6px] max-[900px]:border-0 max-[900px]:p-0">
                    {DISPLAY_DAYS.map((day) => {
                      const label = DAY_LABELS[day];
                      const windows = businessHours.filter((w) => w.day_of_week === day);
                      return (
                        <div
                          key={day}
                          className="flex flex-wrap items-start gap-x-4 gap-y-1 border-t border-line py-3 first:border-t-0"
                        >
                          <span className="flex-[0_0_108px] font-medium leading-[44px]">{label}</span>
                          <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-2">
                            {windows.length === 0 ? (
                              <span className="leading-[44px] text-muted">Closed</span>
                            ) : (
                              windows.map((w) => (
                                <div key={w.key} className="flex items-center gap-2">
                                  <input
                                    type="time"
                                    aria-label={`${label} opens`}
                                    value={w.open_time}
                                    onChange={(e) => updateBusinessHourWindow(w.key, "open_time", e.target.value)}
                                    className={TIME_INPUT}
                                  />
                                  <span className="text-[15px] text-muted">to</span>
                                  <input
                                    type="time"
                                    aria-label={`${label} closes`}
                                    value={w.close_time}
                                    onChange={(e) => updateBusinessHourWindow(w.key, "close_time", e.target.value)}
                                    className={TIME_INPUT}
                                  />
                                  <button
                                    type="button"
                                    aria-label={`Remove ${label} hours ${w.open_time} to ${w.close_time}`}
                                    onClick={() => removeBusinessHourWindow(w.key)}
                                    className="btn btn-del"
                                  >
                                    <TrashIcon />
                                  </button>
                                </div>
                              ))
                            )}
                          </div>
                          <button
                            type="button"
                            aria-label={`Add Hours on ${label}`}
                            onClick={() => addBusinessHourWindow(day)}
                            className="btn btn-text"
                          >
                            <PlusIcon />
                            Add Hours
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>

              <section {...panelProps("link")}>
                <PanelNotes
                  notes={[
                    "Anyone with this link can talk to your assistant. We make it for you so there's nothing to edit here.",
                  ]}
                />
                <div className="flex min-w-0 flex-[999_1_460px] flex-wrap gap-[10px]">
                  <input
                    type="text"
                    aria-label="Agent link"
                    value={agentLink}
                    readOnly
                    className="input w-auto min-w-0 flex-[1_1_280px] bg-surface-2 font-mono text-[15px]"
                  />
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    disabled={!agentLink}
                    className="btn btn-light min-h-[46px] rounded-[10px] [--btn-border:var(--line-strong)]"
                  >
                    {copied ? <CheckIcon /> : <CopyIcon />}
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
              </section>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-3 pt-[46px]">
            {message && !message.tab ? (
              <p
                role={message.tone === "error" ? "alert" : "status"}
                className={`animate-fade-in text-[15px] ${
                  message.tone === "error" ? "text-danger" : "text-accent-bright"
                }`}
              >
                {message.text}
              </p>
            ) : null}
            <button type="submit" disabled={saving} className="btn btn-dark min-h-[50px] px-7 text-[16px]">
              {saving ? (
                <>
                  <SpinnerIcon />
                  Saving...
                </>
              ) : (
                "Confirm and Save"
              )}
            </button>
          </div>
        </form>
      )}
    </>
  );
}

const SERVICE_ROW = "grid grid-cols-[minmax(0,1fr)_clamp(54px,17%,110px)_clamp(54px,17%,110px)_44px] gap-2";
const TIME_INPUT = "input min-h-[44px] w-[128px] min-w-0 flex-[0_1_128px] px-2 text-[15px]";

function PanelNotes({ notes }: { notes: string[] }) {
  return (
    <div className="flex max-w-[340px] flex-[1_1_260px] flex-col gap-2 text-[15px] text-muted text-pretty">
      {notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
    </div>
  );
}

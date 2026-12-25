"use client";

import "../coaching.css";
import "../coaching-admin.css";
import { useActionState, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, CheckCircle2, Clock3, Edit3, Headphones, Plus, Trash2, Users, Video, X } from "lucide-react";
import { approveCoachingSubscription, deleteCoachingPlan, rejectCoachingSubscription, saveCoachingPlan, saveWeeklyCoachingAvailability, toggleCoachingPlan, updateCoachingSessionStatus } from "../server/coaching-actions";
import type { getAdminCoachingData } from "../server/coaching-queries";

type CoachingData = Awaited<ReturnType<typeof getAdminCoachingData>>;
type State = { ok: boolean; error?: string; errors?: Record<string, string[]> };
const initial: State = { ok: false };

/* Legacy inline coaching implementation retained temporarily outside the active export.
function LegacyCoachingAdminPage({ data }: { data: CoachingData }) {
  const [planState, savePlan] = useActionState(async (_: State, formData: FormData) => saveCoachingPlan(String(formData.get("planId") ?? "") || null, {
    name: String(formData.get("name") ?? ""), description: String(formData.get("description") ?? ""), price: String(formData.get("price") ?? ""), sessionsPerWeek: String(formData.get("sessionsPerWeek") ?? ""), monthlySessionCredits: String(formData.get("monthlySessionCredits") ?? ""), isActive: formData.get("isActive") === "on", isFeatured: formData.get("isFeatured") === "on",
  }), initial);
  const [availabilityState, saveAvailability] = useActionState(async (_: State, schedule: { schedule: Array<{ weekday: number; isActive: boolean; times: string[] }> }) => saveWeeklyCoachingAvailability(schedule), initial);
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});
  const [editingPlan, setEditingPlan] = useState<CoachingData["plans"][number] | null>(null);
  const weekdayLabels = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const weekdayOrder = [1, 2, 3, 4, 5, 6, 0];
  const [schedule, setSchedule] = useState(() => weekdayOrder.map((weekday) => ({
    weekday,
    isActive: data.availabilities.some((slot) => slot.weekday === weekday && slot.isActive),
    times: [...new Set(data.availabilities.filter((slot) => slot.weekday === weekday && slot.isActive).map((slot) => slot.startTime))].sort(),
  })));

  function openPlan(plan?: CoachingData["plans"][number]) {
    setEditingPlan(plan ?? null);
    document.getElementById("coaching-plan-dialog")?.showModal?.();
  }

  function closePlan() { document.getElementById("coaching-plan-dialog")?.close?.(); }

  function openSchedule() { document.getElementById("coaching-schedule-dialog")?.showModal?.(); }

  function updateDay(weekday: number, patch: Partial<{ isActive: boolean; times: string[] }>) {
    setSchedule((current) => current.map((day) => day.weekday === weekday ? { ...day, ...patch } : day));
  }

  async function removePlan(id: string) {
    if (!window.confirm("Delete this coaching plan? This cannot be undone.")) return;
    await deleteCoachingPlan(id);
  }

  return <main className="coaching-page"><header className="coaching-hero"><div><p className="coaching-eyebrow">Coaching workspace</p><h1>Online Coaching</h1><p>Plans, payments, availability, subscriptions, and sessions.</p></div></header>
    <section className="coaching-admin-stats">{Object.entries(data.stats).map(([label, value]) => <article className="coaching-admin-stat" key={label}><span>{label.replace(/([A-Z])/g," $1")}</span><strong>{value}</strong></article>)}</section>

    <section className="coaching-section"><div className="coaching-section-head"><div><p className="coaching-eyebrow">Plan management</p><h2>Create coaching plan</h2></div></div><form className="coaching-form" action={savePlan}><input type="hidden" name="planId" value="" /><div className="coaching-form-grid"><label>Name<input name="name" required /></label><label>Price (USD)<input name="price" type="number" min="1" step="0.01" required /></label><label>Monthly credits<input name="monthlySessionCredits" type="number" min="1" required /></label></div><div className="coaching-form-grid"><label>Sessions per week<input name="sessionsPerWeek" type="number" min="1" max="7" required /></label><label>Description<textarea name="description" /></label></div><label><input type="checkbox" name="isActive" defaultChecked /> Active</label><label><input type="checkbox" name="isFeatured" /> Featured</label><button className="coaching-primary" type="submit">Create plan</button>{planState.error && <p className="coaching-error">{planState.error}</p>}{planState.ok && <p className="coaching-success">Plan saved</p>}</form><div style={{ overflowX: "auto", marginTop: 18 }}><table className="coaching-admin-table"><thead><tr><th>Plan</th><th>Price</th><th>Credits</th><th>Subscribers</th><th>Status</th><th>Actions</th></tr></thead><tbody>{data.plans.map((plan) => <tr key={plan.id}><td><strong>{plan.name}</strong></td><td>${plan.price.toFixed(2)}</td><td>{plan.monthlySessionCredits}</td><td>{plan.subscribers}</td><td>{plan.isActive ? "Active" : "Inactive"}</td><td><div className="coaching-admin-actions"><button type="button" onClick={() => void toggleCoachingPlan(plan.id, !plan.isActive)}>{plan.isActive ? "Deactivate" : "Activate"}</button></div></td></tr>)}</tbody></table></div></section>

    <section className="coaching-section"><div className="coaching-section-head"><div><p className="coaching-eyebrow">Payment review</p><h2>Subscriptions</h2></div></div><div style={{ overflowX: "auto" }}><table className="coaching-admin-table"><thead><tr><th>Customer</th><th>Plan</th><th>Status</th><th>Payment</th><th>Proof</th><th>Credits</th><th>Actions</th></tr></thead><tbody>{data.subscriptions.map((subscription) => <tr key={subscription.id}><td>{subscription.customer.name}<br /><small>{subscription.customer.email}</small></td><td>{subscription.plan.name}</td><td>{subscription.status}</td><td>{subscription.paymentStatus}</td><td>{subscription.paymentProof ? <a href={subscription.paymentProof} target="_blank">Open proof</a> : "None"}</td><td>{subscription.remainingSessions}/{subscription.totalSessions}</td><td>{subscription.status === "PENDING" && subscription.paymentStatus === "PENDING" ? <div className="coaching-admin-actions"><button className="approve" type="button" onClick={() => void approveCoachingSubscription(subscription.id)}>Approve</button><input aria-label="Rejection reason" placeholder="Rejection reason" value={rejectReason[subscription.id] ?? ""} onChange={(event) => setRejectReason((current) => ({ ...current, [subscription.id]: event.target.value }))} /><button className="reject" type="button" onClick={() => void rejectCoachingSubscription(subscription.id, { reason: rejectReason[subscription.id] ?? "" })}>Reject</button></div> : "Reviewed"}</td></tr>)}</tbody></table></div></section>

    <section className="coaching-section"><div className="coaching-section-head"><div><p className="coaching-eyebrow">Availability</p><h2>Weekly schedule</h2></div></div><form className="coaching-form" action={saveAvailability}><div className="coaching-form-grid"><label>Day<select name="weekday">{weekdays.map((day, index) => <option value={index} key={day}>{day}</option>)}</select></label><label>Start<input name="startTime" type="time" required /></label><label>End<input name="endTime" type="time" required /></label></div><button className="coaching-primary" type="submit">Add availability</button>{availabilityState.error && <p className="coaching-error">{availabilityState.error}</p>}{availabilityState.ok && <p className="coaching-success">Availability saved</p>}</form><div style={{ overflowX: "auto", marginTop: 18 }}><table className="coaching-admin-table"><thead><tr><th>Day</th><th>Time</th><th>Status</th><th></th></tr></thead><tbody>{data.availabilities.map((availability) => <tr key={availability.id}><td>{weekdays[availability.weekday]}</td><td>{availability.startTime}-{availability.endTime}</td><td>{availability.isActive ? "Available" : "Blocked"}</td><td><button type="button" onClick={() => void deleteCoachingAvailability(availability.id)}>Remove</button></td></tr>)}</tbody></table></div></section>

    <section className="coaching-section"><div className="coaching-section-head"><div><p className="coaching-eyebrow">Sessions</p><h2>Coaching calendar</h2></div></div><div style={{ overflowX: "auto" }}><table className="coaching-admin-table"><thead><tr><th>Customer</th><th>Plan</th><th>Date</th><th>Time</th><th>Status</th><th>Actions</th></tr></thead><tbody>{data.sessions.map((session) => <tr key={session.id}><td>{session.customer.name}</td><td>{session.planName}</td><td>{new Date(session.date).toLocaleDateString()}</td><td>{session.startTime}-{session.endTime}</td><td>{session.status}</td><td><div className="coaching-admin-actions"><button type="button" onClick={() => void updateCoachingSessionStatus(session.id, "COMPLETED")}>Complete</button><button type="button" onClick={() => void updateCoachingSessionStatus(session.id, "CANCELLED")}>Cancel</button><button type="button" onClick={() => void updateCoachingSessionStatus(session.id, "NO_SHOW")}>No show</button></div></td></tr>)}</tbody></table></div></section>
  </main>;
}
*/

export default function CoachingAdminPage({ data }: { data: CoachingData }) {
  const [planState, savePlan] = useActionState(async (_: State, formData: FormData) => {
    const result = await saveCoachingPlan(String(formData.get("planId") ?? "") || null, {
      name: String(formData.get("name") ?? ""), description: String(formData.get("description") ?? ""), price: String(formData.get("price") ?? ""),
      sessionsPerWeek: String(formData.get("sessionsPerWeek") ?? ""), monthlySessionCredits: String(formData.get("monthlySessionCredits") ?? ""),
      isActive: formData.get("isActive") === "on", isFeatured: formData.get("isFeatured") === "on",
    });
    if (result.ok) (document.getElementById("plan-dialog") as HTMLDialogElement | null)?.close();
    return result;
  }, initial);
  const [scheduleState, saveSchedule] = useActionState(async (_: State, formData: FormData) => {
    const schedule = JSON.parse(String(formData.get("schedule") ?? "[]"));
    const result = await saveWeeklyCoachingAvailability({ schedule });
    if (result.ok) (document.getElementById("schedule-dialog") as HTMLDialogElement | null)?.close();
    return result;
  }, initial);
  const [editingPlan, setEditingPlan] = useState<CoachingData["plans"][number] | null>(null);
  const [monthlyCredits, setMonthlyCredits] = useState(4);
  const [selectedSubscription, setSelectedSubscription] = useState<CoachingData["subscriptions"][number] | null>(null);
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});
  const [pendingSession, setPendingSession] = useState<{ id: string; status: "COMPLETED" | "CANCELLED" | "NO_SHOW" } | null>(null);
  const labels = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const order = [1, 2, 3, 4, 5, 6, 0];
  const [schedule, setSchedule] = useState(() => order.map((weekday) => ({
    weekday,
    isActive: data.availabilities.some((slot) => slot.weekday === weekday && slot.isActive),
    times: [...new Set(data.availabilities.filter((slot) => slot.weekday === weekday && slot.isActive).map((slot) => slot.startTime))].sort(),
  })));
  const [timeDraft, setTimeDraft] = useState<Record<number, string>>({});
  const [allDaysActive, setAllDaysActive] = useState(() => schedule.every((day) => day.isActive));
  const [sharedTimeDraft, setSharedTimeDraft] = useState("");

  function openPlan(plan: CoachingData["plans"][number] | null = null) {
    setEditingPlan(plan);
    setMonthlyCredits(plan ? plan.sessionsPerWeek * 4 : 4);
    (document.getElementById("plan-dialog") as HTMLDialogElement | null)?.showModal();
  }

  function updateSessionsPerWeek(value: string) {
    const sessions = Math.min(7, Math.max(1, Number.parseInt(value, 10) || 1));
    setMonthlyCredits(sessions * 4);
  }
  function openSchedule() { (document.getElementById("schedule-dialog") as HTMLDialogElement | null)?.showModal(); }
  function setDay(weekday: number, patch: Partial<(typeof schedule)[number]>) { setSchedule((current) => current.map((day) => day.weekday === weekday ? { ...day, ...patch } : day)); }
  function addTime(weekday: number) {
    const time = timeDraft[weekday];
    if (!time) return;
    setSchedule((current) => current.map((day) => day.weekday === weekday ? { ...day, isActive: true, times: [...new Set([...day.times, time])].sort() } : day));
    setTimeDraft((current) => ({ ...current, [weekday]: "" }));
  }

  function setAllDays(isActive: boolean) {
    setAllDaysActive(isActive);
    setSchedule((current) => current.map((day) => ({ ...day, isActive })));
  }

  function applySharedTime(mode: "replace" | "add") {
    if (!sharedTimeDraft) return;
    setSchedule((current) => current.map((day) => ({
      ...day,
      isActive: allDaysActive,
      times: mode === "replace"
        ? [sharedTimeDraft]
        : [...new Set([...day.times, sharedTimeDraft])].sort(),
    })));
  }
  async function removePlan(id: string) {
    if (window.confirm("Delete this coaching plan? This cannot be undone.")) await deleteCoachingPlan(id);
  }

  async function changeSessionStatus(id: string, status: "COMPLETED" | "CANCELLED" | "NO_SHOW") {
    setPendingSession({ id, status });
    try {
      await updateCoachingSessionStatus(id, status);
    } finally {
      setPendingSession(null);
    }
  }

  const kpis = [
    { label: "Coaching Plans", value: data.plans.length, detail: `${data.stats.availablePlans} active`, Icon: Headphones, tone: "green" },
    { label: "Active Subscriptions", value: data.stats.activeSubscriptions, detail: "Currently running", Icon: CheckCircle2, tone: "blue" },
    { label: "Pending Subscriptions", value: data.stats.pendingSubscriptions, detail: `${data.stats.pendingPayments} payments pending`, Icon: Clock3, tone: "amber" },
    { label: "Expired Subscriptions", value: data.stats.expiredSubscriptions, detail: "No longer active", Icon: CalendarDays, tone: "violet" },
    { label: "Upcoming Sessions", value: data.stats.upcomingSessions, detail: "Scheduled", Icon: Users, tone: "mint" },
  ];

  return <main className="coaching-dashboard">
    <header className="coaching-hero-banner">
      <div className="coaching-hero-copy"><p>COACHING WORKSPACE</p><h1>Online Coaching</h1><span>Manage your coaching plans and track your progress.</span></div>
      <div className="coaching-hero-actions"><button type="button" className="coaching-hero-secondary" onClick={openSchedule}><CalendarDays size={15}/>Manage Weekly Availability</button><button type="button" className="coaching-hero-primary" onClick={() => openPlan()}><Plus size={15}/>Create Coaching Plan</button></div>
      <div className="coaching-hero-visual" aria-hidden="true"><img src="/online-coaching.png" alt=""/></div>
    </header>

    <section className="admin-overview-kpis coaching-kpis" aria-label="Coaching totals">{kpis.map(({ label, value, detail, Icon, tone }) => <article key={label} className={`admin-overview-kpi coaching-kpi is-${tone}`}><span className="admin-overview-kpi-icon"><Icon size={20}/></span><div className="admin-overview-kpi-content"><span className="admin-overview-kpi-label">{label}</span><strong>{value}</strong><small>{detail}</small></div><ArrowRight className="coaching-kpi-arrow" size={14}/></article>)}</section>

    <section className="coaching-plan-banner"><div className="coaching-plan-banner-art" aria-hidden="true"><CalendarDays size={48}/><span><Clock3 size={19}/></span></div><div className="coaching-plan-banner-copy"><p>PLAN MANAGEMENT</p><h2>Coaching Plans</h2><span>Create and manage your coaching plans.</span><Link href="/dashboard/coaching/plans">View Plans <ArrowRight size={14}/></Link></div></section>

    <section className="coaching-admin-section coaching-plan-grid-section"><div className="coaching-admin-section-head"><div><p>Plan management</p><h2>Manage Coaching Plans</h2></div></div><div className="coaching-plan-admin-grid">{data.plans.map((plan) => <article className="coaching-plan-admin-card" key={plan.id}><div className="coaching-plan-admin-top"><span className={plan.isActive ? "status-active" : "status-inactive"}>{plan.isActive ? "Active" : "Inactive"}</span>{plan.isFeatured && <span className="status-featured">Featured</span>}</div><h3>{plan.name}</h3><p>{plan.description || "Personal coaching subscription."}</p><div className="coaching-plan-admin-price"><strong>${plan.price.toFixed(2)}</strong><span>per month</span></div><dl><div><dt>Monthly credits</dt><dd>{plan.monthlySessionCredits}</dd></div><div><dt>Subscribers</dt><dd>{plan.subscribers}</dd></div></dl><div className="coaching-plan-admin-actions"><button type="button" onClick={() => openPlan(plan)}><Edit3 size={14}/>Edit</button><button type="button" onClick={() => void toggleCoachingPlan(plan.id, !plan.isActive)}>{plan.isActive ? "Deactivate" : "Activate"}</button><button type="button" className="danger" onClick={() => void removePlan(plan.id)} aria-label={`Delete ${plan.name}`}><Trash2 size={14}/></button></div></article>)}</div></section>

    <div className="coaching-dashboard-lower">
    <section className="coaching-admin-section coaching-recent-panel"><div className="coaching-admin-section-head"><div><p><Users size={14}/>SUBSCRIBERS</p><h2>Recent Subscriptions</h2></div><Link href="/dashboard/coaching/subscriptions">View All <ArrowRight size={14}/></Link></div><div className="coaching-subscription-table"><table><thead><tr><th>Customer</th><th>Plan</th><th>Price</th><th>Period</th><th>Status</th><th></th></tr></thead><tbody>{data.subscriptions.slice(0, 6).map((subscription) => <tr key={subscription.id}><td><strong>{subscription.customer.name || subscription.customer.username}</strong><small>{subscription.customer.email}</small></td><td>{subscription.plan.name}</td><td>${subscription.price.toFixed(2)}</td><td><span>{subscription.startDate ? new Date(subscription.startDate).toLocaleDateString() : "Not started"}</span><small>{subscription.endDate ? `to ${new Date(subscription.endDate).toLocaleDateString()}` : ""}</small></td><td><span className={`coaching-status coaching-status-${subscription.status.toLowerCase()}`}>{subscription.status}</span></td><td><button type="button" onClick={() => { setSelectedSubscription(subscription); (document.getElementById("subscription-dialog") as HTMLDialogElement | null)?.showModal(); }}>View</button></td></tr>)}</tbody></table>{data.subscriptions.length === 0 && <div className="coaching-empty-state"><CalendarDays size={28}/><strong>No recent subscriptions</strong><span>New subscriptions will appear here.</span></div>}</div></section>

    <section className="coaching-admin-section coaching-sessions-panel"><div className="coaching-admin-section-head"><div><p><CalendarDays size={14}/>BOOKING OPERATIONS</p><h2>Upcoming Sessions</h2></div><Link href="/dashboard/coaching/sessions">View All <ArrowRight size={14}/></Link></div><div className="coaching-session-list">{data.sessions.slice(0, 8).map((session) => <article className={`coaching-session-card coaching-session-${session.status.toLowerCase()}`} key={session.id}><div><strong>{session.customer.name}</strong><span>{session.planName}</span></div><time>{new Date(session.date).toLocaleDateString()} · {session.startTime}</time><div className="coaching-admin-actions"><button type="button" className={session.status === "COMPLETED" ? "is-completed" : ""} disabled={session.status === "COMPLETED" || pendingSession?.id === session.id} onClick={() => void changeSessionStatus(session.id, "COMPLETED")}>{pendingSession?.id === session.id && pendingSession.status === "COMPLETED" ? <span className="coaching-status-spinner" aria-label="Updating"/> : "Complete"}</button><button type="button" className={session.status === "CANCELLED" ? "is-cancelled" : ""} disabled={session.status === "CANCELLED" || pendingSession?.id === session.id} onClick={() => void changeSessionStatus(session.id, "CANCELLED")}>{pendingSession?.id === session.id && pendingSession.status === "CANCELLED" ? <span className="coaching-status-spinner" aria-label="Updating"/> : "Cancel"}</button><button type="button" className={session.status === "NO_SHOW" ? "is-no-show" : ""} disabled={session.status === "NO_SHOW" || pendingSession?.id === session.id} onClick={() => void changeSessionStatus(session.id, "NO_SHOW")}>{pendingSession?.id === session.id && pendingSession.status === "NO_SHOW" ? <span className="coaching-status-spinner" aria-label="Updating"/> : "No show"}</button></div></article>)}{data.sessions.length === 0 && <div className="coaching-empty-state"><Video size={28}/><strong>No coaching sessions</strong><span>Booked coaching sessions will appear here.</span></div>}</div></section>
    </div>

    <dialog id="plan-dialog" className="coaching-dialog" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}><form action={savePlan} className="coaching-dialog-panel"><header><div><p>{editingPlan ? "Update plan" : "New coaching plan"}</p><h2>{editingPlan ? editingPlan.name : "Create Coaching Plan"}</h2></div><button type="button" aria-label="Close" onClick={() => (document.getElementById("plan-dialog") as HTMLDialogElement)?.close()}><X size={18}/></button></header><input type="hidden" name="planId" value={editingPlan?.id ?? ""}/><div className="coaching-dialog-grid"><label>Plan name<input name="name" defaultValue={editingPlan?.name ?? ""} required/></label><label>Price (USD)<input name="price" type="number" min="1" step="0.01" defaultValue={editingPlan?.price ?? ""} required/></label><label>Sessions per week<input name="sessionsPerWeek" type="number" min="1" max="7" defaultValue={editingPlan?.sessionsPerWeek ?? 1} onInput={(event) => updateSessionsPerWeek(event.currentTarget.value)} required/></label><label>Monthly credits<input name="monthlySessionCredits" type="number" min="1" max="100" value={monthlyCredits} readOnly required/><small>{monthlyCredits / 4} session(s) per week × 4 weeks</small></label></div><label>Description<textarea name="description" defaultValue={editingPlan?.description ?? ""}/></label><div className="coaching-dialog-checks"><label><input type="checkbox" name="isActive" defaultChecked={editingPlan?.isActive ?? true}/> Active plan</label><label><input type="checkbox" name="isFeatured" defaultChecked={editingPlan?.isFeatured ?? false}/> Featured</label></div>{planState.error && <p className="coaching-error">{planState.error}</p>}<footer><button type="button" className="coaching-admin-secondary" onClick={() => (document.getElementById("plan-dialog") as HTMLDialogElement)?.close()}>Cancel</button><button type="submit" className="coaching-admin-primary">{editingPlan ? "Save Changes" : "Create Plan"}</button></footer></form></dialog>

    <dialog id="schedule-dialog" className="coaching-dialog coaching-schedule-dialog" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}><form action={saveSchedule} className="coaching-dialog-panel"><header><div><p>Recurring schedule</p><h2>Manage Weekly Availability</h2></div><button type="button" aria-label="Close" onClick={() => (document.getElementById("schedule-dialog") as HTMLDialogElement)?.close()}><X size={18}/></button></header><input type="hidden" name="schedule" value={JSON.stringify(schedule)}/><div className="coaching-bulk-editor"><div><strong>Apply to all days</strong><span>Use one setting for every weekday.</span></div><div className="coaching-bulk-toggle"><span>Activate all days</span><label className="coaching-toggle"><input aria-label="Activate all days" type="checkbox" checked={allDaysActive} onChange={(event) => setAllDays(event.target.checked)}/><span/></label></div><label className="coaching-bulk-time">Shared time<input aria-label="Shared available time" type="time" value={sharedTimeDraft} onChange={(event) => setSharedTimeDraft(event.target.value)}/></label><div className="coaching-bulk-actions"><button type="button" onClick={() => applySharedTime("add")}><Plus size={14}/>Add to all</button><button type="button" onClick={() => applySharedTime("replace")}>Replace all times</button></div></div><div className="coaching-week-grid">{schedule.map((day) => <section className="coaching-day-editor" key={day.weekday}><div className="coaching-day-head"><strong>{labels[day.weekday]}</strong><label className="coaching-toggle"><input type="checkbox" checked={day.isActive} onChange={(event) => setDay(day.weekday, { isActive: event.target.checked })}/><span/></label></div>{day.isActive ? <><div className="coaching-time-list">{day.times.map((time) => <span className="coaching-time-chip" key={time}>{new Date(`1970-01-01T${time}:00`).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}<button type="button" aria-label={`Remove ${time}`} onClick={() => setDay(day.weekday, { times: day.times.filter((item) => item !== time) })}><X size={12}/></button></span>)}</div><div className="coaching-time-add"><input aria-label={`Time for ${labels[day.weekday]}`} type="time" value={timeDraft[day.weekday] ?? ""} onChange={(event) => setTimeDraft((current) => ({ ...current, [day.weekday]: event.target.value }))}/><button type="button" onClick={() => addTime(day.weekday)}><Plus size={14}/>Add Time</button></div></> : <p className="coaching-unavailable">Unavailable</p>}</section>)}</div>{scheduleState.error && <p className="coaching-error">{scheduleState.error}</p>}<footer><button type="button" className="coaching-admin-secondary" onClick={() => (document.getElementById("schedule-dialog") as HTMLDialogElement)?.close()}>Cancel</button><button type="submit" className="coaching-admin-primary">Save Changes</button></footer></form></dialog>

    <dialog id="subscription-dialog" className="coaching-dialog" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}><section className="coaching-dialog-panel"><header><div><p>Subscription details</p><h2>{selectedSubscription?.customer.name}</h2></div><button type="button" aria-label="Close" onClick={() => (document.getElementById("subscription-dialog") as HTMLDialogElement)?.close()}><X size={18}/></button></header>{selectedSubscription && <div className="coaching-subscription-detail"><dl><div><dt>Plan</dt><dd>{selectedSubscription.plan.name}</dd></div><div><dt>Status</dt><dd>{selectedSubscription.status}</dd></div><div><dt>Payment</dt><dd>{selectedSubscription.paymentStatus}</dd></div><div><dt>Price</dt><dd>${selectedSubscription.price.toFixed(2)}</dd></div><div><dt>Start</dt><dd>{selectedSubscription.startDate ? new Date(selectedSubscription.startDate).toLocaleDateString() : "Not started"}</dd></div><div><dt>Expiration</dt><dd>{selectedSubscription.endDate ? new Date(selectedSubscription.endDate).toLocaleDateString() : "No expiration"}</dd></div></dl>{selectedSubscription.status === "PENDING" && selectedSubscription.paymentStatus === "PENDING" && <div className="coaching-dialog-checks"><input aria-label="Rejection reason" value={rejectReason[selectedSubscription.id] ?? ""} onChange={(event) => setRejectReason((current) => ({ ...current, [selectedSubscription.id]: event.target.value }))} placeholder="Rejection reason"/><button type="button" className="coaching-admin-primary" onClick={() => void approveCoachingSubscription(selectedSubscription.id)}>Approve</button><button type="button" className="coaching-admin-danger" onClick={() => void rejectCoachingSubscription(selectedSubscription.id, { reason: rejectReason[selectedSubscription.id] ?? "" })}>Reject</button></div>}</div>}<footer><button type="button" className="coaching-admin-secondary" onClick={() => (document.getElementById("subscription-dialog") as HTMLDialogElement)?.close()}>Close</button></footer></section></dialog>
  </main>;
}

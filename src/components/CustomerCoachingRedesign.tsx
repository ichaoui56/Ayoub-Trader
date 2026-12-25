"use client";

import "../customer-coaching.css";
import { useActionState, useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock3, Crown, Headphones, LockKeyhole, MessageCircle, RotateCcw, Star, X } from "lucide-react";
import { bookCoachingSession, cancelCoachingSession, confirmCoachingSchedule, submitCoachingSubscription } from "../server/coaching-actions";
import type { getCustomerCoachingData } from "../server/coaching-queries";

type CoachingData = Awaited<ReturnType<typeof getCustomerCoachingData>>;
type State = { ok: boolean; error?: string; errors?: Record<string, string[]> };
const initial: State = { ok: false };
const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default function CustomerCoachingRedesign({ data }: { data: CoachingData }) {
  const active = data.subscriptions.find((subscription) => subscription.status === "ACTIVE" && subscription.endDate && new Date(subscription.endDate) > new Date());
  const currentSubscription = active ?? data.subscriptions.find((subscription) => subscription.status === "PENDING");
  const currentPlanId = currentSubscription?.plan.id ?? null;
  const initialPlanId = currentPlanId ?? data.plans.find((plan) => plan.isFeatured)?.id ?? data.plans[0]?.id ?? "";

  const [selectedPlanId, setSelectedPlanId] = useState(initialPlanId);
  const [previewPlanId, setPreviewPlanId] = useState(initialPlanId);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)));
  const [selectedDate, setSelectedDate] = useState("");
  const [selectedTime, setSelectedTime] = useState("");
  const [bookingPending, setBookingPending] = useState(false);
  const [selections, setSelections] = useState<Array<{ weekday: number; startTime: string }>>([]);
  const [scheduleState, confirmSchedule] = useActionState(async (_: State, formData: FormData) => confirmCoachingSchedule({ subscriptionId: String(formData.get("subscriptionId") ?? ""), selections }), initial);
  const [toast, setToast] = useState<{ visible: boolean; type: "success" | "error"; message: string }>({ visible: false, type: "success", message: "" });
  const [submitState, submit, submitPending] = useActionState(async (_: State, formData: FormData) => submitCoachingSubscription({ planId: String(formData.get("planId") ?? "") }), initial);
  const [bookingState, setBookingState] = useState<State>(initial);

  const latest = data.subscriptions[0];
  const selectedPlan = data.plans.find((plan) => plan.id === previewPlanId);
  const highlightedPlanId = currentPlanId ?? selectedPlanId;
  const requiredSessions = active?.plan.sessionsPerWeek ?? 0;
  const scheduleReady = !!active && !!selectedDate && !!selectedTime;
  const upcoming = active?.sessions.filter((session) => session.status === "SCHEDULED" && new Date(session.date) >= new Date()).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()) ?? [];
  const monthLabel = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(calendarMonth);
  const monthStart = new Date(calendarMonth);
  const firstWeekday = monthStart.getUTCDay();
  const daysInMonth = new Date(Date.UTC(calendarMonth.getUTCFullYear(), calendarMonth.getUTCMonth() + 1, 0)).getUTCDate();
  const calendarCells = Array.from({ length: 42 }, (_, index) => {
    const day = index - firstWeekday + 1;
    return day > 0 && day <= daysInMonth ? new Date(Date.UTC(calendarMonth.getUTCFullYear(), calendarMonth.getUTCMonth(), day)) : null;
  });

  useEffect(() => {
    if (currentPlanId) {
      setSelectedPlanId(currentPlanId);
      setPreviewPlanId(currentPlanId);
    }
  }, [currentPlanId]);

  useEffect(() => {
    if (!submitState.ok && !submitState.error) return;
    setToast({ visible: true, type: submitState.ok ? "success" : "error", message: submitState.ok ? "Payment request sent successfully." : submitState.error || "Unable to send the payment request." });
  }, [submitState]);

  useEffect(() => {
    if (!toast.visible) return;
    const timer = window.setTimeout(() => setToast((current) => ({ ...current, visible: false })), 5000);
    return () => window.clearTimeout(timer);
  }, [toast.visible]);

  function openPayment(planId: string) {
    if (currentPlanId === planId) return;
    setPreviewPlanId(planId);
    (document.getElementById("customer-payment-dialog") as HTMLDialogElement | null)?.showModal();
  }

  function updateSelection(index: number, patch: Partial<{ weekday: number; startTime: string }>) {
    setSelections((current) => {
      const next = [...current];
      while (next.length <= index) next.push({ weekday: -1, startTime: "" });
      next[index] = { ...next[index], ...patch };
      return next;
    });
  }

  function dateKey(date: Date) { return date.toISOString().slice(0, 10); }

  function isEligibleSlot(date: Date, time: string) {
    const slot = new Date(`${dateKey(date)}T${time}:00.000Z`);
    return slot.getTime() >= Date.now() + 48 * 60 * 60 * 1000;
  }

  function timesForDate(dateKeyValue: string) {
    if (!dateKeyValue) return [];
    const date = new Date(`${dateKeyValue}T00:00:00.000Z`);
    const weekday = date.getUTCDay();
    return data.availabilities
      .filter((availability) => availability.weekday === weekday)
      .map((availability) => availability.startTime)
      .filter((time, index, all) => all.indexOf(time) === index)
      .filter((time) => isEligibleSlot(date, time));
  }

  function selectDate(dateKeyValue: string) {
    setSelectedDate(dateKeyValue);
    setSelectedTime("");
  }

  async function confirmBooking() {
    if (!active || !selectedDate || !selectedTime) return;
    setBookingPending(true);
    setBookingState(initial);
    const result = await bookCoachingSession({ subscriptionId: active.id, date: selectedDate, startTime: selectedTime, endTime: selectedTime });
    setBookingPending(false);
    setBookingState(result);
    if (result.ok) {
      setToast({ visible: true, type: "success", message: "Coaching session booked successfully." });
      setSelectedDate("");
      setSelectedTime("");
      window.location.reload();
    } else {
      setToast({ visible: true, type: "error", message: result.error || "Booking failed." });
    }
  }

  return <main className="customer-coaching-page">
    <header className="customer-coaching-journey-hero"><div><p><Headphones size={14}/> COACHING</p><h1>Your Coaching Journey</h1><span>Book your sessions, manage your plan and achieve your goals.</span></div><div className="customer-coaching-journey-art"><img src="/online-coaching.png" alt=""/></div></header>

    {latest && latest.status !== "ACTIVE" && <section className={`customer-subscription-status is-${latest.status.toLowerCase()}`}><span>{latest.status === "PENDING" ? <Clock3 size={20}/> : <X size={20}/>}</span><div><strong>{latest.status === "PENDING" ? "Subscription Pending Confirmation" : "Payment Verification Unsuccessful"}</strong><p>{latest.status === "PENDING" ? "Your subscription request has been submitted successfully. Our administration team will verify your payment and activate your subscription shortly." : latest.paymentReference?.replace("REJECTED: ", "") || "Your payment verification was unsuccessful."}</p></div></section>}

    {active && <section className="customer-coaching-summary"><div className="customer-coaching-summary-plan"><span className="customer-coaching-crown"><Crown size={18}/></span><div><strong>{active.plan.name}</strong><small>{active.status}</small></div></div><div className="customer-coaching-summary-stat"><strong>{active.usedSessions} / {active.totalSessions}</strong><span>sessions used</span></div><div className="customer-coaching-summary-progress"><div><strong>{active.remainingSessions} remaining</strong></div><div className="customer-progress"><span style={{ width: `${active.totalSessions ? (active.remainingSessions / active.totalSessions) * 100 : 0}%` }}/></div></div><div className="customer-coaching-summary-renewal"><CalendarDays size={18}/><div><strong>Next renewal</strong><small>{active.endDate ? new Date(active.endDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "Not scheduled"}</small></div></div></section>}

    <section className="customer-coaching-redesign-layout">
      <aside className="customer-coaching-plans-panel"><header><span><Crown size={17}/></span><div><p>COACHING PLANS</p><h2>Choose your plan</h2></div></header>{data.plans.map((plan) => <article className={`customer-coaching-plan-card ${plan.id === highlightedPlanId ? "is-current" : ""}`} key={plan.id}><div className="customer-coaching-plan-heading"><span>{plan.isFeatured ? <Crown size={16}/> : <Star size={16}/>}</span><div><h3>{plan.name}</h3><small>{plan.monthlySessionCredits} sessions per month</small></div>{plan.id === highlightedPlanId ? <b className="customer-coaching-current-badge">Current Plan</b> : plan.id === previewPlanId ? <b className="customer-coaching-preview-badge">Preview</b> : null}</div><div className="customer-coaching-plan-price"><strong>${plan.price.toFixed(2)}</strong><span>/ month</span></div><ul><li><CheckCircle2 size={13}/>{plan.sessionsPerWeek} coaching session{plan.sessionsPerWeek === 1 ? "" : "s"} per week</li><li><CheckCircle2 size={13}/>{plan.description || "Personalized coaching guidance"}</li><li><CheckCircle2 size={13}/>Access to private coaching</li></ul><button type="button" disabled={plan.id === highlightedPlanId} onClick={() => openPayment(plan.id)}>{plan.id === highlightedPlanId ? "Current Plan" : "Choose Plan"}</button></article>)}</aside>

      <section className="customer-coaching-booking-panel">
        <header><span><CalendarDays size={18}/></span><div><p>SESSION BOOKING</p><h2>Book Your Coaching Session</h2><small>Select a date and time for your coaching session.</small></div></header>
        {!active ? <div className="customer-coaching-booking-empty"><LockKeyhole size={24}/><strong>Booking unavailable</strong><p>{currentSubscription?.status === "PENDING" ? "Your plan request is awaiting administrator approval." : "Choose and activate a coaching plan before booking."}</p></div> : <><div className="customer-coaching-48-note"><Clock3 size={14}/><span>Book at least 48 hours in advance.</span></div><div className="customer-coaching-booking-grid"><div className="customer-coaching-calendar"><div className="customer-coaching-calendar-head"><button type="button" aria-label="Previous month" onClick={() => setCalendarMonth((current) => new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() - 1, 1)))}><ChevronLeft size={16}/></button><strong>{monthLabel}</strong><button type="button" aria-label="Next month" onClick={() => setCalendarMonth((current) => new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + 1, 1)))}><ChevronRight size={16}/></button></div><div className="customer-coaching-weekdays">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((day) => <span key={day}>{day}</span>)}</div><div className="customer-coaching-days">{calendarCells.map((date, index) => {if (!date) return <span key={`blank-${index}`}/>;const key = dateKey(date);const weekday = date.getUTCDay();const today = new Date();today.setUTCHours(0, 0, 0, 0);const past = date.getTime() < today.getTime();const available = data.availabilities.some((slot) => slot.weekday === weekday);const eligible = data.availabilities.filter((slot) => slot.weekday === weekday).some((slot) => isEligibleSlot(date, slot.startTime));const enabled = available && eligible;const stateClass = selectedDate === key ? "is-selected" : past ? "is-past" : enabled ? "is-available" : "is-unavailable";return <button type="button" key={key} disabled={!enabled} className={stateClass} aria-label={past ? `${date.getUTCDate()}, past date` : enabled ? `${date.getUTCDate()}, available` : `${date.getUTCDate()}, unavailable`} onClick={() => selectDate(key)}><span>{date.getUTCDate()}</span>{past && <X className="customer-coaching-past-x" size={12}/>}</button>;})}</div><div className="customer-coaching-calendar-legend"><span><i className="is-available"/>Available</span><span><i className="is-unavailable"/>Unavailable</span><span><i className="is-past"><X size={9}/></i>Past date</span></div></div><div className="customer-coaching-times"><div><strong>Available Times</strong><small>{selectedDate ? new Date(`${selectedDate}T00:00:00.000Z`).toLocaleDateString("en-US", { weekday:"short", month:"short", day:"numeric", timeZone:"UTC" }) : "Select a date"}</small></div>{selectedDate ? <div className="customer-coaching-time-grid">{timesForDate(selectedDate).map((time) => {const booked = data.bookedSessions?.some((session) => session.date === selectedDate && session.startTime === time);return <button type="button" key={time} disabled={booked} className={selectedTime === time ? "is-selected" : ""} onClick={() => setSelectedTime(time)}>{time}</button>;})}{timesForDate(selectedDate).length === 0 && <p>No times available for this date.</p>}</div> : <p className="customer-coaching-times-empty">Choose an available date.</p>}</div></div><div className="customer-coaching-booking-summary"><div><span>Selected date</span><strong>{selectedDate ? new Date(`${selectedDate}T00:00:00.000Z`).toLocaleDateString("en-US", { month:"short", day:"numeric", year:"numeric", timeZone:"UTC" }) : "Not selected"}</strong></div><div><span>Selected time</span><strong>{selectedTime || "Not selected"}</strong></div><div><span>Active plan</span><strong>{active.plan.name}</strong></div><div><span>After booking</span><strong>{Math.max(0, active.remainingSessions - (scheduleReady ? 1 : 0))} credits remaining</strong></div></div><button type="button" className="customer-coaching-confirm-booking" disabled={!scheduleReady || bookingPending} onClick={() => void confirmBooking()}>{bookingPending ? "Booking..." : <><CalendarDays size={16}/>Confirm Booking</>}</button>{bookingState.error && <p className="coaching-error">{bookingState.error}</p>}</>}
      </section>
    </section>

    <div className="customer-coaching-layout">
      <aside className="customer-plan-list"><p>CHOOSE YOUR PLAN</p>{data.plans.map((plan) => <article className={`customer-plan-card ${plan.id === highlightedPlanId ? "is-selected" : ""}`} key={plan.id}><header>{plan.isFeatured ? <Crown size={17}/> : <Star size={17}/>}<div><strong>{plan.name}</strong><small>{plan.monthlySessionCredits} sessions per month · {plan.sessionsPerWeek} per week</small></div>{plan.isFeatured && <CheckCircle2 size={17} className="customer-plan-check"/>}</header><div className="customer-plan-price"><strong>${plan.price.toFixed(2)}</strong><span>/month</span></div><ul><li><CheckCircle2 size={14}/>{plan.sessionsPerWeek} coaching session{plan.sessionsPerWeek === 1 ? "" : "s"} per week</li><li><CheckCircle2 size={14}/>{plan.description || "Personalized coaching guidance"}</li><li><LockKeyhole size={14}/>Access to private coaching</li></ul><button type="button" className={currentPlanId === plan.id ? "is-current" : ""} disabled={currentPlanId === plan.id} onClick={() => openPayment(plan.id)}>{currentPlanId === plan.id ? "Current Plan" : "Select Plan"}</button></article>)}{!data.plans.length && <p className="coaching-empty">No coaching plans are available.</p>}</aside>

      <section className="customer-scheduler"><header><span><CalendarDays size={18}/></span><div><p>WEEKLY SCHEDULE</p><h2>Choose Your Coaching Availability</h2><small>{active ? `Select ${requiredSessions} days per week for your coaching sessions (${active.plan.monthlySessionCredits} sessions per month).` : "Select a plan and wait for administrator approval before scheduling."}</small></div></header>
        {active ? <><div className="customer-scheduler-grid">{Array.from({ length: requiredSessions }, (_, index) => <div className="customer-schedule-choice" key={index}><strong><b>{index + 1}</b>{index === 0 ? "First Day" : index === 1 ? "Second Day" : `Session ${index + 1}`}</strong><label><CalendarDays size={16}/><select value={selections[index]?.weekday ?? -1} onChange={(event) => updateSelection(index, { weekday: Number(event.target.value), startTime: "" })}><option value={-1}>Select a day</option>{[1,2,3,4,5,6,0].filter((weekday) => data.availabilities.some((availability) => availability.weekday === weekday)).map((weekday) => <option value={weekday} key={weekday} disabled={selections.some((selection, selectionIndex) => selectionIndex !== index && selection.weekday === weekday)}>{weekdays[weekday]}</option>)}</select></label><label><Clock3 size={16}/><select value={selections[index]?.startTime ?? ""} disabled={(selections[index]?.weekday ?? -1) < 0} onChange={(event) => updateSelection(index, { startTime: event.target.value })}><option value="">Select a time</option>{data.availabilities.filter((availability) => availability.weekday === selections[index]?.weekday).map((availability) => <option value={availability.startTime} key={availability.id}>{availability.startTime}</option>)}</select></label></div>)}</div><p className="customer-scheduler-note"><CheckCircle2 size={14}/>Sessions are subject to coach availability and must be booked at least 48 hours in advance.</p><form action={confirmSchedule}><input type="hidden" name="subscriptionId" value={active.id}/><button type="submit" className="customer-confirm-button" disabled={!scheduleReady}>{scheduleState.ok ? <><CheckCircle2 size={18}/>Schedule Confirmed</> : <>Confirm My Schedule</>}</button>{scheduleState.error && <p className="coaching-error">{scheduleState.error}</p>}</form></> : <div className="customer-scheduler-empty"><LockKeyhole size={25}/><strong>Scheduling unavailable</strong><p>{latest?.status === "PENDING" ? "Your payment is awaiting administrator approval." : "Choose a plan and submit payment to unlock scheduling."}</p></div>}

        {active && upcoming.length > 0 && <div className="customer-upcoming"><h3>Upcoming Sessions</h3>{upcoming.slice(0, 6).map((session) => <article key={session.id}><span><CalendarDays size={16}/></span><div><strong>{new Date(session.date).toLocaleDateString()}</strong><small>{session.startTime} · {session.status}</small></div><button type="button" onClick={() => void cancelCoachingSession(session.id)}><RotateCcw size={13}/>Cancel</button></article>)}</div>}
      </section>
    </div>

    <section className="customer-coaching-upcoming"><header><div><p>COACHING CALENDAR</p><h2>Your Upcoming Sessions</h2></div></header>{upcoming.length ? <div className="customer-coaching-upcoming-list">{upcoming.map((session) => <article key={session.id}><div className="customer-coaching-upcoming-date"><strong>{new Date(session.date).toLocaleDateString("en-US", { weekday:"short", timeZone:"UTC" })}</strong><span>{new Date(session.date).toLocaleDateString("en-US", { month:"short", day:"numeric", year:"numeric", timeZone:"UTC" })}</span></div><div><Clock3 size={16}/><strong>{session.startTime}</strong><small>{session.status}</small></div><div><span>Coaching type</span><strong>Online Coaching</strong></div><div><span>Plan</span><strong>{active?.plan.name}</strong></div><footer><button type="button" onClick={() => void cancelCoachingSession(session.id)}><X size={14}/>Cancel</button></footer></article>)}</div> : <div className="customer-coaching-upcoming-empty"><CalendarDays size={28}/><strong>No upcoming sessions</strong><p>Choose an available date and time to schedule your next coaching session.</p></div>}</section>

    <dialog id="customer-payment-dialog" className="customer-payment-dialog" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}><form action={submit} className="customer-payment-panel"><header><div><p>MANUAL PAYMENT</p><h2>{selectedPlan?.name}</h2></div><button type="button" aria-label="Close" onClick={() => (document.getElementById("customer-payment-dialog") as HTMLDialogElement)?.close()}><X size={18}/></button></header>{selectedPlan && <div className="customer-payment-summary"><div><span>Price</span><strong>${selectedPlan.price.toFixed(2)} / month</strong></div><div><span>Weekly sessions</span><strong>{selectedPlan.sessionsPerWeek}</strong></div><div><span>Monthly credits</span><strong>{selectedPlan.monthlySessionCredits}</strong></div></div>}<div className="customer-whatsapp-instructions"><MessageCircle size={22}/><div><strong>Make the payment manually</strong><p>Send the selected plan and your payment invoice or confirmation to our team on WhatsApp. Your subscription will become active only after administrator verification.</p></div></div><input type="hidden" name="planId" value={previewPlanId}/>{submitState.error && <p className="coaching-error">{submitState.error}</p>}{submitState.ok && <p className="customer-upload-success"><CheckCircle2 size={15}/>Payment request created. Send your invoice to WhatsApp so our team can verify it.</p>}<footer><button type="button" onClick={() => (document.getElementById("customer-payment-dialog") as HTMLDialogElement)?.close()}>Cancel</button>{selectedPlan && <a className="customer-whatsapp-link" href={`${data.whatsappUrl || "https://wa.me/"}${data.whatsappUrl?.includes("?") ? "&" : "?"}text=${encodeURIComponent(`Hello, I want to subscribe to ${selectedPlan.name} for $${selectedPlan.price.toFixed(2)} per month. I will send my payment invoice for verification.`)}`} target="_blank" rel="noreferrer"><MessageCircle size={15}/>Open WhatsApp</a>}<button type="submit" disabled={submitPending}>{submitPending ? <><span className="customer-request-spinner"/>Sending...</> : "Send Request"}</button></footer></form></dialog>
    <div className={`customer-coaching-toast ${toast.visible ? "is-visible" : ""} is-${toast.type}`} role="status" aria-live="polite"><span className="customer-coaching-toast-icon">{toast.type === "success" ? <CheckCircle2 size={18}/> : <X size={18}/>}</span><div><strong>{toast.type === "success" ? "Request sent" : "Request failed"}</strong><p>{toast.message}</p></div><button type="button" aria-label="Close notification" onClick={() => setToast((current) => ({ ...current, visible: false }))}><X size={14}/></button><i/></div>
  </main>;
}

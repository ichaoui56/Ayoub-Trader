"use client";

import "../coaching.css";
import { useActionState, useState } from "react";
import { CalendarDays, CheckCircle2, Clock3, Headphones, LockKeyhole, RotateCcw } from "lucide-react";
import { bookCoachingSession, cancelCoachingSession, submitCoachingSubscription } from "../server/coaching-actions";
import type { getCustomerCoachingData } from "../server/coaching-queries";

type CoachingData = Awaited<ReturnType<typeof getCustomerCoachingData>>;

type State = { ok: boolean; error?: string; errors?: Record<string, string[]> };
const initial: State = { ok: false };

export default function CoachingCustomerPage({ data }: { data: CoachingData }) {
  const [selectedPlan, setSelectedPlan] = useState(data.plans[0]?.id ?? "");
  const [proofUrl, setProofUrl] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [submitState, submit] = useActionState(async (_: State, formData: FormData) => submitCoachingSubscription({
    planId: String(formData.get("planId") ?? ""),
    paymentProof: proofUrl,
    paymentReference: String(formData.get("paymentReference") ?? ""),
  }), initial);
  const [bookingState, book] = useActionState(async (_: State, formData: FormData) => bookCoachingSession({
    subscriptionId: String(formData.get("subscriptionId") ?? ""),
    date: String(formData.get("date") ?? ""),
    startTime: String(formData.get("startTime") ?? ""),
    endTime: String(formData.get("endTime") ?? ""),
    notes: String(formData.get("notes") ?? ""),
  }), initial);

  async function uploadProof(file: File | undefined) {
    if (!file) return;
    setUploadError("");
    const form = new FormData();
    form.set("file", file);
    const response = await fetch("/api/files", { method: "POST", body: form });
    const result = await response.json();
    if (!response.ok) { setUploadError(typeof result?.error === "string" ? result.error : "Upload failed."); return; }
    setProofUrl(typeof result === "string" ? result : "");
  }

  const active = data.subscriptions.find((subscription) => subscription.status === "ACTIVE" && subscription.endDate && new Date(subscription.endDate) > new Date());

  return (
    <main className="coaching-page">
      <header className="coaching-hero"><div><p className="coaching-eyebrow"><Headphones size={14} /> Professional Coaching</p><h1>Online coaching plans</h1><p>Choose a plan, submit payment proof, and book focused one-to-one sessions.</p></div><span className="coaching-hero-mark"><Headphones size={28} /></span></header>

      {active && <section className="coaching-active-panel"><div><p className="coaching-eyebrow"><CheckCircle2 size={14} /> Current subscription</p><h2>{active.plan.name}</h2><p>{active.status} · {active.remainingSessions} of {active.totalSessions} credits remaining</p></div><div className="coaching-active-dates"><span>Expires<strong>{new Date(active.endDate!).toLocaleDateString()}</strong></span><span>Used<strong>{active.usedSessions}</strong></span></div></section>}

      <section className="coaching-section"><div className="coaching-section-head"><div><p className="coaching-eyebrow">Choose your level</p><h2>Coaching plans</h2></div></div><div className="coaching-plan-grid">
        {data.plans.map((plan) => <article className={`coaching-plan-card ${plan.isFeatured ? "is-featured" : ""}`} key={plan.id}><div className="coaching-plan-top">{plan.isFeatured && <span>Featured</span>}<h3>{plan.name}</h3><p>{plan.description || "Personal coaching subscription."}</p></div><div className="coaching-plan-price"><strong>${plan.price.toFixed(2)}</strong><small>/ month</small></div><ul><li><CalendarDays size={16} />{plan.monthlySessionCredits} monthly credits</li><li><Clock3 size={16} />{plan.sessionsPerWeek} sessions per week</li><li><LockKeyhole size={16} />Private coaching room access</li></ul><button type="button" className="coaching-primary" onClick={() => setSelectedPlan(plan.id)}>Select plan</button></article>)}
        {!data.plans.length && <p className="coaching-empty">No coaching plans are available.</p>}
      </div></section>

      {selectedPlan && <section className="coaching-section"><div className="coaching-section-head"><div><p className="coaching-eyebrow">Subscription</p><h2>Submit payment</h2></div></div><form className="coaching-form" action={submit}><input type="hidden" name="planId" value={selectedPlan} /><label>Selected plan<select value={selectedPlan} onChange={(event) => setSelectedPlan(event.target.value)}><option value="">Choose a plan</option>{data.plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name} - ${plan.price.toFixed(2)}</option>)}</select></label><label>Payment reference<input name="paymentReference" placeholder="Transaction or transfer reference" /></label><label>Payment proof<input type="file" accept="image/*,.pdf" onChange={(event) => void uploadProof(event.target.files?.[0])} /></label>{proofUrl && <p className="coaching-success"><CheckCircle2 size={15} /> Payment proof uploaded</p>}<button className="coaching-primary" type="submit" disabled={!proofUrl}>Submit for review</button>{uploadError && <p className="coaching-error">{uploadError}</p>}{submitState.error && <p className="coaching-error">{submitState.error}</p>}{submitState.ok && <p className="coaching-success"><CheckCircle2 size={15} /> Payment submitted for review</p>}</form></section>}

      {active && <section className="coaching-section"><div className="coaching-section-head"><div><p className="coaching-eyebrow">Booking</p><h2>Book a coaching session</h2></div></div><form className="coaching-form" action={book}><input type="hidden" name="subscriptionId" value={active.id} /><div className="coaching-form-grid"><label>Date<input name="date" type="date" min={new Date().toISOString().slice(0, 10)} required /></label><label>Start time<select name="startTime" required onChange={(event) => { const end = event.currentTarget.form?.querySelector<HTMLInputElement>("input[name='endTime']"); if (end) end.value = event.currentTarget.value; }}><option value="">Choose an available time</option>{data.availabilities.map((availability) => <option key={availability.id} value={availability.startTime}>{["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][availability.weekday]} · {availability.startTime}</option>)}</select></label><input name="endTime" type="hidden" /></div><label>Notes<textarea name="notes" placeholder="What would you like to cover?" /></label><p className="coaching-note">Available ranges are listed as: day 0 (Sunday) through day 6 (Saturday), in Africa/Casablanca time.</p><button className="coaching-primary" type="submit">Book session</button>{bookingState.error && <p className="coaching-error">{bookingState.error}</p>}{bookingState.ok && <p className="coaching-success"><CheckCircle2 size={15} /> Session booked</p>}</form></section>}

      <section className="coaching-section"><div className="coaching-section-head"><div><p className="coaching-eyebrow">History</p><h2>Subscriptions and sessions</h2></div></div><div className="coaching-history"><div><h3>Subscriptions</h3>{data.subscriptions.map((subscription) => <article key={subscription.id}><div><strong>{subscription.plan.name}</strong><span>{subscription.status}</span></div><small>Payment: {subscription.paymentStatus}</small>{subscription.paymentReference?.startsWith("REJECTED:") && <p className="coaching-error">{subscription.paymentReference}</p>}{subscription.endDate && <small>Expires {new Date(subscription.endDate).toLocaleDateString()}</small>}</article>)}{!data.subscriptions.length && <p className="coaching-empty">No subscription history.</p>}</div><div><h3>Sessions</h3>{active?.sessions.map((session) => <article key={session.id}><div><strong>{new Date(session.date).toLocaleDateString()} · {session.startTime}</strong><span>{session.status}</span></div>{session.status === "SCHEDULED" && <button className="coaching-secondary" type="button" onClick={() => void cancelCoachingSession(session.id)}><RotateCcw size={14} /> Cancel</button>}</article>)}{(!active?.sessions.length) && <p className="coaching-empty">No booked sessions.</p>}</div></div></section>
    </main>
  );
}

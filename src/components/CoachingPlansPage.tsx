"use client";

import "../coaching-admin.css";
import "../coaching-plans.css";
import Link from "next/link";
import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, Crown, Edit3, Headphones, Plus, Search, Trash2, Users, X } from "lucide-react";
import { deleteCoachingPlan, saveCoachingPlan, toggleCoachingPlan } from "../server/coaching-actions";
import type { CoachingActionResult } from "../server/coaching-actions";
import type { getAdminCoachingData } from "../server/coaching-queries";

type Plan = Awaited<ReturnType<typeof getAdminCoachingData>>["plans"][number];
type Filter = "all" | "active" | "inactive";
const initialState: CoachingActionResult = { ok: false };

export default function CoachingPlansPage({ plans }: { plans: Plan[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [monthlyCredits, setMonthlyCredits] = useState(4);
  const [pendingPlanId, setPendingPlanId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [saveState, savePlanAction, savePending] = useActionState(async (_: CoachingActionResult, formData: FormData) => {
    const result = await saveCoachingPlan(String(formData.get("planId") ?? "") || null, {
      name: String(formData.get("name") ?? ""),
      description: String(formData.get("description") ?? ""),
      price: String(formData.get("price") ?? ""),
      sessionsPerWeek: String(formData.get("sessionsPerWeek") ?? ""),
      monthlySessionCredits: String(formData.get("monthlySessionCredits") ?? ""),
      isActive: formData.get("isActive") === "on",
      isFeatured: formData.get("isFeatured") === "on",
    });
    if (result.ok) {
      (document.getElementById("coaching-directory-plan-dialog") as HTMLDialogElement | null)?.close();
      setNotice({ type: "success", message: editingPlan ? "Plan updated." : "Plan created." });
      router.refresh();
    }
    return result;
  }, initialState);

  const normalizedSearch = search.trim().toLowerCase();
  const visiblePlans = plans.filter((plan) => {
    const matchesSearch = !normalizedSearch || `${plan.name} ${plan.description}`.toLowerCase().includes(normalizedSearch);
    const matchesFilter = filter === "all" || (filter === "active" ? plan.isActive : !plan.isActive);
    return matchesSearch && matchesFilter;
  });
  const activeCount = plans.filter((plan) => plan.isActive).length;
  const featuredCount = plans.filter((plan) => plan.isFeatured).length;
  const subscriberCount = plans.reduce((total, plan) => total + plan.subscribers, 0);
  const saveError = saveState.error ?? Object.values(saveState.errors ?? {}).flat()[0];

  function openPlan(plan: Plan | null = null) {
    setEditingPlan(plan);
    setMonthlyCredits(plan ? plan.sessionsPerWeek * 4 : 4);
    setNotice(null);
    (document.getElementById("coaching-directory-plan-dialog") as HTMLDialogElement | null)?.showModal();
  }

  function updateSessionsPerWeek(value: string) {
    const sessions = Math.min(7, Math.max(1, Number.parseInt(value, 10) || 1));
    setMonthlyCredits(sessions * 4);
  }

  async function runPlanAction(id: string, action: () => Promise<CoachingActionResult>, successMessage: string) {
    setPendingPlanId(id);
    setNotice(null);
    try {
      const result = await action();
      if (result.ok) {
        setNotice({ type: "success", message: successMessage });
        router.refresh();
      } else {
        setNotice({ type: "error", message: result.error || "The plan could not be updated." });
      }
    } catch (error) {
      setNotice({ type: "error", message: error instanceof Error ? error.message : "The plan could not be updated." });
    } finally {
      setPendingPlanId(null);
    }
  }

  function removePlan(plan: Plan) {
    if (!window.confirm(`Delete ${plan.name}? This cannot be undone.`)) return;
    void runPlanAction(plan.id, () => deleteCoachingPlan(plan.id), `${plan.name} deleted.`);
  }

  return <main className="coaching-plans-page">
    <header className="coaching-plans-hero">
      <div className="coaching-plans-hero-copy">
        <Link href="/dashboard/coaching" className="coaching-plans-back"><ArrowLeft size={14}/>Coaching workspace</Link>
        <p><Headphones size={14}/>PLAN MANAGEMENT</p>
        <h1>Coaching Plans</h1>
        <span>Review pricing, session allowances, and availability across your coaching offers.</span>
      </div>
      <button type="button" className="coaching-plans-create" onClick={() => openPlan()}><Plus size={16}/>New plan</button>
      <div className="coaching-plans-hero-visual" aria-hidden="true"><img src="/online-coaching.png" alt=""/></div>
    </header>

    <section className="coaching-plans-summary" aria-label="Plan totals">
      <div><span className="coaching-plans-summary-icon"><Headphones size={17}/></span><p>Total plans</p><strong>{plans.length}</strong></div>
      <div><span className="coaching-plans-summary-icon is-active"><CheckCircle2 size={17}/></span><p>Active plans</p><strong>{activeCount}</strong></div>
      <div><span className="coaching-plans-summary-icon is-featured"><Crown size={17}/></span><p>Featured</p><strong>{featuredCount}</strong></div>
      <div><span className="coaching-plans-summary-icon is-subscribers"><Users size={17}/></span><p>Plan subscribers</p><strong>{subscriberCount}</strong></div>
    </section>

    <section className="coaching-plans-directory" aria-labelledby="coaching-plans-heading">
      <header className="coaching-plans-directory-head">
        <div><p>PLAN CATALOG</p><h2 id="coaching-plans-heading">All plans <span>{visiblePlans.length} of {plans.length}</span></h2></div>
        <div className="coaching-plans-controls">
          <label className="coaching-plans-search"><Search size={15}/><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search plans" aria-label="Search plans"/></label>
          <div className="coaching-plans-filter" role="group" aria-label="Filter plans">
            {(["all", "active", "inactive"] as const).map((value) => <button type="button" key={value} className={filter === value ? "is-selected" : ""} aria-pressed={filter === value} onClick={() => setFilter(value)}>{value[0].toUpperCase() + value.slice(1)}</button>)}
          </div>
        </div>
      </header>

      {notice && <p className={`coaching-plans-notice is-${notice.type}`} role="status">{notice.type === "success" ? <CheckCircle2 size={15}/> : <X size={15}/>}<span>{notice.message}</span><button type="button" aria-label="Dismiss notification" onClick={() => setNotice(null)}><X size={14}/></button></p>}

      {visiblePlans.length ? <div className="coaching-plans-grid">{visiblePlans.map((plan) => <article className={`coaching-directory-card ${plan.isFeatured ? "is-featured" : ""}`} key={plan.id}>
        <header><div className="coaching-directory-badges"><span className={plan.isActive ? "is-active" : "is-inactive"}>{plan.isActive ? "Active" : "Inactive"}</span>{plan.isFeatured && <span className="is-featured"><Crown size={11}/>Featured</span>}</div><strong className="coaching-directory-price"><span>${plan.price.toFixed(2)}</span><small>/ month</small></strong></header>
        <h3>{plan.name}</h3>
        <p className="coaching-directory-description">{plan.description || "Personalized coaching guidance tailored to your goals."}</p>
        <dl><div><dt><CalendarDays size={14}/>Weekly sessions</dt><dd>{plan.sessionsPerWeek}</dd></div><div><dt><CheckCircle2 size={14}/>Monthly credits</dt><dd>{plan.monthlySessionCredits}</dd></div><div><dt><Users size={14}/>Subscribers</dt><dd>{plan.subscribers}</dd></div></dl>
        <footer><button type="button" className="coaching-directory-edit" onClick={() => openPlan(plan)}><Edit3 size={14}/>Edit plan</button><button type="button" disabled={pendingPlanId === plan.id} onClick={() => void runPlanAction(plan.id, () => toggleCoachingPlan(plan.id, !plan.isActive), plan.isActive ? "Plan deactivated." : "Plan activated.")}>{pendingPlanId === plan.id ? "Saving..." : plan.isActive ? "Deactivate" : "Activate"}</button><button type="button" className="coaching-directory-delete" disabled={pendingPlanId === plan.id} aria-label={`Delete ${plan.name}`} onClick={() => removePlan(plan)}><Trash2 size={14}/></button></footer>
      </article>)}</div> : <div className="coaching-plans-empty"><span><Search size={20}/></span><strong>{plans.length ? "No plans match these filters" : "No coaching plans yet"}</strong><p>{plans.length ? "Try another search or status filter." : "Create your first plan to start building your coaching catalog."}</p>{!plans.length && <button type="button" className="coaching-admin-primary" onClick={() => openPlan()}><Plus size={15}/>Create a plan</button>}</div>}
    </section>

    <dialog id="coaching-directory-plan-dialog" className="coaching-dialog" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <form key={editingPlan?.id ?? "new-plan"} action={savePlanAction} className="coaching-dialog-panel coaching-directory-form">
        <header><div><p>{editingPlan ? "PLAN DETAILS" : "NEW COACHING PLAN"}</p><h2>{editingPlan ? `Edit ${editingPlan.name}` : "Create a plan"}</h2></div><button type="button" aria-label="Close" onClick={() => (document.getElementById("coaching-directory-plan-dialog") as HTMLDialogElement | null)?.close()}><X size={18}/></button></header>
        <input type="hidden" name="planId" value={editingPlan?.id ?? ""}/>
        <div className="coaching-dialog-grid"><label>Plan name<input name="name" defaultValue={editingPlan?.name ?? ""} required/></label><label>Price (USD)<input name="price" type="number" min="1" step="0.01" defaultValue={editingPlan?.price ?? ""} required/></label><label>Sessions per week<input name="sessionsPerWeek" type="number" min="1" max="7" defaultValue={editingPlan?.sessionsPerWeek ?? 1} onInput={(event) => updateSessionsPerWeek(event.currentTarget.value)} required/></label><label>Monthly credits<input name="monthlySessionCredits" type="number" min="1" max="100" value={monthlyCredits} readOnly required/><small>{monthlyCredits / 4} session(s) per week x 4 weeks</small></label></div>
        <label>Description<textarea name="description" defaultValue={editingPlan?.description ?? ""}/></label>
        <div className="coaching-dialog-checks"><label><input type="checkbox" name="isActive" defaultChecked={editingPlan?.isActive ?? true}/>Active plan</label><label><input type="checkbox" name="isFeatured" defaultChecked={editingPlan?.isFeatured ?? false}/>Featured</label></div>
        {saveError && <p className="coaching-error" role="alert">{saveError}</p>}
        <footer><button type="button" className="coaching-admin-secondary" onClick={() => (document.getElementById("coaching-directory-plan-dialog") as HTMLDialogElement | null)?.close()}>Cancel</button><button type="submit" className="coaching-admin-primary" disabled={savePending}>{savePending ? "Saving..." : editingPlan ? "Save changes" : "Create plan"}<ArrowRight size={14}/></button></footer>
      </form>
    </dialog>
  </main>;
}
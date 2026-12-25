"use client";

import "../coaching-admin.css";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CalendarDays, CheckCircle2, Clock3, Grid2X2, LayoutList, MoreHorizontal, Plus, Search, UserRound, Users, X } from "lucide-react";
import { approveCoachingSubscription, rejectCoachingSubscription } from "../server/coaching-actions";
import type { getAdminCoachingData } from "../server/coaching-queries";

type CoachingData = Awaited<ReturnType<typeof getAdminCoachingData>>;

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

export default function CoachingSubscriptionsPage({ data }: { data: CoachingData }) {
  const [search, setSearch] = useState("");
  const [plan, setPlan] = useState("all");
  const [status, setStatus] = useState("all");
  const [payment, setPayment] = useState("all");
  const [sort, setSort] = useState("newest");
  const [view, setView] = useState<"cards" | "table">("cards");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<CoachingData["subscriptions"][number] | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const pageSize = 6;
  const now = new Date();

  const stats = {
    total: data.subscriptions.length,
    active: data.subscriptions.filter((item) => item.status === "ACTIVE" && (!item.endDate || new Date(item.endDate) > now)).length,
    pending: data.subscriptions.filter((item) => item.status === "PENDING").length,
    expired: data.subscriptions.filter((item) => item.status === "EXPIRED" || (item.status === "ACTIVE" && item.endDate && new Date(item.endDate) <= now)).length,
    cancelled: data.subscriptions.filter((item) => item.status === "REJECTED" || item.status === "CANCELLED").length,
  };

  const subscriptions = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    const filtered = data.subscriptions.filter((item) => {
      const matchesSearch = !normalized || [item.customer.name, item.customer.email, item.customer.phone, item.customer.username].some((value) => value?.toLowerCase().includes(normalized));
      return matchesSearch && (plan === "all" || item.plan.id === plan) && (status === "all" || item.status === status) && (payment === "all" || item.paymentStatus === payment);
    });
    return [...filtered].sort((a, b) => {
      if (sort === "oldest") return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      if (sort === "highest") return b.price - a.price;
      if (sort === "lowest") return a.price - b.price;
      if (sort === "credits") return b.remainingSessions - a.remainingSessions;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [data.subscriptions, search, plan, status, payment, sort]);

  const pageCount = Math.max(1, Math.ceil(subscriptions.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const visible = subscriptions.slice((safePage - 1) * pageSize, safePage * pageSize);
  const start = subscriptions.length ? (safePage - 1) * pageSize + 1 : 0;
  const end = Math.min(safePage * pageSize, subscriptions.length);

  const kpis = [
    { label: "Total Subscribers", value: stats.total, detail: "Subscriber records", Icon: Users, tone: "green" },
    { label: "Active Subscriptions", value: stats.active, detail: "Currently running", Icon: CheckCircle2, tone: "blue" },
    { label: "Pending Subscriptions", value: stats.pending, detail: "Awaiting review", Icon: Clock3, tone: "amber" },
    { label: "Expired Subscriptions", value: stats.expired, detail: "No longer active", Icon: CalendarDays, tone: "violet" },
    { label: "Cancelled Subscriptions", value: stats.cancelled, detail: "Cancelled or rejected", Icon: X, tone: "mint" },
  ];

  function openDetails(item: CoachingData["subscriptions"][number]) {
    setSelected(item);
    setRejectReason("");
    (document.getElementById("subscription-details-dialog") as HTMLDialogElement | null)?.showModal();
  }

  return <main className="subscriptions-dashboard">
    <header className="subscriptions-hero">
      <div><p>SUBSCRIPTIONS WORKSPACE</p><h1>Subscriptions</h1><span>Manage subscribers, plans, credits and payment status.</span></div>
      <div className="subscriptions-hero-actions">
        <Link className="subscriptions-hero-secondary" href="/dashboard/coaching/plans"><CalendarDays size={15}/>Manage Plans</Link>
        <button type="button" className="subscriptions-hero-primary" onClick={() => (document.getElementById("add-subscription-dialog") as HTMLDialogElement | null)?.showModal()}><Plus size={15}/>Add Subscription</button>
      </div>
      <div className="subscriptions-hero-visual" aria-hidden="true"><img src="/online-coaching.png" alt=""/></div>
    </header>

    <section className="subscriptions-kpis" aria-label="Subscription totals">{kpis.map(({ label, value, detail, Icon, tone }) => <article className={`subscriptions-kpi is-${tone}`} key={label}><span className="subscriptions-kpi-icon"><Icon size={20}/></span><div><span>{label}</span><strong>{value}</strong><small>{detail}</small></div></article>)}</section>

    <section className="subscriptions-directory">
      <header className="subscriptions-directory-head"><div><p>SUBSCRIBER DIRECTORY</p><h2>All Subscribers <span>{subscriptions.length} subscribers</span></h2></div><div className="subscriptions-view-toggle" aria-label="View type"><button type="button" className={view === "cards" ? "is-active" : ""} onClick={() => setView("cards")}><Grid2X2 size={14}/>Cards</button><button type="button" className={view === "table" ? "is-active" : ""} onClick={() => setView("table")}><LayoutList size={14}/>Table</button></div></header>

      <div className="subscriptions-filters"><label className="subscriptions-search"><Search size={15}/><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search name, email or phone..."/></label><select value={plan} onChange={(event) => { setPlan(event.target.value); setPage(1); }}><option value="all">All plans</option>{data.plans.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select><select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="all">All statuses</option>{["PENDING","ACTIVE","EXPIRED","REJECTED","CANCELLED"].map((item) => <option value={item} key={item}>{item}</option>)}</select><select value={payment} onChange={(event) => { setPayment(event.target.value); setPage(1); }}><option value="all">All payments</option>{["PENDING","APPROVED","REJECTED"].map((item) => <option value={item} key={item}>{item}</option>)}</select><select value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="highest">Highest price</option><option value="lowest">Lowest price</option><option value="credits">Credits remaining</option></select></div>

      {view === "cards" ? <div className="subscriptions-card-grid">{visible.map((item) => {
        const percent = item.totalSessions ? Math.round((item.remainingSessions / item.totalSessions) * 100) : 0;
        const tone = percent <= 25 ? "is-low" : percent <= 50 ? "is-warning" : "is-healthy";
        return <article className="subscriber-card" key={item.id}><header><span className="subscriber-avatar">{item.customer.profileImage ? <img src={item.customer.profileImage} alt=""/> : initials(item.customer.name || item.customer.username)}</span><div><strong>{item.customer.name || item.customer.username}</strong><small>{item.customer.email}</small>{item.customer.phone && <small>{item.customer.phone}</small>}</div><span className={`subscription-status status-${item.status.toLowerCase()}`}>{item.status}</span><button type="button" className="subscriber-menu" aria-label="Subscription actions" onClick={() => openDetails(item)}><MoreHorizontal size={16}/></button></header>
          <div className="subscriber-plan"><CalendarDays size={15}/><div><strong>{item.plan.name}</strong><span>${item.price.toFixed(2)} / month</span></div></div>
          <dl className="subscriber-dates"><div><dt>Started</dt><dd>{item.startDate ? new Date(item.startDate).toLocaleDateString() : "Not started"}</dd></div><div><dt>Renewal / expires</dt><dd>{item.endDate ? new Date(item.endDate).toLocaleDateString() : "No date"}</dd></div></dl>
          <div className="subscriber-payment"><span>Payment</span><strong>{item.paymentStatus}</strong>{item.paymentReference && <small>{item.paymentReference.startsWith("REJECTED:") ? "Rejected payment" : item.paymentReference}</small>}</div>
          <div className="subscriber-credits"><div><strong>{item.remainingSessions} / {item.totalSessions}</strong><span>credits remaining</span></div><small>{item.usedSessions} used</small></div><div className={`subscriber-progress ${tone}`}><span style={{ width: `${percent}%` }}/></div>
          <button type="button" className="subscriber-details" onClick={() => openDetails(item)}>View details <CalendarDays size={13}/></button>
        </article>;
      })}{subscriptions.length === 0 && <div className="subscriptions-empty"><UserRound size={30}/><strong>No subscribers found</strong><span>Adjust your filters or add a new subscription.</span><button type="button" onClick={() => (document.getElementById("add-subscription-dialog") as HTMLDialogElement | null)?.showModal()}><Plus size={15}/>Add Subscription</button></div>}</div> : <div className="subscriptions-table-wrap"><table><thead><tr><th>Customer</th><th>Email</th><th>Plan</th><th>Price</th><th>Billing Period</th><th>Available Credits</th><th>Used Credits</th><th>Payment</th><th>Subscription Start</th><th>Renewal / Expiration</th><th>Status</th><th>Actions</th></tr></thead><tbody>{visible.map((item) => <tr key={item.id}><td><span className="table-user">{item.customer.profileImage ? <img src={item.customer.profileImage} alt=""/> : <b>{initials(item.customer.name || item.customer.username)}</b>}<strong>{item.customer.name || item.customer.username}</strong></span></td><td>{item.customer.email}</td><td>{item.plan.name}</td><td>${item.price.toFixed(2)}</td><td>Monthly / 30 days</td><td><strong>{item.remainingSessions} / {item.totalSessions}</strong></td><td>{item.usedSessions}</td><td><span className={`payment-status payment-${item.paymentStatus.toLowerCase()}`}>{item.paymentStatus}</span></td><td>{item.startDate ? new Date(item.startDate).toLocaleDateString() : "Not started"}</td><td>{item.endDate ? new Date(item.endDate).toLocaleDateString() : "No date"}</td><td><span className={`subscription-status status-${item.status.toLowerCase()}`}>{item.status}</span></td><td><button type="button" className="table-action" onClick={() => openDetails(item)}>View</button></td></tr>)}</tbody></table>{subscriptions.length === 0 && <div className="subscriptions-empty"><UserRound size={30}/><strong>No subscribers found</strong><span>Adjust your filters or add a new subscription.</span></div>}</div>}

      {subscriptions.length > 0 && <footer className="subscriptions-pagination"><p>Showing {start}-{end} of {subscriptions.length} subscribers</p><div>{safePage > 1 && <button type="button" onClick={() => setPage(safePage - 1)}>Previous</button>}{Array.from({ length: Math.min(pageCount, 5) }, (_, index) => Math.max(1, Math.min(safePage - 2, pageCount - 4)) + index).map((number) => <button type="button" className={number === safePage ? "is-current" : ""} key={number} onClick={() => setPage(number)}>{number}</button>)}{safePage < pageCount && <button type="button" onClick={() => setPage(safePage + 1)}>Next</button>}</div></footer>}
    </section>

    <dialog id="subscription-details-dialog" className="coaching-dialog subscription-details-dialog" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}><section className="coaching-dialog-panel"><header><div><p>Subscription details</p><h2>{selected?.customer.name}</h2></div><button type="button" aria-label="Close" onClick={() => (document.getElementById("subscription-details-dialog") as HTMLDialogElement)?.close()}><X size={18}/></button></header>{selected && <div className="subscription-detail-content"><dl><div><dt>Customer email</dt><dd>{selected.customer.email || "Not provided"}</dd></div><div><dt>Phone</dt><dd>{selected.customer.phone || "Not provided"}</dd></div><div><dt>Coaching plan</dt><dd>{selected.plan.name}</dd></div><div><dt>Subscription status</dt><dd>{selected.status}</dd></div><div><dt>Payment status</dt><dd>{selected.paymentStatus}</dd></div><div><dt>Price</dt><dd>${selected.price.toFixed(2)} / month</dd></div><div><dt>Billing period</dt><dd>Monthly / 30 days</dd></div><div><dt>Start date</dt><dd>{selected.startDate ? new Date(selected.startDate).toLocaleDateString() : "Not started"}</dd></div><div><dt>Expiration / renewal</dt><dd>{selected.endDate ? new Date(selected.endDate).toLocaleDateString() : "No date"}</dd></div><div><dt>Credits</dt><dd>{selected.remainingSessions} remaining · {selected.usedSessions} used · {selected.totalSessions} total</dd></div><div><dt>Payment reference</dt><dd>{selected.paymentReference || "Not provided"}</dd></div><div><dt>Payment proof</dt><dd>{selected.paymentProof ? <a href={selected.paymentProof} target="_blank">Open proof</a> : "Not provided"}</dd></div></dl><section className="subscription-session-history"><header><div><p>COACHING HISTORY</p><h3>All sessions</h3></div><strong>{selected.sessions.length}</strong></header>{selected.sessions.length ? <div className="subscription-session-list">{selected.sessions.map((session) => <article key={session.id}><div><CalendarDays size={15}/><strong>{new Date(session.date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}</strong></div><time>{session.startTime} - {session.endTime}</time><span className={`session-history-status status-${session.status.toLowerCase()}`}>{session.status}</span>{session.meetingUrl && <a href={session.meetingUrl} target="_blank" rel="noreferrer">Meeting</a>}</article>)}</div> : <p className="subscription-session-empty">No coaching sessions have been booked yet.</p>}</section>{selected.status === "PENDING" && selected.paymentStatus === "PENDING" && <div className="subscription-review-actions"><input value={rejectReason} onChange={(event) => setRejectReason(event.target.value)} placeholder="Rejection reason"/><button type="button" className="coaching-admin-primary" onClick={() => void approveCoachingSubscription(selected.id)}>Approve</button><button type="button" className="coaching-admin-danger" onClick={() => void rejectCoachingSubscription(selected.id, { reason: rejectReason })}>Reject</button></div>}</div>}<footer><button type="button" className="coaching-admin-secondary" onClick={() => (document.getElementById("subscription-details-dialog") as HTMLDialogElement)?.close()}>Close</button></footer></section></dialog>

    <dialog id="add-subscription-dialog" className="coaching-dialog" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}><section className="coaching-dialog-panel"><header><div><p>Subscription workflow</p><h2>Add Subscription</h2></div><button type="button" aria-label="Close" onClick={() => (document.getElementById("add-subscription-dialog") as HTMLDialogElement)?.close()}><X size={18}/></button></header><div className="subscriptions-add-note"><CalendarDays size={24}/><p>Subscriptions are created by customers through the coaching payment workflow. Administrators review and approve the resulting payment here.</p></div><footer><Link className="coaching-admin-secondary" href="/dashboard/coaching">Manage Plans</Link><Link className="coaching-admin-primary" href="/app/coaching">Open Coaching Submission</Link></footer></section></dialog>
  </main>;
}

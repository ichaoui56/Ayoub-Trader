"use client";

import "../coaching-admin.css";
import "../coaching-session-history.css";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Ban, CalendarDays, Check, CheckCircle2, Clock3, Eye, Search, X, XCircle } from "lucide-react";
import { updateCoachingSessionStatus } from "../server/coaching-actions";
import type { getAdminCoachingData } from "../server/coaching-queries";

type CoachingData = Awaited<ReturnType<typeof getAdminCoachingData>>;
type SessionStatus = "SCHEDULED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
type Session = CoachingData["sessions"][number];

function initials(name: string, username: string) {
  const source = name || username;
  return source.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

function StatusBadge({ status }: { status: SessionStatus }) {
  const Icon = status === "COMPLETED" ? CheckCircle2 : status === "CANCELLED" ? XCircle : status === "NO_SHOW" ? Clock3 : CalendarDays;
  return <span className={`coaching-session-history-status status-${status.toLowerCase()}`}><Icon size={12}/>{status === "NO_SHOW" ? "No-show" : status.charAt(0) + status.slice(1).toLowerCase()}</span>;
}

export default function CoachingSessionHistoryPage({ data }: { data: CoachingData }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [plan, setPlan] = useState("ALL");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Session | null>(null);
  const [confirmation, setConfirmation] = useState<{ session: Session; status: "CANCELLED" | "NO_SHOW" } | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const sessions = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    return [...data.sessions]
      .filter((session) => !normalized || [session.customer.name, session.customer.username, session.customer.email, session.planName].some((value) => value?.toLowerCase().includes(normalized)))
      .filter((session) => status === "ALL" || session.status === status)
      .filter((session) => plan === "ALL" || session.planName === plan)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime() || b.startTime.localeCompare(a.startTime));
  }, [data.sessions, search, status, plan]);

  const pageCount = Math.max(1, Math.ceil(sessions.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const visibleSessions = sessions.slice((safePage - 1) * pageSize, safePage * pageSize);

  async function changeStatus(session: Session, nextStatus: SessionStatus) {
    setPendingId(session.id);
    setToast(null);
    try {
      const result = await updateCoachingSessionStatus(session.id, nextStatus);
      if (!result.ok) {
        setToast({ type: "error", message: result.error || "The session status could not be updated." });
        return;
      }
      setToast({ type: "success", message: nextStatus === "COMPLETED" ? "Session marked as completed." : nextStatus === "CANCELLED" ? "Session cancelled." : "Session marked as no-show." });
      if (selected?.id === session.id) setSelected({ ...session, status: nextStatus });
      router.refresh();
    } catch (error) {
      setToast({ type: "error", message: error instanceof Error ? error.message : "The session status could not be updated." });
    } finally {
      setPendingId(null);
      (document.getElementById("coaching-session-confirm") as HTMLDialogElement | null)?.close();
      setConfirmation(null);
    }
  }

  function openDetails(session: Session) {
    setSelected(session);
    (document.getElementById("coaching-session-details") as HTMLDialogElement | null)?.showModal();
  }

  function openConfirmation(session: Session, nextStatus: "CANCELLED" | "NO_SHOW") {
    setConfirmation({ session, status: nextStatus });
    (document.getElementById("coaching-session-confirm") as HTMLDialogElement | null)?.showModal();
  }

  function resetFilters() {
    setSearch("");
    setStatus("ALL");
    setPlan("ALL");
    setPage(1);
  }

  const counts = {
    scheduled: data.sessions.filter((session) => session.status === "SCHEDULED").length,
    completed: data.sessions.filter((session) => session.status === "COMPLETED").length,
    cancelled: data.sessions.filter((session) => session.status === "CANCELLED").length,
    noShow: data.sessions.filter((session) => session.status === "NO_SHOW").length,
  };

  const kpis = [
    { label: "Scheduled Sessions", value: counts.scheduled, detail: "Upcoming sessions", Icon: CalendarDays, tone: "scheduled" },
    { label: "Completed Sessions", value: counts.completed, detail: "Successfully delivered", Icon: CheckCircle2, tone: "completed" },
    { label: "Cancelled Sessions", value: counts.cancelled, detail: "Cancelled bookings", Icon: XCircle, tone: "cancelled" },
    { label: "No-show Sessions", value: counts.noShow, detail: "Missed appointments", Icon: Clock3, tone: "no-show" },
  ] as const;

  return <main className="coaching-session-history-page">
    {toast && <div className={`coaching-session-toast is-${toast.type}`} role="status"><span>{toast.type === "success" ? <CheckCircle2 size={16}/> : <XCircle size={16}/>}</span>{toast.message}<button type="button" aria-label="Dismiss" onClick={() => setToast(null)}><X size={14}/></button></div>}

    <header className="coaching-session-history-hero">
      <div className="coaching-session-history-hero-copy"><p><CalendarDays size={14}/>COACHING OPERATIONS</p><h1>Coaching Session History</h1><span>Review every scheduled, completed, cancelled, and no-show coaching session.</span></div>
      <Link className="coaching-session-history-back" href="/dashboard/coaching"><ArrowLeft size={16}/>Back to coaching</Link>
      <div className="coaching-session-history-hero-art" aria-hidden="true"><img src="/coaching-art.svg" alt=""/></div>
    </header>

    <section className="coaching-session-history-kpis" aria-label="Session totals">{kpis.map(({ label, value, detail, Icon, tone }) => <article className={`is-${tone}`} key={label}><div className="coaching-session-kpi-icon"><Icon size={21}/></div><div className="coaching-session-kpi-copy"><small>{label}</small><strong>{value}</strong><span>{detail}</span></div><span className="coaching-session-kpi-accent" aria-hidden="true"/></article>)}</section>

    <section className="coaching-session-history-directory">
      <header><div><p>SESSION MANAGEMENT</p><h2>All Coaching Sessions <span>{sessions.length}</span></h2></div></header>
      <div className="coaching-session-history-filters"><label><Search size={16}/><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search customer or plan"/></label><select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="ALL">All statuses</option><option value="SCHEDULED">Scheduled</option><option value="COMPLETED">Completed</option><option value="CANCELLED">Cancelled</option><option value="NO_SHOW">No-show</option></select><select value={plan} onChange={(event) => { setPlan(event.target.value); setPage(1); }}><option value="ALL">All plans</option>{[...new Set(data.sessions.map((session) => session.planName))].map((name) => <option value={name} key={name}>{name}</option>)}</select></div>

      {sessions.length ? <>
        <div className="coaching-session-history-table"><table><thead><tr><th>Customer</th><th>Plan</th><th>Date</th><th>Time</th><th>Status</th><th>Actions</th></tr></thead><tbody>{visibleSessions.map((session) => {
          const isFinal = session.status !== "SCHEDULED";
          return <tr key={session.id}><td><span className="coaching-session-history-user"><span>{initials(session.customer.name, session.customer.username)}</span><div><strong>{session.customer.name || session.customer.username}</strong><small>{session.customer.email}</small></div></span></td><td><strong className="coaching-session-plan-name">{session.planName}</strong></td><td>{new Date(session.date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}</td><td><time>{session.startTime} - {session.endTime}</time></td><td><StatusBadge status={session.status}/></td><td><div className="coaching-session-history-actions"><button type="button" className="session-action-view" aria-label="View session details" title="View details" onClick={() => openDetails(session)}><Eye size={14}/><span>View</span></button>{session.status === "SCHEDULED" && <><button type="button" className="session-action-complete" disabled={pendingId === session.id} onClick={() => void changeStatus(session, "COMPLETED")}><Check size={14}/><span>Complete</span></button><button type="button" className="session-action-cancel" disabled={pendingId === session.id} onClick={() => openConfirmation(session, "CANCELLED")}><Ban size={14}/><span>Cancel</span></button><button type="button" className="session-action-noshow" disabled={pendingId === session.id} onClick={() => openConfirmation(session, "NO_SHOW")}><Clock3 size={14}/><span>No-show</span></button></>}{isFinal && <span className="session-final-label"></span>}</div></td></tr>;
        })}</tbody></table></div>
        <div className="coaching-session-history-cards">{visibleSessions.map((session) => <article key={session.id}><header><span className="coaching-session-history-user"><span>{initials(session.customer.name, session.customer.username)}</span><div><strong>{session.customer.name || session.customer.username}</strong><small>{session.customer.email}</small></div></span><StatusBadge status={session.status}/></header><dl><div><dt>Plan</dt><dd>{session.planName}</dd></div><div><dt>Date</dt><dd>{new Date(session.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}</dd></div><div><dt>Time</dt><dd>{session.startTime} - {session.endTime}</dd></div></dl><div className="coaching-session-history-actions"><button type="button" className="session-action-view" onClick={() => openDetails(session)}><Eye size={14}/>View</button>{session.status === "SCHEDULED" && <><button type="button" className="session-action-complete" onClick={() => void changeStatus(session, "COMPLETED")}><Check size={14}/>Complete</button><button type="button" className="session-action-cancel" onClick={() => openConfirmation(session, "CANCELLED")}><Ban size={14}/>Cancel</button><button type="button" className="session-action-noshow" onClick={() => openConfirmation(session, "NO_SHOW")}><Clock3 size={14}/>No-show</button></>}</div></article>)}</div>
        <footer className="coaching-session-history-pagination"><p>Showing {sessions.length ? (safePage - 1) * pageSize + 1 : 0}-{Math.min(safePage * pageSize, sessions.length)} of {sessions.length} sessions</p><div><button type="button" disabled={safePage === 1} onClick={() => setPage(safePage - 1)}>Previous</button>{Array.from({ length: pageCount }, (_, index) => index + 1).slice(Math.max(0, safePage - 3), Math.max(3, safePage + 2)).map((number) => <button type="button" className={number === safePage ? "is-current" : ""} key={number} onClick={() => setPage(number)}>{number}</button>)}<button type="button" disabled={safePage === pageCount} onClick={() => setPage(safePage + 1)}>Next</button></div></footer>
      </> : <div className="coaching-session-history-empty"><CalendarDays size={32}/><strong>No session records found</strong><p>Adjust your filters or wait for a customer to book a session.</p><button type="button" onClick={resetFilters}>Clear filters</button></div>}
    </section>

    <dialog id="coaching-session-details" className="coaching-session-dialog" aria-label="Coaching session details" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}><section><header><div><p>SESSION DETAILS</p><h2>{selected?.customer.name || selected?.customer.username}</h2></div><button type="button" aria-label="Close session details" onClick={() => (document.getElementById("coaching-session-details") as HTMLDialogElement | null)?.close()}><X size={18}/></button></header>{selected && <dl className="coaching-session-detail-grid"><div><dt>Customer</dt><dd>{selected.customer.name || selected.customer.username}</dd></div><div><dt>Email</dt><dd>{selected.customer.email}</dd></div><div><dt>Plan</dt><dd>{selected.planName}</dd></div><div><dt>Status</dt><dd><StatusBadge status={selected.status}/></dd></div><div><dt>Date</dt><dd>{new Date(selected.date).toLocaleDateString("en-US", { weekday: "short", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })}</dd></div><div><dt>Time</dt><dd>{selected.startTime} - {selected.endTime}</dd></div><div><dt>Meeting link</dt><dd>{selected.meetingUrl ? <a href={selected.meetingUrl} target="_blank" rel="noreferrer">Open meeting</a> : "Not provided"}</dd></div><div><dt>Notes</dt><dd>{selected.notes || "No notes"}</dd></div></dl>}<footer><button type="button" onClick={() => (document.getElementById("coaching-session-details") as HTMLDialogElement | null)?.close()}>Close</button></footer></section></dialog>

    <dialog id="coaching-session-confirm" className="coaching-session-dialog coaching-session-confirm" aria-label="Confirm session status change" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}><section><div className={`coaching-session-confirm-icon is-${confirmation?.status.toLowerCase()}`}>{confirmation?.status === "CANCELLED" ? <Ban size={22}/> : <Clock3 size={22}/>}</div><h2>{confirmation?.status === "CANCELLED" ? "Cancel this session?" : "Mark as no-show?"}</h2><p>{confirmation?.status === "CANCELLED" ? "This will cancel the booking and restore the deducted coaching credit." : "This will mark the session as missed and keep the deducted coaching credit."}</p><footer><button type="button" onClick={() => (document.getElementById("coaching-session-confirm") as HTMLDialogElement | null)?.close()}>Keep session</button><button type="button" className="is-confirm" disabled={!confirmation || pendingId === confirmation.session.id} onClick={() => confirmation && void changeStatus(confirmation.session, confirmation.status)}>{confirmation?.status === "CANCELLED" ? "Cancel session" : "Mark no-show"}</button></footer></section></dialog>
  </main>;
}

"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays, CalendarX, ChevronLeft, ChevronRight, CircleCheck, Clock3, Copy, Eye, EyeOff, FileText, Filter,
  Hourglass, LayoutGrid, List, Pencil, Plus, RefreshCw, Save, Search, Settings, ShieldCheck, ShieldX, UserCheck, UsersRound, X
} from "lucide-react";
import KpiCard from "./KpiCard";
import { activateCustomerCopyTrading, markCopyTradingWhatsAppConfirmed, revealCopyTradingAccessKey, reviewCopyTradingAccount, updateCopyTradingAccountDetails, updateCopyTradingSettings } from "../server/copy-trading-actions";
import "../copy-trading-admin.css";

type Account = {
  id: string; type: "OUR_BROKER" | "YOUR_BROKER"; status: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED" | "EXPIRED";
  proofImage: string | null; brokerName: string | null; accountLogin: string | null; serverName: string | null;
  submittedAt: string; reviewedAt: string | null; activatedAt: string | null; expiresAt: string | null;
  verifiedBalance: number | null; belowMinApproved: boolean; adminNote: string;
  customer: { id: string; name: string; username: string; email: string };
};

type Customer = { id: string; name: string; username: string; email: string };

type Data = {
  accounts: Account[];
  eligibleCustomers: Customer[];
  stats: { total: number; active: number; pending: number; ourBroker: number; yourBroker: number; expired: number; rejected: number; deactivated: number };
  settings: { minBalanceRequired: number; brokerUrl: string; whatsappUrl: string };
};

type Tab = "applications" | "accounts" | "verifications" | "settings";
type AccountsView = "table" | "cards";
type EditableDetail = "brokerName" | "activatedAt" | "expiresAt";
type ModalKind = "details" | "approve" | "reject" | "activate" | "extend" | "reactivate";
type ActionToast = { id: number; message: string; tone: "success" | "error" };

const PAGE_SIZE = 10;
const DAY = 86400000;
const DEFAULT_BROKER = "Ayoub Trader Broker";

const STATUS_KEY: Record<string, string> = {
  "Active": "ACTIVE", "Expiring Soon": "EXPIRING_SOON", "Expired": "EXPIRED", "Deactivated": "DEACTIVATED",
  "Pending Review": "PENDING", "Rejected": "REJECTED", "Inactive": "INACTIVE"
};

const dateLabel = (value: string | null) => value ? new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "-";

export default function CopyTradingAdminPage({ data }: { data: Data }) {
  const [tab, setTab] = useState<Tab>("accounts");
  const [accountsView, setAccountsView] = useState<AccountsView>("cards");
  const [applicationsView, setApplicationsView] = useState<AccountsView>("cards");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [sort, setSort] = useState("NEWEST");
  const [brokerFilter, setBrokerFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Account | null>(null);
  const [modal, setModal] = useState<ModalKind | null>(null);
  const [editingDetail, setEditingDetail] = useState<EditableDetail | null>(null);
  const [detailDraft, setDetailDraft] = useState("");
  const [duration, setDuration] = useState(1);
  const [customDuration, setCustomDuration] = useState(1);
  const [manualCustomer, setManualCustomer] = useState<Customer | null>(null);
  const [manualSearch, setManualSearch] = useState("");
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<ActionToast | null>(null);
  const toastId = useRef(0);
  const [settingsState, saveSettings] = useActionState(async (_previous: { ok: boolean }, formData: FormData) => updateCopyTradingSettings(formData), { ok: false });
  const [now] = useState(() => new Date());

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => {
      setToast((current) => current?.id === toast.id ? null : current);
    }, 10_000);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const externalApplications = data.accounts.filter((account) => account.type === "YOUR_BROKER");
  const verifications = data.accounts.filter((account) => account.type === "OUR_BROKER" || account.proofImage);
  const brokerNames = useMemo(() => [...new Set(data.accounts.map((account) => account.brokerName || DEFAULT_BROKER))].sort(), [data.accounts]);

  const visibleAccounts = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = data.accounts.filter((account) => {
      const broker = account.brokerName || DEFAULT_BROKER;
      const key = STATUS_KEY[statusLabel(account)] ?? "";
      const matchesSearch = !query || [account.customer.name, account.customer.email, broker, account.accountLogin].some((value) => value?.toLowerCase().includes(query));
      const matchesBroker = brokerFilter === "ALL" || broker === brokerFilter;
      const matchesStatus = filter === "ALL" || key === filter || (filter === "ACTIVE" && key === "EXPIRING_SOON");
      return matchesSearch && matchesBroker && matchesStatus;
    });
    const time = (account: Account) => new Date(account.activatedAt || account.submittedAt).getTime();
    return [...filtered].sort((a, b) => sort === "OLDEST" ? time(a) - time(b) : time(b) - time(a));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.accounts, search, brokerFilter, filter, sort, now]);

  const visibleApplications = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = externalApplications.filter((account) => {
      const matches = !query || [account.customer.name, account.customer.email, account.brokerName, account.accountLogin].some((value) => value?.toLowerCase().includes(query));
      const status = account.status === "APPROVED"
        ? account.expiresAt && new Date(account.expiresAt) <= now ? "EXPIRED" : "ACTIVE"
        : account.status;
      return matches && (filter === "ALL" || status === filter);
    });
    return [...filtered].sort((a, b) => sort === "OLDEST" ? new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime() : new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalApplications, search, filter, sort, now]);

  const pageCount = Math.max(1, Math.ceil(visibleAccounts.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageStart = (currentPage - 1) * PAGE_SIZE;
  const pagedAccounts = visibleAccounts.slice(pageStart, pageStart + PAGE_SIZE);

  function closeModal() { setSelected(null); setModal(null); setEditingDetail(null); setManualCustomer(null); setManualSearch(""); }
  function openModal(account: Account, kind: Exclude<ModalKind, "activate">) { setSelected(account); setEditingDetail(null); setDuration(1); setModal(kind); }
  function openActivation() { setDuration(1); setManualSearch(""); setManualCustomer(null); setModal("activate"); }
  function expiryLabel(months: number) { const value = new Date(); value.setMonth(value.getMonth() + months); return dateLabel(value.toISOString()); }
  function statusLabel(account: Account) {
    if (account.status === "APPROVED" && !account.expiresAt) return "Inactive";
    if (account.status === "APPROVED" && account.expiresAt && new Date(account.expiresAt) <= now) return "Expired";
    if (account.status === "APPROVED" && account.expiresAt && new Date(account.expiresAt).getTime() - now.getTime() < 30 * DAY) return "Expiring Soon";
    if (account.status === "APPROVED") return "Active";
    if (account.status === "PENDING") return "Pending Review";
    if (account.status === "SUSPENDED") return "Deactivated";
    return account.status.charAt(0) + account.status.slice(1).toLowerCase();
  }
  function statusTone(account: Account) { return statusLabel(account).toLowerCase().replaceAll(" ", "-"); }
  function daysLeft(value: string | null) { return value ? Math.ceil((new Date(value).getTime() - now.getTime()) / DAY) : null; }
  function remaining(value: string | null) {
    const days = daysLeft(value);
    if (days === null) return "-";
    if (days <= 0) return "Expired";
    return days > 30 ? `${Math.ceil(days / 30)} month(s)` : `${days} day(s)`;
  }
  function remainingTone(value: string | null) {
    const days = daysLeft(value);
    if (days === null) return "";
    return days <= 0 ? "is-over" : days < 30 ? "is-warn" : "";
  }
  function showToast(message: string, tone: ActionToast["tone"] = "success") {
    toastId.current += 1;
    setToast({ id: toastId.current, message, tone });
  }
  function copy(text: string) { void navigator.clipboard.writeText(text); }
  function resetFilters() { setSearch(""); setFilter("ALL"); setBrokerFilter("ALL"); setSort("NEWEST"); setPage(1); }

  async function reveal(accountId: string) {
    if (revealed[accountId]) { setRevealed((current) => { const next = { ...current }; delete next[accountId]; return next; }); return; }
    setBusy(true);
    try { const result = await revealCopyTradingAccessKey(accountId); setRevealed((current) => ({ ...current, [accountId]: result.accessKey })); }
    finally { setBusy(false); }
  }
  async function runReview(action: "approve" | "reject" | "suspend" | "extend" | "reactivate", account: Account, note = "") {
    setBusy(true);
    try {
      await reviewCopyTradingAccount(account.id, action, note, undefined, duration === 0 ? customDuration : duration);
      showToast(action === "reject" ? "Application rejected." : action === "suspend" ? "Copy trading access deactivated." : action === "reactivate" ? "Copy trading access reactivated." : "Copy trading access updated.");
      closeModal();
    } catch (error) { showToast(error instanceof Error ? error.message : "The action could not be completed.", "error"); }
    finally { setBusy(false); }
  }
  async function manualActivate() {
    if (!manualCustomer) return;
    setBusy(true);
    try {
      const result = await activateCustomerCopyTrading(manualCustomer.id, duration === 0 ? customDuration : duration);
      if (!result.ok) { showToast(result.error ?? "Activation failed.", "error"); return; }
      showToast("Copy trading access activated."); closeModal();
    } catch (error) { showToast(error instanceof Error ? error.message : "Activation failed.", "error"); }
    finally { setBusy(false); }
  }
  async function confirmWhatsApp(account: Account) {
    setBusy(true);
    try { await markCopyTradingWhatsAppConfirmed(account.id); showToast("WhatsApp verification marked manually confirmed."); }
    finally { setBusy(false); }
  }
  async function saveAccountDetail(field: EditableDetail) {
    if (!selected) return;
    setBusy(true);
    try {
      const updates: { brokerName?: string; activatedAt?: string; expiresAt?: string } = {};
      updates[field] = detailDraft;
      const result = await updateCopyTradingAccountDetails(selected.id, updates);
      if (!result.ok) throw new Error(result.error);
      setSelected((current) => current ? { ...current, ...result.account } : current);
      setEditingDetail(null);
      showToast("Application details updated.");
    } catch (error) { showToast(error instanceof Error ? error.message : "The detail could not be updated.", "error"); }
    finally { setBusy(false); }
  }
  function editableDetail(label: string, field: EditableDetail, value: string | null, inputType: "text" | "date") {
    const isEditing = editingDetail === field;
    const displayValue = field === "brokerName" ? value || DEFAULT_BROKER : value ? dateLabel(value) : "Not set";
    return <div key={field}>
      <span>{label}</span>
      {isEditing ? <div className="ct-detail-edit">
        <input type={inputType} value={detailDraft} aria-label={label} onChange={(event) => setDetailDraft(event.target.value)} />
        <button type="button" className="ct-icon-btn" aria-label={`Save ${label}`} title={`Save ${label}`} disabled={busy} onClick={() => void saveAccountDetail(field)}><Save size={14} /></button>
        <button type="button" className="ct-icon-btn" aria-label={`Cancel ${label} edit`} title="Cancel" disabled={busy} onClick={() => setEditingDetail(null)}><X size={14} /></button>
      </div> : <div className="ct-editable-detail">
        <strong>{displayValue}</strong>
        {modal === "details" && <button type="button" className="ct-icon-btn" aria-label={`Edit ${label}`} title={`Edit ${label}`} onClick={() => {
          setEditingDetail(field);
          setDetailDraft(inputType === "date" ? value ? new Date(value).toISOString().slice(0, 10) : "" : value || DEFAULT_BROKER);
        }}><Pencil size={14} /></button>}
      </div>}
    </div>;
  }

  const kpis = [
    { label: "Total Applications", value: data.stats.total, hint: "All submitted and activated records", Icon: FileText, tone: "emerald" },
    { label: "Pending Applications", value: data.stats.pending, hint: "Awaiting manual review", Icon: Clock3, tone: "blue" },
    { label: "Active Accounts", value: data.stats.active, hint: "Access currently active", Icon: UserCheck, tone: "green" },
    { label: "Expired Accounts", value: data.stats.expired, hint: "Activation periods ended", Icon: CalendarX, tone: "orange" },
    { label: "Rejected Applications", value: data.stats.rejected, hint: "Applications not approved", Icon: ShieldX, tone: "red" }
  ] as const;

  const tabs = [
    { key: "accounts", label: "All Accounts", count: data.accounts.length, Icon: UsersRound },
    { key: "applications", label: "Applications", count: externalApplications.length, Icon: Clock3 },
    { key: "settings", label: "Settings", count: null, Icon: Settings }
  ] as const;

  const modalTitle = modal === "activate" ? "Activate Copy Trading Account" : modal === "approve" ? "Approve Application" : modal === "reject" ? "Reject Application" : modal === "extend" ? "Extend Access" : modal === "reactivate" ? "Reactivate Copy Trading" : "Application Details";

  return <div className="ct">
    <header className="ct-hero">
      <div className="ct-hero-icon" aria-hidden="true"><UsersRound size={30} /></div>
      <div className="ct-hero-copy">
        <p className="ct-eyebrow">Copy Trading Management</p>
        <h1>Copy Trading Management</h1>
        <span>Manage customer applications, review broker account details, and control copy trading access.</span>
      </div>
      <HeroArt />
      <button type="button" className="ct-btn ct-btn-solid ct-hero-action" onClick={openActivation}><Plus size={16} />New Application</button>
    </header>

    <section className="ct-kpis" aria-label="Copy trading statistics">
      {kpis.map(({ label, value, hint, Icon, tone }) => <KpiCard key={label} name={label} value={value} subName={hint} Icon={Icon} tone={tone} />)}
    </section>

    <nav className="ct-tabs" aria-label="Copy trading sections">
      {tabs.map(({ key, label, count, Icon }) => <button key={key} type="button" className={tab === key ? "is-active" : ""} aria-current={tab === key ? "page" : undefined} onClick={() => { setTab(key); setFilter("ALL"); setPage(1); }}>
        <Icon size={16} /><span>{label}</span>{count !== null && <b>{count}</b>}
      </button>)}
    </nav>

    {tab === "accounts" && <section className="ct-panel">
      <div className="ct-panel-head">
        <span className="ct-panel-icon"><UsersRound size={20} /></span>
        <div><p className="ct-eyebrow">Customer accounts</p><h2>All Copy Trading Accounts</h2><span>Manage and monitor customer copy trading accounts.</span></div>
      </div>
      <div className="ct-toolbar">
        <label className="ct-field ct-search"><Search size={15} /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search customers or accounts" /></label>
        <label className="ct-field"><Filter size={15} /><select value={filter} onChange={(event) => { setFilter(event.target.value); setPage(1); }}>
          <option value="ALL">All statuses</option><option value="ACTIVE">Active</option><option value="EXPIRING_SOON">Expiring soon</option><option value="PENDING">Pending</option><option value="EXPIRED">Expired</option><option value="REJECTED">Rejected</option><option value="DEACTIVATED">Deactivated</option>
        </select></label>
        <label className="ct-field"><select value={brokerFilter} onChange={(event) => { setBrokerFilter(event.target.value); setPage(1); }}><option value="ALL">All brokers</option>{brokerNames.map((name) => <option key={name} value={name}>{name}</option>)}</select></label>
        <label className="ct-field"><select value={sort} onChange={(event) => setSort(event.target.value)}><option value="NEWEST">Newest first</option><option value="OLDEST">Oldest first</option></select></label>
        <div className="ct-view-toggle" role="group" aria-label="Account display">
          <button type="button" className={accountsView === "table" ? "is-active" : ""} aria-pressed={accountsView === "table"} onClick={() => setAccountsView("table")} title="Table view"><List size={15} /><span>Table</span></button>
          <button type="button" className={accountsView === "cards" ? "is-active" : ""} aria-pressed={accountsView === "cards"} onClick={() => setAccountsView("cards")} title="Cards view"><LayoutGrid size={15} /><span>Cards</span></button>
        </div>
        <button type="button" className="ct-icon-btn" aria-label="Reset account filters" title="Reset filters" onClick={resetFilters}><RefreshCw size={15} /></button>
      </div>
      <div className="ct-table-wrap">{accountsView === "table" ? <table className="ct-table">
        <thead><tr><th>Customer</th><th>Broker</th><th>Account identifier</th><th>Activation date</th><th>Expires</th><th>Remaining</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{pagedAccounts.map((account) => {
          const hasActiveAccess = account.status === "APPROVED" && Boolean(account.expiresAt && new Date(account.expiresAt) > now);
          const initials = account.customer.name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase();
          const broker = account.brokerName || DEFAULT_BROKER;
          return <tr key={account.id}>
            <td><div className="ct-customer"><span className="ct-avatar">{initials}</span><div><strong>{account.customer.name}</strong><small>{account.customer.email}</small></div></div></td>
            <td><span className="ct-broker"><i>{broker.slice(0, 1).toUpperCase()}</i>{broker}</span></td>
            <td><span className="ct-chip"><code>{account.accountLogin || (account.type === "OUR_BROKER" ? "Internal broker account" : "Not provided")}</code>{account.accountLogin && <button type="button" aria-label="Copy account identifier" onClick={() => copy(account.accountLogin || "")}><Copy size={13} /></button>}</span></td>
            <td><span className="ct-date"><CalendarDays size={14} />{dateLabel(account.activatedAt)}</span></td>
            <td><span className="ct-date"><CalendarDays size={14} />{dateLabel(account.expiresAt)}</span></td>
            <td><span className={`ct-remaining ${remainingTone(account.expiresAt)}`}><Hourglass size={14} />{remaining(account.expiresAt)}</span></td>
            <td><span className={`ct-status is-${statusTone(account)}`}>{statusLabel(account)}</span></td>
            <td><div className="ct-actions">
              <button type="button" className="ct-btn ct-btn-ghost" onClick={() => openModal(account, "details")}><Eye size={14} />View</button>
              <button type="button" className="ct-btn ct-btn-ghost" disabled={!hasActiveAccess || busy} onClick={() => openModal(account, "extend")}><CalendarDays size={14} />Extend</button>
              {hasActiveAccess
                ? <button type="button" className="ct-btn ct-btn-ghost is-danger" disabled={busy} onClick={() => void runReview("suspend", account)}><ShieldX size={14} />Deactivate</button>
                : <button type="button" className="ct-btn ct-btn-ghost is-success" disabled={busy} onClick={() => openModal(account, "reactivate")}><ShieldCheck size={14} />Activate</button>}
            </div></td>
          </tr>;
        })}</tbody>
      </table> : <div className="ct-account-grid">{pagedAccounts.map((account) => {
        const hasActiveAccess = account.status === "APPROVED" && Boolean(account.expiresAt && new Date(account.expiresAt) > now);
        const initials = account.customer.name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase();
        const broker = account.brokerName || DEFAULT_BROKER;
        return <article className="ct-account-card" key={account.id}>
          <header className="ct-account-card-head">
            <div className="ct-customer"><span className="ct-avatar">{initials}</span><div><strong>{account.customer.name}</strong><small>{account.customer.email}</small></div></div>
            <span className={`ct-status is-${statusTone(account)}`}>{statusLabel(account)}</span>
          </header>
          <div className="ct-account-broker">
            <span className="ct-account-broker-mark" aria-hidden="true"><UsersRound size={16} /></span>
            <div><span>Broker</span><strong>{broker}</strong></div>
            <span className="ct-account-kind">{account.type === "OUR_BROKER" ? "Our broker" : "External broker"}</span>
          </div>
          <div className="ct-account-card-details">
            <div className="ct-account-identifier"><span>Account identifier</span><span className="ct-chip"><code>{account.accountLogin || (account.type === "OUR_BROKER" ? "Internal broker account" : "Not provided")}</code>{account.accountLogin && <button type="button" aria-label="Copy account identifier" onClick={() => copy(account.accountLogin || "")}><Copy size={13} /></button>}</span></div>
            <div><span>Activated</span><strong><CalendarDays size={14} />{dateLabel(account.activatedAt)}</strong></div>
            <div><span>Expires</span><strong><CalendarDays size={14} />{dateLabel(account.expiresAt)}</strong></div>
          </div>
          <footer>
            <div className="ct-account-access"><span>Access remaining</span><strong className={`ct-remaining ${remainingTone(account.expiresAt)}`}><Hourglass size={14} />{remaining(account.expiresAt)}</strong></div>
            <div className="ct-actions">
              <button type="button" className="ct-btn ct-btn-ghost" onClick={() => openModal(account, "details")}><Eye size={14} />View</button>
              <button type="button" className="ct-btn ct-btn-ghost" disabled={!hasActiveAccess || busy} onClick={() => openModal(account, "extend")}><CalendarDays size={14} />Extend</button>
              {hasActiveAccess
                ? <button type="button" className="ct-btn ct-btn-ghost is-danger" disabled={busy} onClick={() => void runReview("suspend", account)}><ShieldX size={14} />Deactivate</button>
                : <button type="button" className="ct-btn ct-btn-ghost is-success" disabled={busy} onClick={() => openModal(account, "reactivate")}><ShieldCheck size={14} />Activate</button>}
            </div>
          </footer>
        </article>;
      })}</div>}{visibleAccounts.length === 0 && <div className="ct-empty"><ShieldCheck size={22} /><strong>No matching Copy Trading accounts</strong><span>Adjust your search or filters.</span></div>}</div>
      {visibleAccounts.length > 0 && <footer className="ct-pagination">
        <span>Showing {pageStart + 1}–{Math.min(pageStart + PAGE_SIZE, visibleAccounts.length)} of {visibleAccounts.length} results</span>
        <div>
          <button type="button" aria-label="Previous page" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={16} /></button>
          <b>{currentPage}</b>
          <button type="button" aria-label="Next page" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}><ChevronRight size={16} /></button>
        </div>
      </footer>}
    </section>}

    {tab === "applications" && <section className="ct-panel">
      <div className="ct-panel-head">
        <span className="ct-panel-icon"><Clock3 size={20} /></span>
        <div><p className="ct-eyebrow">External broker</p><h2>Copy Trading Applications</h2><span>Review applications submitted with an external broker.</span></div>
      </div>
      <div className="ct-toolbar ct-toolbar-applications">
        <label className="ct-field ct-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search customer, email, broker, or account" /></label>
        <label className="ct-field"><Filter size={15} /><select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="ALL">All Applications</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option><option value="ACTIVE">Active</option><option value="EXPIRED">Expired</option></select></label>
        <label className="ct-field"><select value={sort} onChange={(event) => setSort(event.target.value)}><option value="NEWEST">Newest first</option><option value="OLDEST">Oldest first</option></select></label>
        <div className="ct-view-toggle" role="group" aria-label="Application display">
          <button type="button" className={applicationsView === "table" ? "is-active" : ""} aria-pressed={applicationsView === "table"} onClick={() => setApplicationsView("table")} title="Table view"><List size={15} /><span>Table</span></button>
          <button type="button" className={applicationsView === "cards" ? "is-active" : ""} aria-pressed={applicationsView === "cards"} onClick={() => setApplicationsView("cards")} title="Cards view"><LayoutGrid size={15} /><span>Cards</span></button>
        </div>
      </div>
      <div className="ct-table-wrap">{applicationsView === "table" ? <table className="ct-table">
        <thead><tr><th>Customer</th><th>Broker</th><th>Account identifier</th><th>Submitted</th><th>Status</th><th>Verification</th><th>Actions</th></tr></thead>
        <tbody>{visibleApplications.map((account) => <tr key={account.id}>
          <td><div className="ct-customer"><span className="ct-avatar">{account.customer.name.slice(0, 1).toUpperCase()}</span><div><strong>{account.customer.name}</strong><small>{account.customer.email}</small></div></div></td>
          <td>{account.brokerName || "-"}</td>
          <td><span className="ct-chip"><code>{account.accountLogin || "-"}</code></span></td>
          <td><span className="ct-date"><CalendarDays size={14} />{dateLabel(account.submittedAt)}</span></td>
          <td><span className={`ct-status is-${statusTone(account)}`}>{statusLabel(account)}</span></td>
          <td>{account.verifiedBalance !== null ? `$${account.verifiedBalance.toLocaleString()}` : "Not reviewed"}</td>
          <td><div className="ct-actions">
            <button type="button" className="ct-btn ct-btn-ghost" onClick={() => openModal(account, "details")}><Eye size={14} />View</button>
            {account.status === "PENDING" && <>
              <button type="button" className="ct-btn ct-btn-ghost is-success" onClick={() => openModal(account, "approve")}>Approve</button>
              <button type="button" className="ct-btn ct-btn-ghost is-danger" onClick={() => openModal(account, "reject")}>Reject</button>
            </>}
          </div></td>
        </tr>)}</tbody>
      </table> : <div className="ct-application-grid">{visibleApplications.map((account) => <article className="ct-application-card" key={account.id}>
        <header>
          <div className="ct-customer"><span className="ct-avatar">{account.customer.name.slice(0, 1).toUpperCase()}</span><div><strong>{account.customer.name}</strong><small>{account.customer.email}</small></div></div>
          <span className={`ct-status is-${statusTone(account)}`}>{statusLabel(account)}</span>
        </header>
        <div className="ct-application-card-details">
          <div><span>Broker</span><strong>{account.brokerName || "Not provided"}</strong></div>
          <div><span>Account identifier</span><strong>{account.accountLogin || "Not provided"}</strong></div>
          <div><span>Trading server</span><strong>{account.serverName || "Not provided"}</strong></div>
          <div><span>Submitted</span><span className="ct-date"><CalendarDays size={14} />{dateLabel(account.submittedAt)}</span></div>
          <div><span>Verification</span><strong>{account.verifiedBalance !== null ? `$${account.verifiedBalance.toLocaleString()}` : "Not reviewed"}</strong></div>
        </div>
        <footer className="ct-actions">
          <button type="button" className="ct-btn ct-btn-ghost" onClick={() => openModal(account, "details")}><Eye size={14} />View</button>
          {account.status === "PENDING" && <>
            <button type="button" className="ct-btn ct-btn-ghost is-success" onClick={() => openModal(account, "approve")}>Approve</button>
            <button type="button" className="ct-btn ct-btn-ghost is-danger" onClick={() => openModal(account, "reject")}>Reject</button>
          </>}
        </footer>
      </article>)}</div>}{visibleApplications.length === 0 && <div className="ct-empty"><UsersRound size={22} /><strong>No applications found</strong><span>Try changing the search or status filter.</span></div>}</div>
    </section>}

    {tab === "verifications" && <section className="ct-panel">
      <div className="ct-panel-head">
        <span className="ct-panel-icon"><ShieldCheck size={20} /></span>
        <div><p className="ct-eyebrow">Manual account checks</p><h2>Customer Verifications</h2><span>Review customer and broker details, then record your check.</span></div>
        <span className="ct-count-pill">{verifications.filter((account) => !account.adminNote.includes("[WhatsApp verification manually confirmed]")).length} awaiting check</span>
      </div>
      <div className="ct-verif-grid">
        {verifications.map((account) => {
          const confirmed = account.adminNote.includes("[WhatsApp verification manually confirmed]");
          return <article className="ct-verif-card" key={account.id}>
            <header>
              <div className="ct-customer"><span className="ct-avatar">{account.customer.name.slice(0, 1).toUpperCase()}</span><div><strong>{account.customer.name}</strong><small>{account.customer.email}</small><small>@{account.customer.username}</small></div></div>
              <span className={`ct-verif-state ${confirmed ? "is-confirmed" : ""}`}>{confirmed ? <><CircleCheck size={13} />Checked</> : <><Clock3 size={13} />Needs check</>}</span>
            </header>
            <dl>
              <div><dt>Account type</dt><dd>{account.type === "OUR_BROKER" ? DEFAULT_BROKER : "External broker"}</dd></div>
              {account.type === "YOUR_BROKER" && <>
                <div><dt>Broker name</dt><dd>{account.brokerName || "Not provided"}</dd></div>
                <div><dt>Account login</dt><dd>{account.accountLogin || "Not provided"}</dd></div>
                <div><dt>Trading server</dt><dd>{account.serverName || "Not provided"}</dd></div>
              </>}
              <div><dt>Submitted</dt><dd>{dateLabel(account.submittedAt)}</dd></div>
              <div><dt>Application status</dt><dd><span className={`ct-status is-${statusTone(account)}`}>{statusLabel(account)}</span></dd></div>
            </dl>
            <p className="ct-note"><ShieldCheck size={15} />{account.type === "OUR_BROKER" ? "Confirm the customer's account status directly with the broker." : "Match the account details against the broker before confirming."}</p>
            <footer>
              <button type="button" className="ct-btn ct-btn-ghost" onClick={() => openModal(account, "details")}>View account details</button>
              <button type="button" className={`ct-btn ${confirmed ? "ct-btn-ghost is-success" : "ct-btn-solid"}`} disabled={busy || confirmed} onClick={() => confirmWhatsApp(account)}>{confirmed ? <><CircleCheck size={14} />Manually checked</> : <><ShieldCheck size={14} />Mark as checked</>}</button>
            </footer>
          </article>;
        })}
      </div>
      {verifications.length === 0 && <div className="ct-empty"><ShieldCheck size={22} /><strong>No accounts need verification</strong><span>Customer account checks will appear here.</span></div>}
    </section>}

    {tab === "settings" && <form action={saveSettings} className="ct-settings">
      <section>
        <div><p className="ct-eyebrow">Broker configuration</p><h3>Broker and contact details</h3></div>
        <label>My broker / affiliate URL<input name="brokerUrl" type="url" defaultValue={data.settings.brokerUrl} /></label>
        <label>WhatsApp contact URL<input name="whatsappUrl" type="url" defaultValue={data.settings.whatsappUrl} /></label>
      </section>
      <section>
        <div><p className="ct-eyebrow">Verification settings</p><h3>Account requirements</h3></div>
        <label>Minimum account balance ($)<input name="minBalanceRequired" type="number" min="0" step="0.01" defaultValue={data.settings.minBalanceRequired} /></label>
        <p className="ct-note">Additional Copy Trading options require matching database fields and have not been invented.</p>
      </section>
      <div className="ct-settings-save"><button type="submit" className="ct-btn ct-btn-solid" disabled={busy}>Save Changes</button>{settingsState.ok && <span>Settings saved.</span>}</div>
    </form>}

    {modal && <div className="ct-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeModal(); }}>
      <div className="ct-modal" role="dialog" aria-modal="true" aria-label={modalTitle}>
        <div className="ct-modal-head"><div><p className="ct-eyebrow">Copy Trading Management</p><h2>{modalTitle}</h2></div><button type="button" className="ct-icon-btn" aria-label="Close" onClick={closeModal}><X size={18} /></button></div>

        {modal === "activate" && <>
          <div className="ct-activation">
            <label>Customer search<input value={manualSearch} onChange={(event) => setManualSearch(event.target.value)} placeholder="Search name or email" /></label>
            <div className="ct-customer-list">{data.eligibleCustomers.filter((customer) => `${customer.name} ${customer.email} ${customer.username}`.toLowerCase().includes(manualSearch.toLowerCase())).map((customer) => <button type="button" key={customer.id} className={manualCustomer?.id === customer.id ? "is-selected" : ""} onClick={() => setManualCustomer(customer)}><div><strong>{customer.name}</strong><small>{customer.email}</small></div><span>{customer.username}</span></button>)}</div>
          </div>
          <DurationFields duration={duration} setDuration={setDuration} customDuration={customDuration} setCustomDuration={setCustomDuration} />
          {manualCustomer && <div className="ct-summary"><span>Selected customer</span><strong>{manualCustomer.name}</strong><small>{manualCustomer.email}</small><span>Access expires</span><strong>{expiryLabel(duration === 0 ? customDuration : duration)}</strong></div>}
          <div className="ct-modal-actions"><button type="button" className="ct-btn ct-btn-ghost" onClick={closeModal}>Cancel</button><button type="button" className="ct-btn ct-btn-solid" disabled={!manualCustomer || busy} onClick={manualActivate}>{busy ? "Activating..." : "Activate Copy Trading"}</button></div>
        </>}

        {selected && modal !== "activate" && <>
          <div className="ct-details-grid">
            <div><span>Customer</span><strong>{selected.customer.name}</strong><small>{selected.customer.email}</small></div>
            {editableDetail("Broker", "brokerName", selected.brokerName, "text")}
            {selected.type === "OUR_BROKER" && <div><span>Activation Type</span><strong>Manual activation</strong></div>}
            {editableDetail("Activation Date", "activatedAt", selected.activatedAt, "date")}
            {editableDetail("Expiration Date", "expiresAt", selected.expiresAt, "date")}
            <div><span>Submitted</span><strong>{dateLabel(selected.submittedAt)}</strong></div>
            <div><span>Current status</span><strong>{statusLabel(selected)}</strong></div>
          </div>

          {modal === "details" && <>
            {selected.type === "YOUR_BROKER" && <section className="ct-submitted">
              <div className="ct-submitted-head"><p>Submitted Account Information</p><span>Four submitted fields</span></div>
              <div className="ct-submitted-grid">
                <article><span>Broker Name</span><strong>{selected.brokerName || "Not provided"}</strong></article>
                <article><span>Account Login</span><strong>{selected.accountLogin || "Not provided"}</strong></article>
                <article><span>Trading Server</span><strong>{selected.serverName || "Not provided"}</strong></article>
              </div>
              <div className="ct-sensitive">
                <div><span>Access Key</span><button type="button" className="ct-btn ct-btn-ghost" disabled={busy} onClick={() => reveal(selected.id)}>{revealed[selected.id] ? <><EyeOff size={14} />Hide Access Key</> : <><Eye size={14} />Show Access Key</>}</button></div>
                {revealed[selected.id]
                  ? <div className="ct-key"><code>{revealed[selected.id]}</code><button type="button" className="ct-btn ct-btn-ghost" onClick={() => copy(revealed[selected.id])}><Copy size={14} />Copy</button></div>
                  : <small>Hidden until authorized reveal.</small>}
              </div>
            </section>}
            {selected.type === "OUR_BROKER" && <div className="ct-callout"><span>Manual activation</span><p>This customer is activated directly on {DEFAULT_BROKER} and did not submit external broker credentials.</p></div>}
            <div className="ct-callout"><span>Admin note</span><p>{selected.adminNote || "No administrative note recorded."}</p></div>
            <div className="ct-modal-actions"><button type="button" className="ct-btn ct-btn-ghost" onClick={closeModal}>Close</button></div>
          </>}

          {(modal === "approve" || modal === "extend" || modal === "reactivate") && <>
            <DurationFields duration={duration} setDuration={setDuration} customDuration={customDuration} setCustomDuration={setCustomDuration} />
            <div className="ct-summary"><span>{modal === "extend" ? "New expiration date" : "Calculated expiration date"}</span><strong>{expiryLabel(duration === 0 ? customDuration : duration)}</strong></div>
            <div className="ct-modal-actions"><button type="button" className="ct-btn ct-btn-ghost" onClick={closeModal}>Cancel</button><button type="button" className="ct-btn ct-btn-solid" disabled={busy} onClick={() => runReview(modal === "extend" ? "extend" : modal === "reactivate" ? "reactivate" : "approve", selected, modal === "reactivate" ? selected.adminNote : "")}>{busy ? "Saving..." : modal === "extend" ? "Extend Access" : modal === "reactivate" ? "Reactivate Copy Trading" : "Activate Copy Trading"}</button></div>
          </>}

          {modal === "reject" && <>
            <label className="ct-reject">Rejection reason<textarea rows={4} placeholder="Optional note for the customer" id="reject-note" /></label>
            <div className="ct-modal-actions"><button type="button" className="ct-btn ct-btn-ghost" onClick={closeModal}>Cancel</button><button type="button" className="ct-btn ct-btn-danger" disabled={busy} onClick={() => { const note = (document.getElementById("reject-note") as HTMLTextAreaElement)?.value ?? ""; void runReview("reject", selected, note); }}>{busy ? "Rejecting..." : "Reject Application"}</button></div>
          </>}
        </>}
      </div>
    </div>}

    {toast && <div key={toast.id} className="ct-toast" data-tone={toast.tone} role={toast.tone === "error" ? "alert" : "status"}>
      <span className="ct-toast-icon" aria-hidden="true">{toast.tone === "error" ? <ShieldX size={18} /> : <CircleCheck size={18} />}</span>
      <span className="ct-toast-message">{toast.message}</span>
      <button type="button" className="ct-toast-dismiss" aria-label="Dismiss notification" onClick={() => setToast(null)}><X size={16} /></button>
      <span className="ct-toast-progress" aria-hidden="true" />
    </div>}
  </div>;
}

function HeroArt() {
  const candles = [[18, 30], [26, 40], [22, 36], [34, 52], [30, 48], [42, 64], [38, 60], [50, 78], [46, 72], [58, 92]];
  return <svg className="ct-hero-art" viewBox="0 0 360 130" preserveAspectRatio="xMaxYMid meet" aria-hidden="true" focusable="false">
    {candles.map(([h, y], index) => <g key={index} transform={`translate(${24 + index * 32} ${126 - y - h})`}>
      <rect x="8" y="-8" width="1.5" height={h + 16} rx="1" opacity=".35" fill="currentColor" />
      <rect x="2" y="0" width="13" height={h} rx="3" opacity={index % 3 === 1 ? 0.22 : 0.4} fill="currentColor" />
    </g>)}
    <path d="M10 112 C70 100 110 104 160 82 S250 58 300 40 S336 24 350 14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" opacity=".8" />
    <path d="M334 12 L350 14 L344 29" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity=".8" />
  </svg>;
}

function DurationFields({ duration, setDuration, customDuration, setCustomDuration }: { duration: number; setDuration: (value: number) => void; customDuration: number; setCustomDuration: (value: number) => void }) {
  return <div className="ct-duration">
    <span>Activation duration</span>
    <div>{[1, 2, 3, 6, 0].map((value) => <button type="button" key={value} className={duration === value ? "is-selected" : ""} onClick={() => setDuration(value)}>{value === 0 ? "Custom" : value === 1 ? "1 month" : `${value} months`}</button>)}</div>
    {duration === 0 && <label>Custom duration (months)<input type="number" min="1" max="60" value={customDuration} onChange={(event) => setCustomDuration(Math.max(1, Math.min(60, Number(event.target.value) || 1)))} /></label>}
  </div>;
}
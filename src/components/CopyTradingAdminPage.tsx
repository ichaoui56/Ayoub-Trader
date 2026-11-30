"use client";

import { useActionState, useMemo, useState } from "react";
import { Activity, CircleCheck, Clock3, Copy, Eye, EyeOff, Filter, Plus, Settings, ShieldCheck, UsersRound, X } from "lucide-react";
import { activateCustomerCopyTrading, markCopyTradingWhatsAppConfirmed, revealCopyTradingAccessKey, reviewCopyTradingAccount, updateCopyTradingSettings } from "../server/copy-trading-actions";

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

const dateLabel = (value: string | null) => value ? new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "-";

export default function CopyTradingAdminPage({ data }: { data: Data }) {
  const [tab, setTab] = useState<"applications" | "accounts" | "verifications" | "settings">("accounts");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [sort, setSort] = useState("NEWEST");
  const [selected, setSelected] = useState<Account | null>(null);
  const [modal, setModal] = useState<"details" | "approve" | "reject" | "activate" | "extend" | "reactivate" | null>(null);
  const [duration, setDuration] = useState(1);
  const [customDuration, setCustomDuration] = useState(1);
  const [manualCustomer, setManualCustomer] = useState<Customer | null>(null);
  const [manualSearch, setManualSearch] = useState("");
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [settingsState, saveSettings] = useActionState(async (_previous: { ok: boolean }, formData: FormData) => updateCopyTradingSettings(formData), { ok: false });
  const now = new Date();
  const externalApplications = data.accounts.filter((account) => account.type === "YOUR_BROKER");
  const verifications = data.accounts.filter((account) => account.type === "OUR_BROKER" || account.proofImage);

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
  }, [externalApplications, search, filter, sort, now]);

  function closeModal() { setSelected(null); setModal(null); setManualCustomer(null); setManualSearch(""); }
  function openModal(account: Account, kind: "details" | "approve" | "reject" | "extend" | "reactivate") { setSelected(account); setDuration(1); setModal(kind); }
  function openActivation() { setDuration(1); setManualSearch(""); setManualCustomer(null); setModal("activate"); }
  function expiryLabel(months: number) { const value = new Date(); value.setMonth(value.getMonth() + months); return dateLabel(value.toISOString()); }
  function statusLabel(account: Account) {
    if (account.status === "APPROVED" && !account.expiresAt) return "Inactive";
    if (account.status === "APPROVED" && account.expiresAt && new Date(account.expiresAt) <= now) return "Expired";
    if (account.status === "APPROVED" && account.expiresAt && new Date(account.expiresAt).getTime() - now.getTime() < 30 * 86400000) return "Expiring Soon";
    if (account.status === "APPROVED") return "Active";
    if (account.status === "PENDING") return "Pending Review";
    if (account.status === "SUSPENDED") return "Deactivated";
    return account.status.charAt(0) + account.status.slice(1).toLowerCase();
  }
  function remaining(value: string | null) {
    if (!value) return "-";
    const days = Math.ceil((new Date(value).getTime() - now.getTime()) / 86400000);
    if (days <= 0) return "Expired";
    return days > 30 ? `${Math.ceil(days / 30)} month(s)` : `${days} day(s)`;
  }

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
      setToast(action === "reject" ? "Application rejected." : action === "suspend" ? "Copy trading access deactivated." : action === "reactivate" ? "Copy trading access reactivated." : "Copy trading access updated.");
      closeModal();
    } catch (error) { setToast(error instanceof Error ? error.message : "The action could not be completed."); }
    finally { setBusy(false); }
  }
  async function manualActivate() {
    if (!manualCustomer) return;
    setBusy(true);
    try {
      const result = await activateCustomerCopyTrading(manualCustomer.id, duration === 0 ? customDuration : duration);
      if (!result.ok) { setToast(result.error ?? "Activation failed."); return; }
      setToast("Copy trading access activated."); closeModal();
    } catch (error) { setToast(error instanceof Error ? error.message : "Activation failed."); }
    finally { setBusy(false); }
  }
  async function confirmWhatsApp(account: Account) {
    setBusy(true);
    try { await markCopyTradingWhatsAppConfirmed(account.id); setToast("WhatsApp verification marked manually confirmed."); }
    finally { setBusy(false); }
  }

  const tabs = [["accounts", "All Accounts"], ["applications", "Applications"], ["verifications", "Verifications"], ["settings", "Settings"]] as const;

  return <div className="copy-trading-admin copy-trading-admin-refresh">
    <header className="copy-trading-admin-header"><div><p>COPY TRADING MANAGEMENT</p><h1>Copy Trading Management</h1><span>Manage customer applications, review broker account details, and control copy trading access.</span></div><div className="copy-trading-header-icon"><ShieldCheck size={22} /></div></header>

    <section className="copy-trading-admin-stats">
      {[["Total Applications", data.stats.total, "All submitted and activated records", UsersRound], ["Pending Applications", data.stats.pending, "Awaiting manual review", Clock3], ["Active Accounts", data.stats.active, "Access currently active", Activity], ["Expired Accounts", data.stats.expired, "Activation periods ended", Clock3], ["Rejected Applications", data.stats.rejected, "Applications not approved", ShieldCheck]].map(([label, value, description, Icon]) => { const IconComponent = Icon as typeof UsersRound; return <article key={String(label)}><div><span>{String(label)}</span><IconComponent size={17} /></div><strong>{String(value)}</strong><small>{String(description)}</small></article>; })}
    </section>

    <nav className="copy-trading-admin-tabs" aria-label="Copy trading sections">{tabs.map(([key, label]) => <button key={key} type="button" className={tab === key ? "is-active" : ""} onClick={() => setTab(key)}>{key === "settings" && <Settings size={15} />}{label}</button>)}</nav>

    {tab === "applications" && <section className="copy-trading-admin-panel"><div className="copy-trading-section-heading"><div><p>EXTERNAL BROKER</p><h2>Copy Trading Applications</h2></div><button type="button" className="copy-trading-primary-admin" onClick={openActivation}><Plus size={16} />Activate Copy Trading Account</button></div><div className="copy-trading-toolbar"><label className="copy-trading-search"><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search customer, email, broker, or account" /></label><label><Filter size={15} /><select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="ALL">All Applications</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option><option value="ACTIVE">Active</option><option value="EXPIRED">Expired</option></select></label><label><select value={sort} onChange={(event) => setSort(event.target.value)}><option value="NEWEST">Newest first</option><option value="OLDEST">Oldest first</option></select></label></div><div className="copy-trading-table-wrap"><table className="copy-trading-admin-table"><thead><tr><th>Customer</th><th>Broker</th><th>Account identifier</th><th>Submitted</th><th>Status</th><th>Verification</th><th>Actions</th></tr></thead><tbody>{visibleApplications.map((account) => <tr key={account.id}><td><strong>{account.customer.name}</strong><small>{account.customer.email}</small></td><td>{account.brokerName || "-"}</td><td><code>{account.accountLogin || "-"}</code></td><td>{dateLabel(account.submittedAt)}</td><td><span className="copy-trading-status">{statusLabel(account)}</span></td><td>{account.verifiedBalance !== null ? `$${account.verifiedBalance.toLocaleString()}` : "Not reviewed"}</td><td><div className="copy-trading-row-actions"><button type="button" onClick={() => openModal(account, "details")}>View</button>{account.status === "PENDING" && <><button type="button" className="success" onClick={() => openModal(account, "approve")}>Approve</button><button type="button" className="danger" onClick={() => openModal(account, "reject")}>Reject</button></>}</div></td></tr>)}</tbody></table>{visibleApplications.length === 0 && <div className="copy-trading-admin-empty"><UsersRound size={22} /><strong>No applications found</strong><span>Try changing the search or status filter.</span></div>}</div></section>}

    {tab === "accounts" && <section className="copy-trading-admin-panel">
      <div className="copy-trading-section-heading"><div><p>CUSTOMER ACCOUNTS</p><h2>All Copy Trading Accounts</h2></div><button type="button" className="copy-trading-primary-admin" onClick={openActivation}><Plus size={16} />Activate Copy Trading Account</button></div>
      <div className="copy-trading-table-wrap"><table className="copy-trading-admin-table">
        <thead><tr><th>Customer</th><th>Broker</th><th>Account identifier</th><th>Activation date</th><th>Expires</th><th>Remaining</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{data.accounts.map((account) => {
          const hasActiveAccess = account.status === "APPROVED" && Boolean(account.expiresAt && new Date(account.expiresAt) > now);
          return <tr key={account.id}>
            <td><strong>{account.customer.name}</strong><small>{account.customer.email}</small></td>
            <td>{account.brokerName || "Ayoub Trader Broker"}</td>
            <td><code>{account.accountLogin || (account.type === "OUR_BROKER" ? "Internal broker account" : "Not provided")}</code></td>
            <td>{dateLabel(account.activatedAt)}</td><td>{dateLabel(account.expiresAt)}</td><td>{remaining(account.expiresAt)}</td>
            <td><span className="copy-trading-status">{statusLabel(account)}</span></td>
            <td><div className="copy-trading-row-actions">
              <button type="button" onClick={() => openModal(account, "details")}>View</button>
              {hasActiveAccess ? <><button type="button" onClick={() => openModal(account, "extend")}>Extend</button><button type="button" className="danger" onClick={() => runReview("suspend", account)}>Deactivate</button></> : <button type="button" className="success" onClick={() => openModal(account, "reactivate")}>Activate</button>}
            </div></td>
          </tr>;
        })}</tbody>
      </table>{data.accounts.length === 0 && <div className="copy-trading-admin-empty"><ShieldCheck size={22} /><strong>No Copy Trading accounts yet</strong></div>}</div>
    </section>}

    {tab === "verifications" && <section className="copy-trading-admin-panel">
      <div className="copy-trading-section-heading copy-trading-verification-section-heading">
        <div><p>MANUAL ACCOUNT CHECKS</p><h2>Customer Verifications</h2><span>Review customer and broker details, then record your check.</span></div>
        <span className="copy-trading-verification-count">{verifications.filter((account) => !account.adminNote.includes("[WhatsApp verification manually confirmed]")).length} awaiting check</span>
      </div>
      <div className="copy-trading-verification-grid">
        {verifications.map((account) => {
          const manuallyConfirmed = account.adminNote.includes("[WhatsApp verification manually confirmed]");
          return <article className="copy-trading-verification-card" key={account.id}>
            <header className="copy-trading-verification-head">
              <div className="copy-trading-verification-customer"><span className="copy-trading-verification-avatar">{account.customer.name.slice(0, 1).toUpperCase()}</span><div><strong>{account.customer.name}</strong><small>{account.customer.email}</small><span>@{account.customer.username}</span></div></div>
              <span className={`copy-trading-verification-state ${manuallyConfirmed ? "is-confirmed" : ""}`}>{manuallyConfirmed ? <><CircleCheck size={13} />Checked</> : <><Clock3 size={13} />Needs check</>}</span>
            </header>
            <div className="copy-trading-verification-details">
              <div><span>Account type</span><strong>{account.type === "OUR_BROKER" ? "Ayoub Trader Broker" : "External broker"}</strong></div>
              {account.type === "YOUR_BROKER" && <>
                <div><span>Broker name</span><strong>{account.brokerName || "Not provided"}</strong></div>
                <div><span>Account login</span><strong>{account.accountLogin || "Not provided"}</strong></div>
                <div><span>Trading server</span><strong>{account.serverName || "Not provided"}</strong></div>
              </>}
              <div><span>Submitted</span><strong>{dateLabel(account.submittedAt)}</strong></div>
              <div><span>Application status</span><strong className={`copy-trading-verification-account-status is-${account.status.toLowerCase()}`}>{statusLabel(account)}</strong></div>
            </div>
            <div className="copy-trading-verification-review-note"><ShieldCheck size={15} /><p>{account.type === "OUR_BROKER" ? "Confirm the customer's account status directly with the broker." : "Match the account details against the broker before confirming."}</p></div>
            <footer className="copy-trading-verification-actions">
              <button type="button" onClick={() => openModal(account, "details")}>View account details</button>
              <button type="button" className={manuallyConfirmed ? "is-confirmed" : "is-primary"} disabled={busy || manuallyConfirmed} onClick={() => confirmWhatsApp(account)}>{manuallyConfirmed ? <><CircleCheck size={14} />Manually checked</> : <><ShieldCheck size={14} />Mark as checked</>}</button>
            </footer>
          </article>;
        })}
      </div>
      {verifications.length === 0 && <div className="copy-trading-admin-empty"><ShieldCheck size={22} /><strong>No accounts need verification</strong><span>Customer account checks will appear here.</span></div>}
    </section>}

    {tab === "settings" && <form action={saveSettings} className="copy-trading-settings-refresh"><section><div><p>BROKER CONFIGURATION</p><h3>Broker and contact details</h3></div><label>My broker / affiliate URL<input name="brokerUrl" type="url" defaultValue={data.settings.brokerUrl} /></label><label>WhatsApp contact URL<input name="whatsappUrl" type="url" defaultValue={data.settings.whatsappUrl} /></label></section><section><div><p>VERIFICATION SETTINGS</p><h3>Account requirements</h3></div><label>Minimum account balance ($)<input name="minBalanceRequired" type="number" min="0" step="0.01" defaultValue={data.settings.minBalanceRequired} /></label><div className="copy-trading-settings-note">Additional Copy Trading options require matching database fields and have not been invented.</div></section><div className="copy-trading-settings-save"><button type="submit" disabled={busy}>Save Changes</button>{settingsState.ok && <span>Settings saved.</span>}</div></form>}

    {modal && <div className="copy-trading-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeModal(); }}><div className="copy-trading-modal" role="dialog" aria-modal="true"><div className="copy-trading-modal-head"><div><p>COPY TRADING MANAGEMENT</p><h2>{modal === "activate" ? "Activate Copy Trading Account" : modal === "approve" ? "Approve Application" : modal === "reject" ? "Reject Application" : modal === "extend" ? "Extend Access" : modal === "reactivate" ? "Reactivate Copy Trading" : "Application Details"}</h2></div><button type="button" aria-label="Close" onClick={closeModal}><X size={18} /></button></div>

      {modal === "activate" && <><div className="copy-trading-activation"><label>Customer search<input value={manualSearch} onChange={(event) => setManualSearch(event.target.value)} placeholder="Search name or email" /></label><div className="copy-trading-customer-list">{data.eligibleCustomers.filter((customer) => `${customer.name} ${customer.email} ${customer.username}`.toLowerCase().includes(manualSearch.toLowerCase())).map((customer) => <button type="button" key={customer.id} className={manualCustomer?.id === customer.id ? "is-selected" : ""} onClick={() => setManualCustomer(customer)}><div><strong>{customer.name}</strong><small>{customer.email}</small></div><span>{customer.username}</span></button>)}</div></div><DurationFields duration={duration} setDuration={setDuration} customDuration={customDuration} setCustomDuration={setCustomDuration} />{manualCustomer && <div className="copy-trading-modal-summary"><span>Selected customer</span><strong>{manualCustomer.name}</strong><small>{manualCustomer.email}</small><span>Access expires</span><strong>{expiryLabel(duration === 0 ? customDuration : duration)}</strong></div>}<div className="copy-trading-modal-actions"><button type="button" className="secondary" onClick={closeModal}>Cancel</button><button type="button" className="primary" disabled={!manualCustomer || busy} onClick={manualActivate}>{busy ? "Activating..." : "Activate Copy Trading"}</button></div></>}

      {selected && modal !== "activate" && (
        <>
          <div className="copy-trading-details-grid">
            <div><span>Customer</span><strong>{selected.customer.name}</strong><small>{selected.customer.email}</small></div>
            {selected.type === "YOUR_BROKER" ? null : (
              <>
                <div><span>Broker</span><strong>Ayoub Trader Broker</strong></div>
                <div><span>Activation Type</span><strong>Manual activation</strong></div>
                <div><span>Activation Date</span><strong>{dateLabel(selected.activatedAt)}</strong></div>
                <div><span>Expiration Date</span><strong>{dateLabel(selected.expiresAt)}</strong></div>
              </>
            )}
            <div><span>Submitted</span><strong>{dateLabel(selected.submittedAt)}</strong></div>
            <div><span>Current status</span><strong>{statusLabel(selected)}</strong></div>
          </div>
          {modal === "details" && (
            <>
              {selected.type === "YOUR_BROKER" && (
                <section className="copy-trading-submitted-info">
                  <div className="copy-trading-submitted-heading"><p>Submitted Account Information</p><span>Four submitted fields</span></div>
                  <div className="copy-trading-submitted-grid">
                    <article><span>Broker Name</span><strong>{selected.brokerName || "Not provided"}</strong></article>
                    <article><span>Account Login</span><strong>{selected.accountLogin || "Not provided"}</strong></article>
                    <article><span>Trading Server</span><strong>{selected.serverName || "Not provided"}</strong></article>
                  </div>
                  <div className="copy-trading-sensitive">
                    <div><span>Access Key</span><button type="button" onClick={() => reveal(selected.id)}>{revealed[selected.id] ? <><EyeOff size={14} />Hide Access Key</> : <><Eye size={14} />Show Access Key</>}</button></div>
                    {revealed[selected.id] ? <div className="copy-trading-key-value"><code>{revealed[selected.id]}</code><button type="button" onClick={() => navigator.clipboard.writeText(revealed[selected.id])}><Copy size={14} />Copy</button></div> : <small>Hidden until authorized reveal.</small>}
                  </div>
                </section>
              )}
              {selected.type === "OUR_BROKER" && <div className="copy-trading-manual-note"><span>Manual activation</span><p>This customer is activated directly on Ayoub Trader Broker and did not submit external broker credentials.</p></div>}
              <div className="copy-trading-details-note"><span>Admin note</span><p>{selected.adminNote || "No administrative note recorded."}</p></div>
              <div className="copy-trading-modal-actions"><button type="button" className="secondary" onClick={closeModal}>Close</button></div>
            </>
          )}
          {(modal === "approve" || modal === "extend" || modal === "reactivate") && (
            <>
              <DurationFields duration={duration} setDuration={setDuration} customDuration={customDuration} setCustomDuration={setCustomDuration} />
              <div className="copy-trading-modal-summary"><span>{modal === "extend" ? "New expiration date" : "Calculated expiration date"}</span><strong>{expiryLabel(duration === 0 ? customDuration : duration)}</strong></div>
              <div className="copy-trading-modal-actions"><button type="button" className="secondary" onClick={closeModal}>Cancel</button><button type="button" className="primary" disabled={busy} onClick={() => runReview(modal === "extend" ? "extend" : modal === "reactivate" ? "reactivate" : "approve", selected, modal === "reactivate" ? selected.adminNote : "")}>{busy ? "Saving..." : modal === "extend" ? "Extend Access" : modal === "reactivate" ? "Reactivate Copy Trading" : "Activate Copy Trading"}</button></div>
            </>
          )}
          {modal === "reject" && (
            <>
              <label className="copy-trading-reject-reason">Rejection reason<textarea rows={4} placeholder="Optional note for the customer" id="reject-note" /></label>
              <div className="copy-trading-modal-actions"><button type="button" className="secondary" onClick={closeModal}>Cancel</button><button type="button" className="danger-primary" disabled={busy} onClick={() => { const note = (document.getElementById("reject-note") as HTMLTextAreaElement)?.value ?? ""; void runReview("reject", selected, note); }}>{busy ? "Rejecting..." : "Reject Application"}</button></div>
            </>
          )}
        </>
      )}
    </div></div>}

    {toast && <button type="button" className="copy-trading-toast" onClick={() => setToast("")}>{toast}<X size={14} /></button>}
  </div>;
}

function DurationFields({ duration, setDuration, customDuration, setCustomDuration }: { duration: number; setDuration: (value: number) => void; customDuration: number; setCustomDuration: (value: number) => void }) {
  return <div className="copy-trading-duration"><span>Activation duration</span><div>{[1, 2, 3, 6, 0].map((value) => <button type="button" key={value} className={duration === value ? "is-selected" : ""} onClick={() => setDuration(value)}>{value === 0 ? "Custom" : value === 1 ? "1 month" : `${value} months`}</button>)}</div>{duration === 0 && <label>Custom duration (months)<input type="number" min="1" max="60" value={customDuration} onChange={(event) => setCustomDuration(Math.max(1, Math.min(60, Number(event.target.value) || 1)))} /></label>}</div>;
}

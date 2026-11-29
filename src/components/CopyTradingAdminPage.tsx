"use client";

import { useRef, useState } from "react";
import { Activity, AlertTriangle, BadgeCheck, Check, CheckCircle2, ChevronDown, CircleX, Clock3, Eye, Filter, Info, Search, Settings2, ShieldCheck, UsersRound, WalletCards, X } from "lucide-react";
import type { getCopyTradingAdminData } from "../server/copy-trading-queries";
import { approveCopyTradingApplication, deactivateCopyTradingApplication, markCopyTradingUnderReview, recordCopyTradingBalanceVerification, rejectCopyTradingApplication, resumeCopyTradingApplication, updateCopyTradingSettings } from "../server/copy-trading-actions";

type Data = Awaited<ReturnType<typeof getCopyTradingAdminData>>;

function dateLabel(value: string | null) {
  return value ? new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "—";
}

export default function CopyTradingAdminPage({ data, filters }: { data: Data; filters: Record<string, string> }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const settingsDialogRef = useRef<HTMLDialogElement>(null);
  const [selectedId, setSelectedId] = useState(data.applications[0]?.id ?? "");
  const [selectedRoomIds, setSelectedRoomIds] = useState<string[]>([]);
  const [overrideEnabled, setOverrideEnabled] = useState(false);
  const [verifiedBalance, setVerifiedBalance] = useState(String(data.applications[0]?.verifiedBalance ?? ""));
  const selected = data.applications.find((application) => application.id === selectedId) ?? data.applications[0];
  const stats = [
    { label: "Total", value: data.stats.total, Icon: UsersRound, tone: "emerald" },
    { label: "Pending", value: data.stats.pending, Icon: Clock3, tone: "amber" },
    { label: "Under Review", value: data.stats.underReview, Icon: Eye, tone: "cyan" },
    { label: "Approved", value: data.stats.approved, Icon: BadgeCheck, tone: "emerald" },
    { label: "Rejected", value: data.stats.rejected, Icon: CircleX, tone: "red" },
    { label: "Active", value: data.stats.active, Icon: Activity, tone: "violet" },
  ];

  return (
    <div className="space-y-5 pb-8">
      <header className="relative isolate flex min-h-32 items-center overflow-hidden rounded-xl border border-emerald-300/10 bg-[linear-gradient(112deg,rgba(5,20,16,.98)_0%,rgba(5,20,16,.94)_48%,rgba(4,26,20,.78)_100%)] px-5 py-5 sm:px-7 sm:py-6">
        <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[56%] overflow-hidden opacity-70 sm:block" aria-hidden="true">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_75%_65%,rgba(0,225,164,.17),transparent_58%)]" />
          <div className="absolute inset-0 flex items-end justify-end gap-3 px-8 pb-5 opacity-50">
            {[22, 38, 29, 48, 41, 58, 52, 72, 65, 88, 78, 100].map((height, index) => <span key={index} className="relative block w-1.5 rounded-t-sm bg-emerald-400/50" style={{ height: `${height * 0.62}%` }}><i className="absolute -top-2 left-1/2 h-3 w-px -translate-x-1/2 bg-emerald-300/70" /></span>)}
          </div>
          <svg className="absolute inset-0 h-full w-full" viewBox="0 0 640 150" preserveAspectRatio="none" fill="none"><path d="M0 128C85 127 97 108 166 112C238 116 261 92 324 98C396 105 424 64 484 75C545 85 579 44 640 18" stroke="url(#copyTradingLine)" strokeWidth="3" /><path d="M0 128C85 127 97 108 166 112C238 116 261 92 324 98C396 105 424 64 484 75C545 85 579 44 640 18" stroke="#29f4c0" strokeOpacity=".55" strokeWidth="10" filter="url(#copyTradingGlow)" /><defs><linearGradient id="copyTradingLine" x1="0" y1="128" x2="640" y2="18" gradientUnits="userSpaceOnUse"><stop stopColor="#00a879" stopOpacity="0" /><stop offset=".48" stopColor="#00d9a1" /><stop offset="1" stopColor="#7affdd" /></linearGradient><filter id="copyTradingGlow" x="-10" y="0" width="660" height="150" filterUnits="userSpaceOnUse"><feGaussianBlur stdDeviation="6" /></filter></defs></svg>
        </div>
        <div className="relative z-10">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/15 bg-emerald-400/[.08] px-3 py-1 text-[9px] font-extrabold uppercase tracking-[.18em] text-emerald-300"><span className="size-1.5 rounded-full bg-emerald-300 shadow-[0_0_10px_#34d399]" />Copy Trading</span>
          <h1 className="mt-2 text-[2rem] font-extrabold leading-none tracking-normal text-white sm:text-[2.4rem]">Copy Trading</h1>
          <p className="mt-2 text-xs text-[#9caf9f] sm:text-sm">Manage your copy trading performance and requests.</p>
        </div>
      </header>

      <section aria-label="Copy Trading statistics" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
        {stats.map(({ label, value, Icon, tone }) => <article key={label} className={`group min-h-[104px] rounded-lg border bg-[linear-gradient(145deg,rgba(10,28,23,.95),rgba(4,15,13,.98))] p-3.5 transition duration-200 hover:-translate-y-0.5 hover:bg-[#0b211a] sm:p-4 ${tone === "amber" ? "border-amber-300/15 hover:border-amber-300/35" : tone === "cyan" ? "border-cyan-300/15 hover:border-cyan-300/35" : tone === "red" ? "border-red-300/15 hover:border-red-300/35" : tone === "violet" ? "border-violet-300/15 hover:border-violet-300/35" : "border-emerald-300/15 hover:border-emerald-300/35"}`}>
          <div className={`grid size-8 place-items-center rounded-md bg-white/[.035] ${tone === "amber" ? "text-amber-300" : tone === "cyan" ? "text-cyan-300" : tone === "red" ? "text-red-300" : tone === "violet" ? "text-violet-300" : "text-emerald-300"}`}><Icon size={17} strokeWidth={2.2} /></div>
          <div className="mt-2 flex items-end justify-between gap-2"><div><p className="text-[9px] font-bold uppercase tracking-[.11em] text-[#81968a]">{label}</p><strong className="mt-0.5 block text-[1.55rem] font-bold leading-none tabular-nums text-[#f3faf6]">{value}</strong></div><span className={`mb-0.5 size-1.5 rounded-full opacity-70 ${tone === "amber" ? "bg-amber-300" : tone === "cyan" ? "bg-cyan-300" : tone === "red" ? "bg-red-300" : tone === "violet" ? "bg-violet-300" : "bg-emerald-300"}`} /></div>
        </article>)}
      </section>

      <form className="grid gap-2 rounded-xl border border-emerald-300/10 bg-[linear-gradient(120deg,rgba(7,24,19,.93),rgba(5,17,15,.94))] p-3 sm:grid-cols-2 sm:p-3.5 xl:grid-cols-[minmax(13rem,1fr)_minmax(9rem,.62fr)_minmax(9rem,.62fr)_minmax(10rem,.72fr)_auto]" action="/dashboard/copy-trading">
        <label className="relative min-w-0"><span className="sr-only">Search by customer name, email, or account login</span><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#7e9589]" /><input name="q" defaultValue={filters.q} placeholder="Search name, email, login..." className="h-10 w-full rounded-md border border-white/[.09] bg-[#091713] pl-9 pr-3 text-xs text-white outline-none transition placeholder:text-[#788b81] focus:border-emerald-400/50 focus:ring-2 focus:ring-emerald-400/10" /></label>
        <label className="relative"><span className="sr-only">Filter by status</span><select name="status" defaultValue={filters.status ?? "all"} className="h-10 w-full appearance-none rounded-md border border-white/[.09] bg-[#091713] px-3 pr-9 text-xs text-[#d3dfd8] outline-none focus:border-emerald-400/50"><option value="all">All statuses</option><option>PENDING</option><option>NEW</option><option>UNDER_REVIEW</option><option>APPROVED</option><option>ACTIVE</option><option>PAUSED</option><option>REJECTED</option></select><ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#82978b]" /></label>
        <label className="relative"><span className="sr-only">Filter by broker</span><select name="broker" defaultValue={filters.broker ?? "all"} className="h-10 w-full appearance-none rounded-md border border-white/[.09] bg-[#091713] px-3 pr-9 text-xs text-[#d3dfd8] outline-none focus:border-emerald-400/50"><option value="all">All brokers</option>{data.brokers.map((broker) => <option key={broker}>{broker}</option>)}</select><ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#82978b]" /></label>
        <label className="relative"><span className="sr-only">Filter by registration type</span><select name="registrationType" defaultValue={filters.registrationType ?? "all"} className="h-10 w-full appearance-none rounded-md border border-white/[.09] bg-[#091713] px-3 pr-9 text-xs text-[#d3dfd8] outline-none focus:border-emerald-400/50"><option value="all">All registration types</option><option value="REFERRAL">Referral</option><option value="EXISTING_BROKER">Existing broker</option></select><ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#82978b]" /></label>
        <button className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-gradient-to-r from-emerald-400 to-teal-300 px-4 text-xs font-extrabold text-[#042019] shadow-[0_4px_18px_rgba(0,216,157,.15)] transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300"><Filter size={14} />Apply</button>
      </form>

      <section aria-label="Copy Trading applications" className="overflow-hidden rounded-xl border border-emerald-300/15 bg-[#06120f]/90 shadow-[0_12px_35px_rgba(0,0,0,.12)]">
        <div className="flex items-center justify-between border-b border-white/[.06] px-4 py-3 sm:px-5"><div><h2 className="text-sm font-bold text-[#e5efe9]">Applications</h2><p className="mt-0.5 text-[10px] text-[#82958a]">Review and manage incoming trader requests</p></div><span className="rounded border border-white/[.08] bg-white/[.025] px-2 py-1 text-[10px] tabular-nums text-[#aebdb4]">{data.stats.total} total</span></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[940px] text-left text-xs"><thead className="bg-[linear-gradient(90deg,rgba(10,48,35,.68),rgba(8,28,22,.55))] text-[9px] font-bold uppercase tracking-[.1em] text-[#9ab0a2]"><tr><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Broker</th><th className="px-4 py-3">Platform</th><th className="px-4 py-3">Account login</th><th className="px-4 py-3">Registration</th><th className="px-4 py-3">Submitted</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Actions</th></tr></thead><tbody className="divide-y divide-white/[.055]">{data.applications.map((application) => {
            const statusTone = application.status === "REJECTED" ? "border-red-400/25 bg-red-400/[.07] text-red-300" : ["PENDING", "NEW", "PAUSED"].includes(application.status) ? "border-amber-300/25 bg-amber-300/[.06] text-amber-200" : ["APPROVED", "ACTIVE", "AUTHORIZED"].includes(application.status) ? "border-emerald-300/25 bg-emerald-300/[.06] text-emerald-200" : "border-cyan-300/25 bg-cyan-300/[.06] text-cyan-200";
            return <tr key={application.id} className="transition-colors hover:bg-emerald-300/[.035]">
              <td className="px-4 py-3.5"><div className="flex min-w-0 items-center gap-2.5"><span className="grid size-8 shrink-0 place-items-center rounded-full border border-emerald-300/25 bg-[linear-gradient(145deg,#124d38,#0a2c22)] text-[11px] font-bold text-emerald-100">{application.customer.name.trim().slice(0, 1).toUpperCase()}</span><div className="min-w-0"><strong className="block truncate font-semibold text-[#e4ede7]">{application.customer.name}</strong><span className="mt-0.5 block max-w-48 truncate text-[10px] text-[#809488]">{application.customer.account?.email ?? application.customer.email ?? application.customer.phone}</span></div></div></td>
              <td className="px-4 py-3.5 text-[#c5d2ca]">{application.brokerName}</td><td className="px-4 py-3.5 text-[#c5d2ca]">{application.tradingPlatform}</td><td className="px-4 py-3.5 font-mono text-[11px] text-[#c5d2ca]">•••• {application.accountLogin?.slice(-4) || application.brokerLogin?.slice(-4) || "—"}</td><td className="px-4 py-3.5 text-[10px] text-[#b3c2b9]">{application.registrationType.replaceAll("_", " ")}</td><td className="px-4 py-3.5 whitespace-nowrap text-[10px] text-[#aebdb4]">{dateLabel(application.submittedAt)}</td><td className="px-4 py-3.5"><span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-1 text-[9px] font-bold ${statusTone}`}>{application.status.replaceAll("_", " ")}</span></td><td className="px-4 py-3.5"><button type="button" onClick={() => { setSelectedId(application.id); setVerifiedBalance(String(application.verifiedBalance ?? "")); setOverrideEnabled(false); dialogRef.current?.showModal(); }} className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-white/[.1] bg-white/[.025] px-2.5 text-[10px] font-bold text-[#d3e2d9] transition hover:border-emerald-300/35 hover:bg-emerald-300/[.07] hover:text-emerald-100"><Eye size={13} />Review</button></td>
            </tr>;
          })}</tbody></table>
        </div>
        {!data.applications.length && <p className="p-8 text-center text-sm text-[#82958a]">No Copy Trading applications match these filters.</p>}
      </section>

      {selected && (() => {
        const applicationEmail = selected.customer.account?.email ?? selected.customer.email ?? "—";
        const balanceValue = Number(verifiedBalance);
        const hasEnteredBalance = verifiedBalance.trim() !== "" && Number.isFinite(balanceValue);
        const balanceMeetsMinimum = hasEnteredBalance && balanceValue >= selected.minimumBalanceRequired;
        const currentStage = ["APPROVED", "ACTIVE", "AUTHORIZED", "REJECTED", "PAUSED"].includes(selected.status)
          ? 3
          : ["PENDING", "NEW"].includes(selected.status)
            ? 1
            : selected.balanceVerifiedAt ? 3 : 2;
        const statusTone = selected.status === "REJECTED"
          ? "border-red-300/20 bg-red-300/[.08] text-red-200"
          : ["PENDING", "NEW", "PAUSED"].includes(selected.status)
            ? "border-amber-300/20 bg-amber-300/[.08] text-amber-100"
            : ["APPROVED", "ACTIVE", "AUTHORIZED"].includes(selected.status)
              ? "border-emerald-300/20 bg-emerald-300/[.08] text-emerald-100"
              : "border-cyan-300/20 bg-cyan-300/[.08] text-cyan-100";
        const formatMoney = (amount: number) => `$${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        const balanceOverrideRequired = selected.verifiedBalance != null && selected.verifiedBalance < selected.minimumBalanceRequired && !selected.overrideById;

        return <dialog
          ref={dialogRef}
          onClose={() => setSelectedRoomIds([])}
          aria-labelledby="copy-trading-review-title"
          onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
          className="fixed inset-0 m-auto open:flex max-h-[92dvh] w-[min(1000px,calc(100%-1rem))] flex-col overflow-hidden rounded-xl border border-emerald-300/20 bg-[#06110e] p-0 text-[#edf5f0] shadow-[0_28px_110px_rgba(0,0,0,.78)] backdrop:bg-black/75 backdrop:backdrop-blur-sm"
        >
          <header className="flex shrink-0 items-center justify-between gap-4 border-b border-white/[.08] bg-[linear-gradient(115deg,rgba(8,29,22,.98),rgba(4,17,14,.98))] px-4 py-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-emerald-300/25 bg-emerald-300/[.08] text-emerald-200"><Eye size={19} /></span>
              <div className="min-w-0">
                <p className="break-all text-[9px] font-bold uppercase tracking-[.13em] leading-tight text-emerald-300">Application {selected.id}</p>
                <h2 id="copy-trading-review-title" className="mt-0.5 truncate text-lg font-bold text-white sm:text-xl">Review {selected.customer.name}</h2>
                <p className="mt-0.5 text-[11px] text-[#91a69b]">Review and process this copy trading application.</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className={`hidden rounded-full border px-2.5 py-1 text-[9px] font-bold sm:inline-flex ${statusTone}`}>{selected.status.replaceAll("_", " ")}</span>
              <button type="button" onClick={() => dialogRef.current?.close()} aria-label="Close application review" className="grid size-9 place-items-center rounded-md border border-white/[.08] text-[#9aada2] transition hover:border-white/20 hover:bg-white/[.05] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300"><X size={17} /></button>
            </div>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
            <nav aria-label="Application review progress" className="mb-5 grid grid-cols-3">
              {["Review details", "Verify balance", "Decision"].map((stage, index) => {
                const stageNumber = index + 1;
                const isComplete = currentStage > stageNumber;
                const isCurrent = currentStage === stageNumber;
                return <div key={stage} className="relative flex flex-col items-center gap-1.5 text-center">
                  {index < 2 && <span className={`absolute left-1/2 right-[-50%] top-3 h-px ${isComplete ? "bg-emerald-400/70" : "bg-white/[.12]"}`} aria-hidden="true" />}
                  <span className={`relative z-[1] grid size-6 place-items-center rounded-full border text-[10px] font-bold ${isComplete || isCurrent ? "border-emerald-300 bg-emerald-400 text-[#052019]" : "border-white/20 bg-[#0a1914] text-[#81968a]"}`}>
                    {isComplete ? <Check size={12} /> : stageNumber}
                  </span>
                  <span className={`text-[9px] font-semibold sm:text-[10px] ${isCurrent ? "text-emerald-200" : isComplete ? "text-[#afc1b6]" : "text-[#71877b]"}`}>{stage}</span>
                </div>;
              })}
            </nav>

            <div className="grid gap-4 lg:grid-cols-[minmax(245px,.78fr)_minmax(0,1.22fr)]">
              <section aria-labelledby="customer-profile-title" className="rounded-lg border border-emerald-300/[.13] bg-[linear-gradient(145deg,rgba(9,31,23,.82),rgba(5,18,15,.9))] p-4 sm:p-5">
                <div className="flex items-center gap-3">
                  <span className="grid size-12 shrink-0 place-items-center rounded-full border border-emerald-300/35 bg-emerald-300/[.08] text-lg font-bold text-emerald-100">{selected.customer.name.trim().slice(0, 1).toUpperCase()}</span>
                  <div className="min-w-0"><h3 id="customer-profile-title" className="truncate text-sm font-bold text-white">{selected.customer.name}</h3><p className="mt-1 truncate text-[10px] text-[#95a99d]">{applicationEmail}</p></div>
                </div>
                <div className="mt-4 space-y-2 border-t border-white/[.07] pt-3 text-[11px]">
                  <p className="flex items-center justify-between gap-3"><span className="text-[#81968a]">WhatsApp</span><span className="text-right text-[#d6e2da]">{selected.customer.phone || "—"}</span></p>
                  <p className="flex items-center justify-between gap-3"><span className="text-[#81968a]">Status</span><span className={`rounded-full border px-2 py-0.5 text-[9px] font-bold ${statusTone}`}>{selected.status.replaceAll("_", " ")}</span></p>
                </div>
                <div className="mt-4 border-t border-white/[.07] pt-3">
                  <h4 className="text-[9px] font-bold uppercase tracking-[.1em] text-[#9aada2]">Application summary</h4>
                  <dl className="mt-2 grid grid-cols-2 gap-2">
                    {[["Broker", selected.brokerName], ["Platform", selected.tradingPlatform], ["Account login", selected.accountLogin ? `•••• ${selected.accountLogin.slice(-4)}` : "—"], ["Registration", selected.registrationType.replaceAll("_", " ")], ["Submitted", dateLabel(selected.submittedAt)]].map(([label, value], index) => <div key={label} className={index === 4 ? "col-span-2" : "min-w-0"}>
                      <dt className="text-[9px] text-[#71877b]">{label}</dt><dd className="mt-0.5 truncate text-[10px] font-medium text-[#d8e4dc]">{value}</dd>
                    </div>)}
                  </dl>
                </div>
              </section>

              <section aria-labelledby="application-details-title" className="rounded-lg border border-white/[.08] bg-[#081611]/75 p-4 sm:p-5">
                <div className="mb-3 flex items-center gap-2"><span className="grid size-6 place-items-center rounded-md bg-emerald-300/[.08] text-emerald-300"><ShieldCheck size={14} /></span><h3 id="application-details-title" className="text-sm font-bold text-white">Application details</h3></div>
                <dl className="grid gap-x-5 sm:grid-cols-2">
                  {[["Customer ID", selected.customer.clientId], ["Email", applicationEmail], ["WhatsApp", selected.customer.phone || "—"], ["Broker", selected.brokerName], ["Platform", selected.tradingPlatform], ["Account login", selected.accountLogin ? `•••• ${selected.accountLogin.slice(-4)}` : "—"], ["Server", selected.tradingServer ?? selected.serverName ?? "—"], ["Registration type", selected.registrationType.replaceAll("_", " ")], ["Submitted", dateLabel(selected.submittedAt)], ["Required minimum", formatMoney(selected.minimumBalanceRequired)], ["Verified balance", selected.verifiedBalance == null ? "Not recorded" : formatMoney(selected.verifiedBalance)], ["Verified by", selected.balanceVerifiedBy?.username ?? "—"]].map(([label, value]) => <div key={label} className="flex min-w-0 items-start justify-between gap-3 border-b border-white/[.055] py-2 first:pt-1 sm:gap-2">
                    <dt className="shrink-0 text-[10px] text-[#83988c]">{label}</dt><dd className="min-w-0 break-words text-right text-[10px] font-medium text-[#d8e4dc]">{value}</dd>
                  </div>)}
                </dl>
              </section>
            </div>

            {(["PENDING", "NEW"].includes(selected.status)) && <form action={markCopyTradingUnderReview} className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-cyan-300/15 bg-cyan-300/[.035] px-4 py-3">
              <div><p className="text-xs font-semibold text-[#dbe9e1]">Move this request into manual review</p><p className="mt-0.5 text-[10px] text-[#81968a]">The customer will be notified that verification has started.</p></div>
              <input type="hidden" name="id" value={selected.id} /><button className="inline-flex min-h-9 items-center gap-2 rounded-md border border-cyan-300/25 px-3 text-[10px] font-bold text-cyan-100 transition hover:bg-cyan-300/[.08]"><Eye size={13} />Mark as Under Review</button>
            </form>}

            <form action={recordCopyTradingBalanceVerification} className="mt-4 rounded-lg border border-emerald-300/20 bg-[linear-gradient(135deg,rgba(8,35,25,.75),rgba(6,20,16,.86))] p-4 sm:p-5">
              <input type="hidden" name="id" value={selected.id} />
              <div className="flex items-start gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-md border border-emerald-300/20 bg-emerald-300/[.08] text-emerald-200"><WalletCards size={17} /></span>
                <div><h3 className="text-sm font-bold text-white">Manual Balance Verification</h3><p className="mt-1 text-[10px] leading-relaxed text-[#8fa398]">Enter the balance you confirmed directly on the trading account.</p></div>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <div className="rounded-md border border-white/[.08] bg-black/15 p-3">
                  <p className="text-[9px] font-bold uppercase tracking-[.08em] text-[#82978b]">Required minimum</p><p className="mt-1 text-lg font-bold tabular-nums text-[#e8f3ec]">{formatMoney(selected.minimumBalanceRequired)} <span className="text-[10px] font-medium text-[#83988c]">USD</span></p>
                </div>
                <label className="text-[10px] font-semibold text-[#aebfb5]">Verified account balance (USD)
                  <div className="relative mt-1"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-[#789084]">$</span><input name="verifiedBalance" type="number" min="0" max="100000000" step="0.01" required value={verifiedBalance} onChange={(event) => setVerifiedBalance(event.target.value)} aria-describedby="balance-feedback" className="h-10 w-full rounded-md border border-white/[.1] bg-[#06110e] pl-7 pr-3 text-sm tabular-nums text-white outline-none transition focus:border-emerald-300/50 focus:ring-2 focus:ring-emerald-300/10" /></div>
                </label>
              </div>
              <div id="balance-feedback" aria-live="polite" className={`mt-3 flex items-start gap-2 rounded-md border px-3 py-2.5 text-[10px] leading-relaxed ${!hasEnteredBalance ? "border-white/[.07] bg-white/[.02] text-[#91a69b]" : balanceMeetsMinimum ? "border-emerald-300/15 bg-emerald-300/[.05] text-emerald-100" : "border-amber-300/25 bg-amber-300/[.06] text-amber-100"}`}>
                {!hasEnteredBalance ? <Info size={14} className="mt-0.5 shrink-0" /> : balanceMeetsMinimum ? <CheckCircle2 size={14} className="mt-0.5 shrink-0" /> : <AlertTriangle size={14} className="mt-0.5 shrink-0" />}
                <p>{!hasEnteredBalance ? "Enter the verified balance to compare it with the minimum." : balanceMeetsMinimum ? "Balance meets the required minimum." : "Balance is below the required minimum. Approval requires an authorized override and a recorded reason."}</p>
              </div>
              <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-md border border-white/[.07] bg-black/10 p-3 text-[10px] text-[#c1d0c7]">
                <input type="checkbox" name="overrideApproval" checked={overrideEnabled} onChange={(event) => setOverrideEnabled(event.target.checked)} className="mt-0.5 size-4 shrink-0 accent-emerald-400" />
                <span><strong className="block font-semibold text-[#e0ece4]">Authorized balance override</strong><span className="mt-0.5 block text-[#84988d]">Enable only when an authorized exception is approved. A reason is required and saved with this verification.</span></span>
              </label>
              {overrideEnabled && <div className="mt-3 rounded-md border border-amber-300/20 bg-amber-300/[.045] p-3">
                <p className="flex items-start gap-2 text-[10px] leading-relaxed text-amber-100"><AlertTriangle size={14} className="mt-0.5 shrink-0" />{balanceMeetsMinimum ? "This exception will be recorded with the balance verification." : "This application is being approved below the normal balance requirement. An authorized reason is required before approval."}</p>
                <label className="mt-2 block text-[10px] font-semibold text-[#d1bd8b]">Override reason<input name="overrideReason" required maxLength={500} placeholder="Explain the authorized exception" className="mt-1 h-10 w-full rounded-md border border-amber-200/15 bg-[#11170f] px-3 text-xs text-white outline-none placeholder:text-[#7e8172] focus:border-amber-200/40" /></label>
              </div>}
              <label className="mt-3 block text-[10px] font-semibold text-[#aebfb5]">Verification notes<textarea name="adminNotes" maxLength={1000} defaultValue={selected.adminNotes ?? ""} placeholder="Record relevant account checks or context..." className="mt-1.5 min-h-20 w-full resize-y rounded-md border border-white/[.1] bg-[#06110e] p-3 text-xs leading-relaxed text-white outline-none placeholder:text-[#71877b] focus:border-emerald-300/40" /></label>
              <div className="mt-3 flex flex-col-reverse gap-2 border-t border-white/[.07] pt-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-[9px] text-[#71877b]">Balance and notes are recorded to the application audit trail.</p><button className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-emerald-300/25 bg-emerald-300/[.08] px-4 text-[10px] font-bold text-emerald-100 transition hover:bg-emerald-300/[.13]"><Check size={14} />Save verification</button></div>
            </form>

            {(["APPROVED", "ACTIVE", "AUTHORIZED"].includes(selected.status)) && <form action={deactivateCopyTradingApplication} className="mt-4 grid gap-2 rounded-lg border border-amber-300/20 bg-amber-300/[.035] p-4 sm:grid-cols-[1fr_auto] sm:items-end"><div><p className="text-xs font-semibold text-amber-100">Pause Copy Trading access</p><label className="mt-2 block text-[10px] text-[#aeb7a2]">Reason (optional)<input name="deactivationReason" maxLength={500} placeholder="Add context for the customer" className="mt-1 h-10 w-full rounded-md border border-white/10 bg-[#0b1a16] px-3 text-xs text-white sm:max-w-md" /></label></div><input type="hidden" name="id" value={selected.id} /><button className="min-h-10 rounded-md border border-amber-300/25 px-4 text-[10px] font-bold text-amber-100 transition hover:bg-amber-300/[.08]">Pause Copy Trading</button></form>}
            {selected.status === "PAUSED" && <div className="mt-4 rounded-lg border border-amber-300/15 bg-amber-300/[.035] p-4">
              <p className="text-xs font-semibold text-amber-100">Copy Trading access is paused</p><p className="mt-1 text-[10px] leading-relaxed text-[#91a69b]">Use Resume Copy Trading below to restore access and the customer’s entitlements to published Private Rooms.</p>
            </div>}
          </div>

          {(selected.status === "PAUSED" || !["APPROVED", "ACTIVE", "REJECTED", "PAUSED"].includes(selected.status)) && <footer className="grid shrink-0 gap-3 border-t border-white/[.09] bg-[#07140f]/[.98] px-4 py-4 sm:grid-cols-2 sm:px-6">
            {selected.status === "PAUSED" ? <div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
              <div><p className="text-[10px] font-bold text-[#e2f1e8]">Restore Copy Trading access</p><p className="mt-1 text-[10px] leading-relaxed text-[#91a69b]">The customer will regain access and published Private Rooms entitlements.</p></div>
              <form action={resumeCopyTradingApplication} onSubmit={(event) => { if (!window.confirm("Resume Copy Trading access for this customer?")) event.preventDefault(); }}><input type="hidden" name="id" value={selected.id} /><button className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-md bg-gradient-to-r from-emerald-400 to-teal-300 px-5 text-[10px] font-extrabold text-[#042019] transition hover:brightness-110 sm:w-auto"><Check size={14} />Resume Copy Trading</button></form>
            </div> : <>
              <form action={rejectCopyTradingApplication} onSubmit={(event) => { if (!window.confirm("Reject this Copy Trading application?")) event.preventDefault(); }} className="grid gap-2 rounded-lg border border-red-300/15 bg-red-300/[.025] p-3">
                <label className="text-[10px] font-semibold text-[#c5b0ae]">Rejection reason<textarea name="rejectionReason" required maxLength={1000} placeholder="Explain why this application is being rejected" className="mt-1.5 min-h-12 w-full resize-y rounded-md border border-white/[.1] bg-[#09130f] p-2.5 text-[11px] text-white outline-none placeholder:text-[#786f6d] focus:border-red-300/35" /></label>
                <input type="hidden" name="id" value={selected.id} /><button className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-red-300/25 px-4 text-[10px] font-bold text-red-200 transition hover:bg-red-300/[.07]"><X size={14} />Reject Application</button>
              </form>
              <form action={approveCopyTradingApplication} onSubmit={(event) => { if (!window.confirm("Approve this Copy Trading application and grant the selected rooms for two months?")) event.preventDefault(); }} className="flex flex-col justify-between rounded-lg border border-emerald-300/20 bg-emerald-300/[.035] p-3">
                <div><p className="text-[10px] font-bold text-[#e2f1e8]">Approve Copy Trading</p><p className="mt-1 text-[10px] leading-relaxed text-[#91a69b]">Grant Copy Trading access and a free two-month membership for the selected Private Rooms.</p>
                  <fieldset className="mt-3 rounded-md border border-white/[.08] bg-black/10 p-2.5">
                    <legend className="px-1 text-[9px] font-bold uppercase tracking-[.08em] text-[#b8c8be]">Private Rooms</legend>
                    <div className="grid max-h-36 gap-1 overflow-y-auto">
                      {data.rooms.map((room) => <label key={room.id} className="flex min-h-8 cursor-pointer items-center gap-2 rounded px-1.5 text-[10px] text-[#c5d2ca] hover:bg-white/[.035]"><input type="checkbox" name="roomIds" value={room.id} checked={selectedRoomIds.includes(room.id)} onChange={(event) => setSelectedRoomIds((current) => event.target.checked ? [...current, room.id] : current.filter((roomId) => roomId !== room.id))} className="size-3.5 shrink-0 accent-emerald-400" /><span className="min-w-0 flex-1 truncate">{room.name}</span><small className="text-[8px] text-[#71877b]">{room.category}</small></label>)}
                    </div>
                    {!data.rooms.length && <p className="py-2 text-[9px] text-amber-200">No published rooms are available to assign.</p>}
                  </fieldset>
                  {!selected.balanceVerifiedAt && <p className="mt-2 text-[9px] text-amber-200">Save a verified account balance before approval.</p>}{balanceOverrideRequired && <p className="mt-2 text-[9px] text-amber-200">A saved authorized override is required before approval.</p>}</div>
                <input type="hidden" name="id" value={selected.id} /><button disabled={!selected.balanceVerifiedAt || selected.verifiedBalance == null || balanceOverrideRequired || selectedRoomIds.length === 0} className="mt-3 inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-gradient-to-r from-emerald-400 to-teal-300 px-4 text-[10px] font-extrabold text-[#042019] shadow-[0_4px_16px_rgba(0,216,157,.12)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"><Check size={14} />Approve Copy Trading</button>
              </form>
            </>}
          </footer>}
        </dialog>;
      })()}

      <section className="relative overflow-hidden rounded-xl border border-emerald-300/20 bg-[linear-gradient(110deg,rgba(7,31,23,.95),rgba(5,18,15,.96))] p-4 shadow-[0_8px_28px_rgba(0,0,0,.12)] sm:p-5">
        <div className="pointer-events-none absolute inset-0 opacity-30" aria-hidden="true"><div className="absolute -right-12 -top-16 size-56 rounded-full border border-emerald-300/20" /><div className="absolute -right-4 -top-10 size-44 rounded-full border border-emerald-300/15" /></div>
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-center gap-3.5"><span className="grid size-11 shrink-0 place-items-center rounded-full border border-emerald-300/25 bg-emerald-300/[.07] text-emerald-200"><Settings2 size={20} /></span><div><h2 className="text-sm font-bold text-[#edf5f0]">Copy Trading Settings</h2><p className="mt-1 text-[11px] text-[#94a89c]">Configure your copy trading preferences and broker links.</p></div></div><button type="button" onClick={() => settingsDialogRef.current?.showModal()} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-emerald-300/25 bg-emerald-300/[.08] px-4 text-xs font-bold text-emerald-100 transition hover:border-emerald-200/50 hover:bg-emerald-300/[.13] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300"><Settings2 size={14} />View Settings<ChevronDown size={14} /></button></div>
      </section>

      <dialog ref={settingsDialogRef} aria-labelledby="copy-trading-settings-title" className="fixed inset-0 m-auto max-h-[min(90dvh,780px)] w-[min(680px,calc(100%-1.25rem))] overflow-y-auto rounded-xl border border-emerald-300/20 bg-[#071410] p-0 text-[#edf5f0] shadow-[0_24px_100px_rgba(0,0,0,.7)] backdrop:bg-black/75 backdrop:backdrop-blur-sm" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-white/[.08] bg-[#091a14]/95 px-5 py-4 backdrop-blur-md sm:px-6"><div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-md border border-emerald-300/20 bg-emerald-300/[.07] text-emerald-200"><Settings2 size={18} /></span><div><h2 id="copy-trading-settings-title" className="text-base font-bold">Copy Trading Settings</h2><p className="mt-1 text-[10px] text-[#8fa398]">Manage eligibility, broker details, and access.</p></div></div><button type="button" onClick={() => settingsDialogRef.current?.close()} aria-label="Close settings" className="grid size-8 shrink-0 place-items-center rounded-md text-[#90a49a] transition hover:bg-white/[.06] hover:text-white"><X size={17} /></button></div>
        <form action={updateCopyTradingSettings} className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
          <label className="text-[11px] font-semibold text-[#b8c8be]">Minimum required balance (USD)<input name="minimumBalance" type="number" min="0" step="0.01" defaultValue={data.settings.minimumBalance} required className="mt-1.5 h-10 w-full rounded-md border border-white/[.1] bg-[#091a14] px-3 text-sm text-white outline-none focus:border-emerald-300/50 focus:ring-2 focus:ring-emerald-300/10" /></label>
          <label className="text-[11px] font-semibold text-[#b8c8be]">WhatsApp number (country code)<input name="whatsappNumber" defaultValue={data.settings.whatsappNumber} className="mt-1.5 h-10 w-full rounded-md border border-white/[.1] bg-[#091a14] px-3 text-sm text-white outline-none focus:border-emerald-300/50 focus:ring-2 focus:ring-emerald-300/10" /></label>
          <label className="text-[11px] font-semibold text-[#b8c8be] sm:col-span-2">Official broker referral URL<input name="brokerReferralUrl" type="url" defaultValue={data.settings.brokerReferralUrl} className="mt-1.5 h-10 w-full rounded-md border border-white/[.1] bg-[#091a14] px-3 text-sm text-white outline-none focus:border-emerald-300/50 focus:ring-2 focus:ring-emerald-300/10" /></label>
          <label className="text-[11px] font-semibold text-[#b8c8be] sm:col-span-2">Broker promotional description<textarea name="brokerPromo" maxLength={1000} defaultValue={data.settings.brokerPromo} className="mt-1.5 min-h-24 w-full rounded-md border border-white/[.1] bg-[#091a14] p-3 text-sm leading-relaxed text-white outline-none focus:border-emerald-300/50 focus:ring-2 focus:ring-emerald-300/10" /></label>
          <label className="flex min-h-12 items-center gap-3 rounded-md border border-white/[.08] bg-white/[.02] px-3 text-[11px] text-[#c2d0c8]"><input type="checkbox" name="applicationsEnabled" defaultChecked={data.settings.applicationsEnabled} className="size-4 accent-emerald-400" /><span>Accept new applications</span></label>
          <div className="mt-1 flex flex-col-reverse gap-2 border-t border-white/[.08] pt-4 sm:col-span-2 sm:flex-row sm:justify-end"><button type="button" onClick={() => settingsDialogRef.current?.close()} className="min-h-10 rounded-md border border-white/[.1] px-4 text-xs font-semibold text-[#bdcbc2] transition hover:bg-white/[.04]">Cancel</button><button className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-gradient-to-r from-emerald-400 to-teal-300 px-5 text-xs font-extrabold text-[#042019] shadow-[0_5px_20px_rgba(0,216,157,.15)] transition hover:brightness-110"><Check size={15} />Save Copy Trading Settings</button></div>
        </form>
      </dialog>
    </div>
  );
}

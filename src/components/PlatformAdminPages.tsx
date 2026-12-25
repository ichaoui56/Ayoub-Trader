"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Activity, ArrowRight, ArrowUpRight, AtSign, BadgeCheck, Bell, CalendarDays, Camera, ChartNoAxesCombined, Check, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Crown, DoorOpen, Globe2, LayoutGrid, LockKeyhole, Mail, Palette, Pencil, Phone, Plus, Search, ShieldCheck, Table2, UserRound, Users, X } from "lucide-react";
import KpiCard from "./KpiCard";
import roomsStyles from "./RoomsManagement.module.css";
import { useAdminBreadcrumb } from "./AdminShell";
import { createPlatformCustomer, setPlatformMembership, setPlatformPrivateRoomAccess, updatePlatformCustomerProfile } from "../server/user-management-actions";
import { updateAdminAccount } from "../server/admin-actions";
import "../admin-profile.css";
import type { getPlatformRoomData, getPlatformRooms, getPlatformUserDetail, getPlatformUsers } from "../server/workspace-queries";

type PlatformUsers = Awaited<ReturnType<typeof getPlatformUsers>>;
type PlatformUser = Awaited<ReturnType<typeof getPlatformUserDetail>>;
type PlatformRoom = Awaited<ReturnType<typeof getPlatformRoomData>>;
type PlatformRooms = Awaited<ReturnType<typeof getPlatformRooms>>;
type RoomAccent = "emerald" | "blue" | "violet";

function formattedDate(value: string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}

function addCalendarMonths(date: Date, count: number) {
  const result = new Date(date);
  const day = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + count);
  result.setDate(Math.min(day, new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate()));
  return result;
}

function roomAccent(room: { category: string; id: string }): RoomAccent {
  const key = String(room.category).toUpperCase();
  if (key.includes("VIP")) return "violet";
  if (key.includes("STANDARD")) return "blue";
  if (key.includes("PRO")) return "emerald";
  let hash = 0;
  for (const char of room.id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return (["emerald", "blue", "violet"] as const)[hash % 3];
}

function initialsOf(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";
}

function statusLabel(status: string) {
  const value = String(status).toLowerCase();
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function SelectField({ children }: { children: ReactNode }) {
  return <div className="customer-select">{children}<ChevronDown size={15} aria-hidden="true" /></div>;
}

function HeroPeople() {
  return <svg viewBox="0 0 160 120" fill="currentColor" aria-hidden="true">
    <circle cx="80" cy="34" r="21" />
    <path d="M38 112c0-28 18-44 42-44s42 16 42 44z" />
    <g opacity=".6"><circle cx="30" cy="52" r="13" /><path d="M4 112c0-20 11-32 26-32 5 0 9 1 13 3-7 8-10 18-10 29z" /></g>
    <g opacity=".6"><circle cx="130" cy="52" r="13" /><path d="M156 112c0-20-11-32-26-32-5 0-9 1-13 3 7 8 10 18 10 29z" /></g>
  </svg>;
}

function PageTitle({ eyebrow, title, detail }: { eyebrow: string; title: string; detail: string }) {
  return <header className="platform-page-title"><p className="dash-eyebrow">{eyebrow}</p><h1>{title}</h1><p>{detail}</p></header>;
}

export function PlatformUsersPage({ users, rooms, filters = {}, view: initialView = "table" }: { users: PlatformUsers; rooms: { id: string; name: string }[]; view: "table" | "grid"; viewHrefs: { table: string; grid: string }; filters?: { q?: string; status?: string; privateRooms?: string; membership?: string; sort?: string; pageSize?: string } }) {
  const router = useRouter();
  const [isNavigating, startNavigation] = useTransition();
  const userFiltersForm = useRef<HTMLFormElement>(null);
  const [createState, createAction, isCreating] = useActionState(createPlatformCustomer, { success: false, message: "" });
  const [activeView, setActiveView] = useState<"table" | "grid">(initialView);
  const [newCustomer, setNewCustomer] = useState({ name: "", phone: "", email: "", roomIds: [] as string[], accessMonths: "1" });
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const { items, pagination, stats } = users;
  const from = items.length ? (pagination.page - 1) * pagination.pageSize + 1 : 0;
  const to = (pagination.page - 1) * pagination.pageSize + items.length;
  const [searchValue, setSearchValue] = useState(filters.q ?? "");

  useEffect(() => {
    setSearchValue(filters.q ?? "");
  }, [filters.q]);

  useEffect(() => {
    if (searchValue === (filters.q ?? "")) return;
    const timeout = window.setTimeout(() => {
      if (userFiltersForm.current) applyUserFilters(userFiltersForm.current);
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [searchValue, pagination.pageSize, activeView, router, filters.q]);

  function buildPageHref(page: number) {
    const params = new URLSearchParams();
    if (filters.q) params.set("q", filters.q);
    if (filters.status) params.set("status", filters.status);
    if (filters.privateRooms) params.set("privateRooms", filters.privateRooms);
    if (filters.membership) params.set("membership", filters.membership);
    if (filters.sort) params.set("sort", filters.sort);
    params.set("page", String(page));
    params.set("pageSize", String(pagination.pageSize));
    params.set("view", activeView);
    return `/dashboard/users?${params.toString()}`;
  }

  const pageNumbers: Array<number | "start-ellipsis" | "end-ellipsis"> = [];
  if (pagination.pageCount <= 7) {
    pageNumbers.push(...Array.from({ length: pagination.pageCount }, (_, index) => index + 1));
  } else {
    pageNumbers.push(1);
    if (pagination.page > 3) pageNumbers.push("start-ellipsis");
    for (let page = Math.max(2, pagination.page - 1); page <= Math.min(pagination.pageCount - 1, pagination.page + 1); page += 1) pageNumbers.push(page);
    if (pagination.page < pagination.pageCount - 2) pageNumbers.push("end-ellipsis");
    pageNumbers.push(pagination.pageCount);
  }

  function switchView(nextView: "table" | "grid") {
    setActiveView(nextView);
    const url = new URL(window.location.href);
    url.searchParams.set("view", nextView);
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }

  function applyUserFilters(form: HTMLFormElement) {
    const params = new URLSearchParams(window.location.search);
    new FormData(form).forEach((value, key) => {
      if (typeof value !== "string") return;
      if (value) params.set(key, value);
      else params.delete(key);
    });
    params.set("page", "1");
    const query = params.toString();
    startNavigation(() => router.replace(query ? `/dashboard/users?${query}` : "/dashboard/users"));
  }

  useEffect(() => {
    if (!createState.success) return;
    (document.getElementById("customer-add-modal") as HTMLDialogElement | null)?.close();
    setNewCustomer({ name: "", phone: "", email: "", roomIds: [], accessMonths: "1" });
    setNewPassword("");
    setConfirmPassword("");
  }, [createState.success]);

  return <div className="platform-page customer-management-page">
    <header className="customer-hero">
      <div className="customer-hero-icon" aria-hidden="true"><Users size={36} /></div>
      <div className="customer-hero-copy"><p>CUSTOMER MANAGEMENT</p><h1>Users</h1><span>Manage clients, memberships, and private-room access.</span></div>
      <div className="customer-hero-art" aria-hidden="true"><HeroPeople /></div>
      <button className="customer-add-button" type="button" onClick={() => (document.getElementById("customer-add-modal") as HTMLDialogElement | null)?.showModal()}><Plus size={17} />Add User</button>
    </header>

    <section className="customer-kpis" aria-label="Customer overview">
      <KpiCard name="Total Customers" value={stats.total} Icon={Users} tone="emerald" />
      <KpiCard name="Active Accounts" value={stats.activeAccounts} Icon={UserRound} tone="blue" />
      <KpiCard name="Private Rooms Members" value={stats.privateRoomMembers} Icon={DoorOpen} tone="violet" />
    </section>

    <section className="customer-toolbar">
      <form ref={userFiltersForm} className="customer-filter-form" method="get" onSubmit={(event) => { event.preventDefault(); applyUserFilters(event.currentTarget); }}>
        <label className="customer-search"><Search size={17} aria-hidden="true" /><input name="q" value={searchValue} onChange={(event) => setSearchValue(event.target.value)} placeholder="Search name, email, client ID or phone" aria-label="Search customers" /></label>
        <SelectField><select name="status" aria-label="Account status" defaultValue={filters.status ?? "all"} onChange={(event) => { if (event.currentTarget.form) applyUserFilters(event.currentTarget.form); }}><option value="all">All statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></SelectField>
        <SelectField><select name="privateRooms" aria-label="Private Rooms" defaultValue={filters.privateRooms ?? "all"} onChange={(event) => { if (event.currentTarget.form) applyUserFilters(event.currentTarget.form); }}><option value="all">Private Rooms</option><option value="enabled">Enabled</option><option value="disabled">Disabled</option></select></SelectField>
        <SelectField><select name="membership" aria-label="Membership" defaultValue={filters.membership ?? "all"} onChange={(event) => { if (event.currentTarget.form) applyUserFilters(event.currentTarget.form); }}><option value="all">All memberships</option><option value="ACTIVE">Active membership</option><option value="SUSPENDED">Suspended membership</option><option value="EXPIRED">Expired membership</option><option value="NONE">No membership</option></select></SelectField>
        <input type="hidden" name="page" value="1" /><input type="hidden" name="pageSize" value={pagination.pageSize} /><input type="hidden" name="view" value={activeView} />
      </form>
      <div className="customer-view-switcher" role="group" aria-label="Customer view">
        <button type="button" className={activeView === "table" ? "is-active" : ""} aria-pressed={activeView === "table"} onClick={() => switchView("table")}><Table2 size={15} />Table</button>
        <button type="button" className={activeView === "grid" ? "is-active" : ""} aria-pressed={activeView === "grid"} onClick={() => switchView("grid")}><LayoutGrid size={15} />Cards</button>
      </div>
    </section>

    <section className={`customer-results customer-results-view customer-view-${activeView}`} aria-busy={isNavigating}>
      <header className="customer-results-heading"><div><p><i className="customer-dot" aria-hidden="true" />Customer directory</p><h2>All customers</h2></div><span>{items.length} shown / {pagination.total} total</span></header>
      {items.length ? activeView === "table" ? <div className="customer-table-wrap"><table className="customer-table"><thead><tr><th scope="col">Customer</th><th scope="col">Email</th><th scope="col">Username</th><th scope="col">Private Rooms</th><th scope="col">Account</th><th scope="col">Registered</th><th scope="col">Actions</th></tr></thead><tbody>{items.map((user) => <tr key={user.id}><td><div className="customer-person">{user.profileImage ? <img src={user.profileImage} alt="" /> : <span aria-hidden="true">{initialsOf(user.name)}</span>}<div><strong>{user.name}</strong><small>{user.phone}</small></div></div></td><td className="customer-table-email" title={user.email}>{user.email}</td><td><span className="customer-client-id">{user.username}</span></td><td><span className={`customer-access ${user.rooms.length ? "is-on" : ""}`}>{user.rooms.length ? `${user.rooms.length} Room${user.rooms.length === 1 ? "" : "s"}` : "None"}</span></td><td><span className={`customer-status is-${String(user.accountStatus).toLowerCase()}`}>{statusLabel(user.accountStatus)}</span></td><td>{formattedDate(user.createdAt)}</td><td><Link className="customer-details-link" href={`/dashboard/users/${user.id}`}>View <ArrowRight size={14} /></Link></td></tr>)}</tbody></table></div> : <div className="customer-grid">{items.map((user) => <article className="customer-grid-card" key={user.id}><header className="customer-grid-card-head"><div className="customer-person">{user.profileImage ? <img className="customer-grid-avatar" src={user.profileImage} alt="" /> : <span className="customer-grid-avatar" aria-hidden="true">{initialsOf(user.name)}</span>}<div><strong>{user.name}</strong><small>@{user.username}</small></div></div><span className={`customer-status is-${String(user.accountStatus).toLowerCase()}`}>{statusLabel(user.accountStatus)}</span></header><p className="customer-grid-email" title={user.email}>{user.email}</p><div className="customer-grid-id"><span>Client ID</span><strong>{user.clientId}</strong></div><dl className="customer-grid-facts"><div><dt>Registered</dt><dd>{formattedDate(user.createdAt)}</dd></div><div><dt>Membership</dt><dd><span className={`customer-status ${user.activeMembership ? "is-active" : "is-inactive"}`}>{user.activeMembership ? "Active" : "Inactive"}</span></dd></div><div><dt>Private rooms</dt><dd><span className={`customer-access ${user.rooms.length ? "is-on" : ""}`}>{user.rooms.length ? user.rooms.length : "None"}</span></dd></div></dl><footer className="customer-grid-card-footer"><span>{user.phone || "No phone"}</span><Link className="customer-details-link" href={`/dashboard/users/${user.id}`}>View profile <ArrowRight size={14} /></Link></footer></article>)}</div> : <div className="customer-empty-state"><UserRound size={26} /><strong>No users found</strong><span>The search or filters returned no matching customers.</span>{(filters.q || filters.status || filters.privateRooms || filters.membership) ? <Link href="/dashboard/users" className="customer-details-link">Reset filters</Link> : null}</div>}
    </section>

    <div className="customer-pagination">
      <p>Showing {from}–{to} of {pagination.total.toLocaleString()} customers</p>
      <form className="customer-page-size" method="get" aria-label="Users per page">
        {filters.q ? <input type="hidden" name="q" value={filters.q} /> : null}{filters.status ? <input type="hidden" name="status" value={filters.status} /> : null}{filters.privateRooms ? <input type="hidden" name="privateRooms" value={filters.privateRooms} /> : null}{filters.membership ? <input type="hidden" name="membership" value={filters.membership} /> : null}{filters.sort ? <input type="hidden" name="sort" value={filters.sort} /> : null}<input type="hidden" name="page" value="1" /><input type="hidden" name="view" value={activeView} /><label><span>Rows</span><select name="pageSize" defaultValue={pagination.pageSize} onChange={(event) => event.currentTarget.form?.requestSubmit()}><option value="12">12</option><option value="24">24</option><option value="48">48</option></select></label>
      </form>
      {pagination.pageCount > 1 ? <nav aria-label="Customer pagination"><Link href={buildPageHref(Math.max(1, pagination.page - 1))} className="customer-page-arrow" aria-label="Previous page" aria-disabled={pagination.page <= 1} tabIndex={pagination.page <= 1 ? -1 : undefined}><ChevronLeft size={15} /></Link>{pageNumbers.map((page) => typeof page === "number" ? <Link key={page} href={buildPageHref(page)} className={page === pagination.page ? "is-current" : ""} aria-current={page === pagination.page ? "page" : undefined}>{page}</Link> : <span className="customer-pagination-ellipsis" key={page} aria-hidden="true">&hellip;</span>)}<Link href={buildPageHref(Math.min(pagination.pageCount, pagination.page + 1))} className="customer-page-arrow" aria-label="Next page" aria-disabled={pagination.page >= pagination.pageCount} tabIndex={pagination.page >= pagination.pageCount ? -1 : undefined}><ChevronRight size={15} /></Link></nav> : null}
    </div>

    <dialog id="customer-add-modal" className="customer-add-modal" aria-labelledby="customer-add-title" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <header className="customer-modal-head"><div><p>Customer management</p><h2 id="customer-add-title">Add a new user</h2></div><button type="button" onClick={() => (document.getElementById("customer-add-modal") as HTMLDialogElement | null)?.close()} aria-label="Close"><X size={18} /></button></header>
      <form id="customer-create-form" action={createAction} className="customer-add-form" noValidate>
        <label>Full name<input name="name" value={newCustomer.name} onChange={(event) => setNewCustomer((current) => ({ ...current, name: event.target.value }))} maxLength={120} required /></label>
        <label>Phone number<input name="phone" type="tel" value={newCustomer.phone} onChange={(event) => setNewCustomer((current) => ({ ...current, phone: event.target.value }))} maxLength={40} required /></label>
        <label>Email address<input name="email" type="email" value={newCustomer.email} onChange={(event) => setNewCustomer((current) => ({ ...current, email: event.target.value }))} maxLength={254} required /></label>
        <label>Password<input name="password" type="password" minLength={10} maxLength={128} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required /></label>
        <label>Confirm password<input name="confirmPassword" type="password" maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required /></label>
        {rooms.length ? <fieldset><legend>Room access</legend>{rooms.map((room) => <label key={room.id}><input type="checkbox" name="roomIds" value={room.id} checked={newCustomer.roomIds.includes(room.id)} onChange={(event) => setNewCustomer((current) => ({ ...current, roomIds: event.target.checked ? [...current.roomIds, room.id] : current.roomIds.filter((id) => id !== room.id) }))} />{room.name}</label>)}</fieldset> : null}
        <label>Access duration (months)<input name="accessMonths" type="number" min="1" max="120" value={newCustomer.accessMonths} onChange={(event) => setNewCustomer((current) => ({ ...current, accessMonths: event.target.value }))} /></label>
        {createState.message ? <p className="customer-create-feedback" role={createState.success ? "status" : "alert"}>{createState.message}</p> : null}
        <footer className="customer-create-footer"><button type="button" onClick={() => (document.getElementById("customer-add-modal") as HTMLDialogElement | null)?.close()}>Cancel</button><button type="submit" disabled={isCreating}>Create user</button></footer>
      </form>
    </dialog>
  </div>;
}

export function PlatformUserDetailPage({ user }: { user: PlatformUser }) {
  const [membershipAdjustment, setMembershipAdjustment] = useState<"add" | "reduce">("add");
  const [membershipMonths, setMembershipMonths] = useState("1");
  const [profileState, profileAction, isSavingProfile] = useActionState(updatePlatformCustomerProfile, { success: false, message: "" });
  const [membershipState, membershipAction, isSavingMembership] = useActionState(setPlatformMembership, { success: false, message: "" });
  useAdminBreadcrumb(user.name);
  const now = new Date();
  const latestMembership = user.memberships[0];
  const activeMembership = user.memberships.find((membership) => membership.status === "ACTIVE" && new Date(membership.startsAt) <= now && new Date(membership.expiresAt) > now);
  const accountStatus = user.isActive ? "ACTIVE" : "INACTIVE";
  const copyAccount = user.copyTradingAccount;
  const copyStatus = copyAccount?.status === "PENDING" ? "Pending"
    : copyAccount?.status === "REJECTED" ? "Rejected"
      : copyAccount?.status === "SUSPENDED" ? "Suspended"
        : copyAccount?.status === "APPROVED" && copyAccount.expiresAt && new Date(copyAccount.expiresAt) > now ? "Active"
          : "Inactive";
  const membershipStatus = latestMembership
    ? latestMembership.status === "SUSPENDED" ? "Suspended"
      : latestMembership.status === "ACTIVE" && new Date(latestMembership.startsAt) <= now && new Date(latestMembership.expiresAt) > now ? "Active"
        : "Expired"
    : "Inactive";
  const assignedRoomIds = new Set(user.roomAccesses.map((access) => access.roomId));
  const assignedRooms = user.availableRooms.filter((room) => assignedRoomIds.has(room.id));
  const activeRoomCount = user.availableRooms.filter((room) => room.isPublished && assignedRoomIds.has(room.id)).length;
  const daysRemaining = activeMembership ? Math.max(0, Math.ceil((new Date(activeMembership.expiresAt).getTime() - now.getTime()) / 86_400_000)) : 0;
  const durationMonths = Number(membershipMonths);
  const validDuration = Number.isInteger(durationMonths) && durationMonths >= 1 && durationMonths <= 120;
  const periodStart = activeMembership ? new Date(activeMembership.startsAt) : now;
  const currentExpiry = activeMembership ? new Date(activeMembership.expiresAt) : null;
  const candidateExpiry = addCalendarMonths(currentExpiry ?? now, membershipAdjustment === "add" ? durationMonths : -durationMonths);
  const previewExpiry = activeMembership && membershipAdjustment === "reduce" && candidateExpiry < periodStart ? periodStart : candidateExpiry;
  const previewDays = validDuration ? Math.max(0, Math.ceil((previewExpiry.getTime() - periodStart.getTime()) / 86_400_000)) : 0;
  const activityItems = [
    { date: user.createdAt, label: "Customer account created", detail: "Account registered" },
    ...user.memberships.map((membership) => ({ date: membership.createdAt, label: "Membership updated", detail: `${statusLabel(membership.status)} · until ${formattedDate(membership.expiresAt)}` })),
    ...(copyAccount ? [{ date: copyAccount.submittedAt, label: "Copy Trading account submitted", detail: copyAccount.type === "OUR_BROKER" ? "Ayoub Trader Broker" : copyAccount.brokerName || "External broker" }] : []),
    ...user.roomAccesses.map((access) => ({ date: access.createdAt, label: "Private Room access granted", detail: access.room.name })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 8);

  useEffect(() => {
    if (profileState.success) {
      (document.getElementById("customer-profile-edit-form") as HTMLFormElement | null)?.reset();
      (document.getElementById("customer-profile-edit") as HTMLDialogElement | null)?.close();
    }
  }, [profileState.success]);

  useEffect(() => {
    if (membershipState.success) {
      (document.getElementById("customer-membership-edit-form") as HTMLFormElement | null)?.reset();
      (document.getElementById("customer-membership-edit") as HTMLDialogElement | null)?.close();
      setMembershipAdjustment("add");
      setMembershipMonths("1");
    }
  }, [membershipState]);

  return <div className="platform-page customer-detail-page">
    <header className="customer-profile-header">
      <div className="customer-profile-person">
        <span className="customer-profile-avatar">{user.profileImage ? <img src={user.profileImage} alt="" /> : user.name.slice(0, 1).toUpperCase()}</span>
        <div className="customer-profile-copy"><span className={`customer-status is-${accountStatus.toLowerCase()}`}><CircleCheck size={13} />{statusLabel(accountStatus)}</span><h1>{user.name}</h1>
          <div className="customer-profile-meta"><span><Mail size={14} />{user.email}</span><span><CalendarDays size={14} />Joined {formattedDate(user.createdAt)}</span><span><UserRound size={14} />User ID: {user.clientId}</span></div>
          <p>@{user.username}</p>
        </div>
      </div>
      <div className="customer-profile-actions"><Link className="customer-profile-activity" href="#activity"><Activity size={16} />View Activity</Link><span className="customer-hero-chart" aria-hidden="true"><svg viewBox="0 0 360 112" fill="none"><path d="M0 94 28 82l20 7 28-23 23 10 25-35 22 17 24-31 23 18 26-28 22 13 25-30 27 13 27-22 20 9" stroke="currentColor" strokeWidth="2" /><path d="M8 104v-8m18 3V88m18 14V78m18 22V72m18 25V83m18 17V65m18 24V57m18 29V61m18 22V45m18 24V38m18 26V43m18 16V29m18 24V34m18 18V24m18 10V16m18 13V9m18 15V1" stroke="currentColor" strokeWidth="4" strokeLinecap="round" /></svg></span>
      </div>
    </header>

    <section id="account-overview" className="customer-detail-panel customer-overview-panel">
      <div className="customer-panel-head"><div className="customer-section-mark is-blue"><LayoutGrid size={18} /></div><div><h2>Account Overview</h2><p>Key statistics at a glance.</p></div></div>
      <div className="customer-overview-grid">
        <article><span className="customer-overview-icon is-green"><Users size={18} /></span><div><small>Total Rooms Access</small><strong>{activeRoomCount}</strong><span>Assigned rooms</span></div><svg viewBox="0 0 100 34" aria-hidden="true"><path d="M1 29c12 0 11-11 24-8s15-12 26-8 12 7 22-1 16-6 26-10" /></svg></article>
        <article><span className="customer-overview-icon is-blue"><ChartNoAxesCombined size={18} /></span><div><small>Copy Trading Status</small><strong>{copyStatus}</strong><span>{copyAccount ? "Separate membership" : "Not enrolled"}</span></div><svg viewBox="0 0 100 34" aria-hidden="true"><path d="M1 29c12 0 11-11 24-8s15-12 26-8 12 7 22-1 16-6 26-10" /></svg></article>
        <article><span className="customer-overview-icon is-violet"><CalendarDays size={18} /></span><div><small>Member Since</small><strong>{formattedDate(user.createdAt)}</strong><span>Customer account</span></div><svg viewBox="0 0 100 34" aria-hidden="true"><path d="M1 29c12 0 11-11 24-8s15-12 26-8 12 7 22-1 16-6 26-10" /></svg></article>
        <article><span className="customer-overview-icon is-gold"><Crown size={18} /></span><div><small>Account Level</small><strong>{activeMembership ? "Member" : "Standard"}</strong><span>{user.isActive ? "Account active" : "Account inactive"}</span></div><svg viewBox="0 0 100 34" aria-hidden="true"><path d="M1 29c12 0 11-11 24-8s15-12 26-8 12 7 22-1 16-6 26-10" /></svg></article>
      </div>
    </section>

    <div className="customer-detail-grid">
      <div className="customer-detail-column">
        <section id="personal" className="customer-detail-panel customer-personal-panel">
          <div className="customer-panel-head"><div className="customer-section-mark"><UserRound size={18} /></div><div><h2>Personal Information</h2><p>Contact details and customer information.</p></div><button className="customer-outline-action" type="button" onClick={() => (document.getElementById("customer-profile-edit") as HTMLDialogElement | null)?.showModal()}><Pencil size={14} />Edit</button></div>
          <dl className="customer-detail-facts customer-personal-facts"><div><span className="customer-fact-icon"><Mail size={16} /></span><span><dt>Email</dt><dd>{user.email}</dd></span></div><div><span className="customer-fact-icon"><Phone size={16} /></span><span><dt>Phone</dt><dd>{user.phone}</dd></span></div><div><span className="customer-fact-icon"><AtSign size={16} /></span><span><dt>Username</dt><dd>@{user.username}</dd></span></div><div><span className="customer-fact-icon"><CalendarDays size={16} /></span><span><dt>Registered</dt><dd>{formattedDate(user.createdAt)}</dd></span></div></dl>
        </section>

        <section id="memberships" className="customer-detail-panel customer-membership-panel">
          <div className="customer-panel-head"><div className="customer-section-mark is-gold"><Crown size={18} /></div><div><h2>Memberships &amp; Access</h2><p>Set the customer&apos;s membership period.</p></div></div>
          {latestMembership ? <div className="customer-membership-current"><span className="customer-membership-emblem"><Crown size={24} /></span><div><strong>Private Rooms Membership</strong><small>{activeMembership ? `Valid until ${formattedDate(activeMembership.expiresAt)}` : `Period ended ${formattedDate(latestMembership.expiresAt)}`}</small><small>Started {formattedDate(latestMembership.startsAt)}</small></div><span className={`customer-status is-${membershipStatus.toLowerCase()}`}>{membershipStatus}</span></div> : <p className="customer-inline-empty">No membership history.</p>}
          {activeMembership ? <p className="customer-membership-remaining">{daysRemaining} days remaining</p> : null}
          <button className="customer-panel-action customer-membership-open" type="button" onClick={() => { setMembershipAdjustment("add"); setMembershipMonths("1"); (document.getElementById("customer-membership-edit") as HTMLDialogElement | null)?.showModal(); }}><CalendarDays size={15} />Update Access</button>
        </section>

      </div>

      <div className="customer-detail-column">
        <section id="rooms" className="customer-detail-panel customer-rooms-panel">
          <div className="customer-panel-head"><div className="customer-section-mark is-blue"><DoorOpen size={18} /></div><div><h2>Private Rooms</h2><p>Room access assigned to this customer.</p></div><span className="customer-panel-count">{assignedRooms.length} {assignedRooms.length === 1 ? "Room" : "Rooms"}</span></div>
          {activeMembership && user.isActive ? <form action={setPlatformPrivateRoomAccess} className="customer-room-access-form"><input type="hidden" name="customerId" value={user.id} /><fieldset className="customer-room-access-picker"><legend><span>Manage room access</span><small>Select the rooms this customer can enter.</small></legend><div className="customer-room-access-options">{user.availableRooms.map((room) => <label className="customer-room-access-option" key={room.id}><input type="checkbox" name="roomIds" value={room.id} defaultChecked={assignedRoomIds.has(room.id)} /><span className="customer-room-option-icon" aria-hidden="true"><DoorOpen size={16} /></span><span className="customer-room-option-copy"><strong>{room.name}</strong><small>{room.isPublished ? "Published room" : "Unpublished room"}</small></span><span className="customer-room-option-check" aria-hidden="true"><Check size={14} /></span></label>)}</div></fieldset><button className="customer-panel-action" type="submit"><Check size={15} />Save room access</button></form> : <p className="customer-inline-empty">A valid membership and active account are required to grant room access.</p>}
          <Link className="customer-panel-link" href="/dashboard/rooms">View All Rooms <ArrowRight size={15} /></Link>
        </section>

        <section id="copy-trading" className={`customer-detail-panel customer-copy-panel is-${copyStatus.toLowerCase()}`}>
          <div className="customer-panel-head"><div className="customer-section-mark is-teal"><ChartNoAxesCombined size={18} /></div><div><h2>Copy Trading Status</h2><p>Your copy trading membership.</p></div></div>
          <div className="customer-copy-highlight"><span className="customer-copy-check"><ShieldCheck size={24} /></span><div><strong>Copy Trading {copyStatus}</strong><small>{copyAccount?.activatedAt ? `Activated on ${formattedDate(copyAccount.activatedAt)}` : copyAccount?.submittedAt ? `Submitted on ${formattedDate(copyAccount.submittedAt)}` : "No Copy Trading account"}</small></div><span className={`customer-status is-copy-${copyStatus.toLowerCase()}`}>{copyStatus}</span></div>
          {copyAccount ? <dl className="customer-copy-facts"><div><dt>Membership Plan</dt><dd>{copyAccount.type === "OUR_BROKER" ? "Ayoub Trader Broker" : "External Broker"}</dd></div><div><dt>Subscription</dt><dd>{copyAccount.activatedAt ? `${formattedDate(copyAccount.activatedAt)}${copyAccount.expiresAt ? ` – ${formattedDate(copyAccount.expiresAt)}` : ""}` : "Awaiting activation"}</dd></div>{copyAccount.brokerName ? <div><dt>Broker</dt><dd>{copyAccount.brokerName}</dd></div> : null}{copyAccount.accountLogin ? <div><dt>Account login</dt><dd>{copyAccount.accountLogin}</dd></div> : null}{copyAccount.serverName ? <div><dt>Server</dt><dd>{copyAccount.serverName}</dd></div> : null}{copyAccount.verifiedBalance !== null ? <div><dt>Verified balance</dt><dd>${copyAccount.verifiedBalance.toLocaleString("en-US", { maximumFractionDigits: 2 })}</dd></div> : null}</dl> : <p className="customer-inline-empty">No Copy Trading application or membership yet.</p>}
          <Link className="customer-panel-link" href="/dashboard/copy-trading">Manage Plan <ArrowRight size={15} /></Link>
        </section>

        <section id="activity" className="customer-detail-panel customer-activity-panel">
          <div className="customer-panel-head"><div className="customer-section-mark"><Activity size={18} /></div><div><h2>Recent Activity</h2><p>Account and service history.</p></div></div>
          <div className="customer-activity-list">{activityItems.map((item, index) => <article key={`${item.date}-${item.label}-${index}`}><span className="customer-activity-dot" /><div><strong>{item.label}</strong><small>{item.detail}</small></div><time dateTime={item.date}>{formattedDate(item.date)}</time></article>)}</div>
        </section>
      </div>
    </div>

    <dialog id="customer-profile-edit" className="customer-profile-edit-modal" aria-labelledby="customer-profile-edit-title" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <header className="customer-modal-head"><div><p>Customer information</p><h2 id="customer-profile-edit-title">Edit customer details</h2></div><button type="button" onClick={() => (document.getElementById("customer-profile-edit") as HTMLDialogElement | null)?.close()} aria-label="Close"><X size={18} /></button></header>
      <form id="customer-profile-edit-form" action={profileAction} className="customer-profile-edit-form">
        <input type="hidden" name="customerId" value={user.id} />
        <label>Full name<input name="name" defaultValue={user.name} required maxLength={120} /></label>
        <label>Email<input name="email" type="email" defaultValue={user.email} required maxLength={254} /></label>
        <label>Phone<input name="phone" type="tel" defaultValue={user.phone} required maxLength={40} /></label>
        <label>Username<input name="username" defaultValue={user.username} required minLength={3} maxLength={30} /></label>
        <label>New password (optional)<input name="newPassword" type="password" autoComplete="new-password" minLength={10} maxLength={128} /></label>
        <label>Confirm new password<input name="confirmPassword" type="password" autoComplete="new-password" minLength={10} maxLength={128} /></label>
        {profileState.message ? <p role={profileState.success ? "status" : "alert"}>{profileState.message}</p> : null}
        <footer><button type="button" onClick={() => (document.getElementById("customer-profile-edit") as HTMLDialogElement | null)?.close()}>Cancel</button><button type="submit" disabled={isSavingProfile}>{isSavingProfile ? "Saving…" : "Save changes"}</button></footer>
      </form>
    </dialog>

    <dialog id="customer-membership-edit" className="customer-profile-edit-modal customer-membership-edit-modal" aria-labelledby="customer-membership-edit-title" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <header className="customer-modal-head"><div><p>Private room access</p><h2 id="customer-membership-edit-title">Update membership duration</h2></div><button type="button" onClick={() => (document.getElementById("customer-membership-edit") as HTMLDialogElement | null)?.close()} aria-label="Close"><X size={18} /></button></header>
      <form id="customer-membership-edit-form" action={membershipAction} className="customer-profile-edit-form customer-membership-edit-form">
        <input type="hidden" name="customerId" value={user.id} />
        <input type="hidden" name="adjustment" value={membershipAdjustment} />
        <fieldset className="customer-membership-adjustment" aria-label="Duration adjustment">
          <button type="button" aria-pressed={membershipAdjustment === "add"} className={membershipAdjustment === "add" ? "is-selected" : ""} onClick={() => setMembershipAdjustment("add")}>Add months</button>
          <button type="button" aria-pressed={membershipAdjustment === "reduce"} className={membershipAdjustment === "reduce" ? "is-selected" : ""} disabled={!activeMembership} onClick={() => setMembershipAdjustment("reduce")}>Reduce months</button>
        </fieldset>
        <label>Months<input name="months" type="number" min="1" max="120" value={membershipMonths} onChange={(event) => setMembershipMonths(event.target.value)} required /></label>
        <section className="customer-membership-preview" aria-live="polite">
          <div><span>Current expiry</span><strong>{currentExpiry ? formattedDate(currentExpiry.toISOString()) : "No active access"}</strong></div>
          <div><span>New expiry</span><strong>{validDuration ? formattedDate(previewExpiry.toISOString()) : "Enter 1 to 120 months"}</strong></div>
          <p>{validDuration ? `${previewDays} days total · ${formattedDate(periodStart.toISOString())} to ${formattedDate(previewExpiry.toISOString())}` : "Choose a valid duration to preview the full access period."}</p>
        </section>
        {membershipState.message ? <p role={membershipState.success ? "status" : "alert"}>{membershipState.message}</p> : null}
        <footer><button type="button" onClick={() => (document.getElementById("customer-membership-edit") as HTMLDialogElement | null)?.close()}>Cancel</button><button type="submit" disabled={isSavingMembership || !validDuration}>{isSavingMembership ? "Saving…" : "Save access"}</button></footer>
      </form>
    </dialog>
  </div>;
}

export function PlatformRoomsPage({ rooms }: { rooms: PlatformRooms }) {
  const publishedRooms = rooms.filter((room) => room.isPublished).length;
  const activeMemberships = rooms.reduce((total, room) => total + room.membersCount, 0);

  return <div className={`platform-page private-rooms-page ${roomsStyles.page}`}>
    <header className={roomsStyles.hero}>
      <div className={roomsStyles.heroCopy}>
        <p className={roomsStyles.eyebrow}>Rooms management</p>
        <h1 className={roomsStyles.heroTitle}>Manage Your Private Trading Spaces</h1>
        <p className={roomsStyles.heroSubtitle}>Create and manage your trading rooms, and track their activity in real-time.</p>
      </div>
      <div className={roomsStyles.heroArt} aria-hidden="true" />
      <Link className={roomsStyles.addButton} href="/dashboard/rooms/new"><Plus size={17} />Add Room</Link>
    </header>

    <section className={roomsStyles.kpis} aria-label="Private room overview">
      <KpiCard name="Total Rooms" value={rooms.length} Icon={DoorOpen} subName="Managed private spaces" tone="emerald" />
      <KpiCard name="Published Rooms" value={publishedRooms} Icon={BadgeCheck} subName="Available to eligible members" tone="blue" />
      <KpiCard name="Active Memberships" value={activeMemberships} Icon={Users} subName="Active and unexpired" tone="violet" />
    </section>

    {rooms.length ? <section className={roomsStyles.grid} aria-label="Private rooms">
      {rooms.map((room) => <article className={roomsStyles.card} data-accent={roomAccent(room)} key={room.id}>
        <div
          className={roomsStyles.cover}
          data-has-cover={room.coverImage ? "true" : undefined}
          style={room.coverImage ? ({ "--room-cover": `url(${JSON.stringify(room.coverImage)})` } as CSSProperties) : undefined}
        >
          <span className={roomsStyles.coverIcon} aria-hidden="true"><DoorOpen size={23} /></span>
          <span className={`${roomsStyles.status} ${room.isPublished ? roomsStyles.statusPublished : roomsStyles.statusUnpublished}`}>
            <i aria-hidden="true" />{room.isPublished ? "Published" : "Unpublished"}
          </span>
        </div>
        <div className={roomsStyles.cardBody}>
          <p className={roomsStyles.category}><i aria-hidden="true" />{room.category} room</p>
          <h2 className={roomsStyles.roomName}>{room.name}</h2>
          <p className={roomsStyles.description}>{room.description || "No description added."}</p>
          <div className={roomsStyles.stats}>
            <div className={roomsStyles.stat}>
              <span className={roomsStyles.statIcon}><Users size={16} /></span>
              <span className={roomsStyles.statCopy}><strong>{room.membersCount.toLocaleString()}</strong><small>Active members</small></span>
            </div>
            <div className={roomsStyles.stat}>
              <span className={roomsStyles.statIcon}><LockKeyhole size={15} /></span>
              <span className={roomsStyles.statCopy}><strong>{room.isPublished ? "Available" : "Hidden"}</strong><small>Room access</small></span>
            </div>
          </div>
          <Link className={roomsStyles.manageButton} href={`/dashboard/rooms/${room.slug}`}>Manage Room <ArrowUpRight size={15} /></Link>
        </div>
      </article>)}
    </section> : <section className={roomsStyles.empty}>
      <span className={roomsStyles.emptyIcon}><DoorOpen size={22} /></span>
      <h2>No private rooms yet</h2>
      <p>Create a room to start organizing private trading updates and member access.</p>
      <Link className={roomsStyles.emptyAction} href="/dashboard/rooms/new"><Plus size={15} />Add your first room</Link>
    </section>}
  </div>;
}

export function PlatformRoomPage({ room }: { room: PlatformRoom }) {
  return <div className="platform-page"><PageTitle eyebrow={`${room.category} room`} title={room.name} detail={room.description} /><section className="dash-panel"><h2>Room members</h2>{room.members.length ? room.members.map((member) => <article key={member.id}><Link href={`/dashboard/users/${member.id}`}><strong>{member.name}</strong></Link><span>{member.email ?? ""}</span></article>) : <p>No active members.</p>}</section></div>;
}

export function AdminSettingsPage({ username, email }: { username: string; email: string | null }) {
  return <div className="platform-page"><PageTitle eyebrow="System" title="Settings" detail="Platform configuration and account security." /><dl className="platform-details"><div><dt>Username</dt><dd>{username}</dd></div><div><dt>Email</dt><dd>{email ?? "No email configured"}</dd></div></dl></div>;
}

export function AdminProfilePage({ admin, stats }: {
  admin: { username: string; email: string | null; firstName: string; lastName: string; profileImage: string | null; isActive: boolean; createdAt: string; role: string };
  stats: { totalUsers: number; totalSessions: number };
}) {
  const router = useRouter();
  const [firstName, setFirstName] = useState(admin.firstName);
  const [lastName, setLastName] = useState(admin.lastName);
  const [username, setUsername] = useState(admin.username);
  const [email, setEmail] = useState(admin.email ?? "");
  const [profileImage, setProfileImage] = useState(admin.profileImage);
  const [currentPassword, setCurrentPassword] = useState("");
  const [uploading, setUploading] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const fullName = `${admin.firstName} ${admin.lastName}`.trim() || admin.username;
  const initials = `${admin.firstName?.[0] ?? ""}${admin.lastName?.[0] ?? admin.username?.[0] ?? ""}`.toUpperCase();

  function openEdit() {
    setFirstName(admin.firstName); setLastName(admin.lastName); setUsername(admin.username); setEmail(admin.email ?? ""); setProfileImage(admin.profileImage); setCurrentPassword(""); setNotice(null);
    requestAnimationFrame(() => (document.getElementById("admin-profile-edit-dialog") as HTMLDialogElement | null)?.showModal());
  }

  function closeEdit() {
    (document.getElementById("admin-profile-edit-dialog") as HTMLDialogElement | null)?.close();
  }

  async function uploadProfileImage(file: File) {
    setNotice(null);
    if (!["image/png", "image/webp", "image/jpeg"].includes(file.type) || file.size > 100000) {
      setNotice({ type: "error", text: "Choose a compressed PNG, JPG or WebP image up to 100 KB." }); return;
    }
    setUploading(true);
    try {
      const form = new FormData(); form.append("file", file, file.name);
      const response = await fetch("/api/files", { method: "POST", body: form, credentials: "same-origin" });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(typeof result === "object" && result && "error" in result && typeof result.error === "string" ? result.error : "Image upload failed.");
      if (typeof result !== "string") throw new Error("Image storage returned an invalid URL.");
      setProfileImage(result); setNotice({ type: "success", text: "Profile photo uploaded. Save changes to apply it." });
    } catch (error) { setNotice({ type: "error", text: error instanceof Error ? error.message : "Image upload failed." }); }
    finally { setUploading(false); }
  }

  async function saveProfile() {
    setPending(true); setNotice(null);
    try {
      await updateAdminAccount({ username, email, currentPassword, newPassword: "", confirmation: "", firstName, lastName, profileImage });
      closeEdit(); setCurrentPassword(""); router.refresh(); setNotice({ type: "success", text: "Profile updated successfully." });
    } catch (error) { setNotice({ type: "error", text: error instanceof Error ? error.message : "Could not update the profile." }); }
    finally { setPending(false); }
  }

  const settings = [
    { label: "Security", description: "Update your password and security settings.", Icon: LockKeyhole, href: "/dashboard/settings#security" },
    { label: "Notifications", description: "Manage your notification preferences.", Icon: Bell, href: "/dashboard/settings#notifications" },
    { label: "Appearance", description: "Customize your dashboard theme.", Icon: Palette, href: "/dashboard/settings#appearance" },
    { label: "Language", description: "Choose your preferred language.", Icon: Globe2, href: "/dashboard/settings#language" },
  ] as const;

  return <main className="admin-profile-page">
    <header className="admin-profile-hero"><div><p><ShieldCheck size={14}/>ADMINISTRATOR</p><h1>Admin Profile</h1><span>View and manage your administrator account information.</span></div><div className="admin-profile-hero-chart" aria-hidden="true"><span/><span/><span/><span/><span/><i/><i/><i/><i/></div></header>

    <div className="admin-profile-layout">
      <section className="admin-profile-personal"><header><div><span className="admin-profile-section-icon"><UserRound size={20}/></span><div><h2>Personal Information</h2><p>Your basic information.</p></div></div><button type="button" onClick={openEdit}><Pencil size={14}/>Edit Profile</button></header>
        <div className="admin-profile-personal-body"><div className="admin-profile-avatar-area"><div className="admin-profile-avatar">{profileImage ? <img src={profileImage} alt={fullName}/> : <strong>{initials}</strong>}<span><Camera size={13}/></span></div><label className="admin-profile-change-photo"><Camera size={14}/>{uploading ? "Uploading..." : "Change Photo"}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={uploading} onChange={(event) => event.target.files?.[0] && void uploadProfileImage(event.target.files[0])}/></label></div>
          <dl className="admin-profile-details"><div><dt><UserRound size={15}/>Full Name</dt><dd>{fullName}</dd></div><div><dt><AtSign size={15}/>Username</dt><dd>{admin.username}</dd></div><div><dt><Mail size={15}/>Email Address</dt><dd>{admin.email || "Not configured"}</dd></div><div><dt><ShieldCheck size={15}/>Role</dt><dd>{admin.role === "ADMIN" ? "Administrator" : admin.role}</dd></div><div><dt><CircleCheck size={15}/>Account Status</dt><dd><span className={admin.isActive ? "admin-profile-status is-active" : "admin-profile-status is-inactive"}>{admin.isActive ? "Active" : "Inactive"}</span></dd></div><div><dt><CalendarDays size={15}/>Member Since</dt><dd>{new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(admin.createdAt))}</dd></div></dl>
        </div>
      </section>

      <aside className="admin-profile-account-card"><header><div className="admin-profile-account-icon"><Crown size={22}/></div><div><h2>Administrator Account</h2><p>Manage the platform and users.</p></div></header><div className="admin-profile-shield" aria-hidden="true"><div/><ShieldCheck size={56}/><span/></div><div className="admin-profile-stat-row"><article><span><Users size={18}/></span><div><strong>{stats.totalUsers.toLocaleString()}</strong><small>Total Users</small></div></article><article><span><ChartNoAxesCombined size={18}/></span><div><strong>{stats.totalSessions.toLocaleString()}</strong><small>Total Sessions</small></div></article></div></aside>
    </div>

    <section className="admin-profile-settings"><header><span className="admin-profile-section-icon"><LockKeyhole size={20}/></span><div><h2>Account Settings</h2><p>Manage your account preferences.</p></div></header><div className="admin-profile-settings-grid">{settings.map(({ label, description, Icon, href }) => <Link className="admin-profile-setting-card" href={href} key={label}><span className="admin-profile-setting-icon"><Icon size={20}/></span><div><strong>{label}</strong><p>{description}</p></div><ChevronRight size={17}/></Link>)}</div></section>

    {notice && <div className={`admin-profile-toast is-${notice.type}`} role="status">{notice.type === "success" ? <CircleCheck size={16}/> : <X size={16}/>}<span>{notice.text}</span><button type="button" aria-label="Dismiss" onClick={() => setNotice(null)}><X size={14}/></button></div>}

    <dialog id="admin-profile-edit-dialog" className="admin-profile-dialog" onCancel={(event) => { event.preventDefault(); closeEdit(); }} onClick={(event) => { if (event.target === event.currentTarget) closeEdit(); }} aria-label="Edit administrator profile"><section><header><div><p>PROFILE SETTINGS</p><h2>Edit Profile</h2></div><button type="button" aria-label="Close" onClick={closeEdit}><X size={18}/></button></header><div className="admin-profile-dialog-body"><div className="admin-profile-edit-avatar"><div className="admin-profile-avatar">{profileImage ? <img src={profileImage} alt={fullName}/> : <strong>{`${firstName?.[0] ?? ""}${lastName?.[0] ?? username?.[0] ?? ""}`.toUpperCase()}</strong>}</div><label><Camera size={14}/>Upload Photo<input type="file" accept="image/png,image/jpeg,image/webp" disabled={uploading} onChange={(event) => event.target.files?.[0] && void uploadProfileImage(event.target.files[0])}/></label></div><div className="admin-profile-edit-grid"><label>First name<input value={firstName} onChange={(event) => setFirstName(event.target.value)} maxLength={80} required/></label><label>Last name<input value={lastName} onChange={(event) => setLastName(event.target.value)} maxLength={80} required/></label><label>Username<input value={username} onChange={(event) => setUsername(event.target.value.toLowerCase())} minLength={3} maxLength={100} required/></label><label>Email address<input value={email} onChange={(event) => setEmail(event.target.value)} type="email" maxLength={254} required/></label><label className="admin-profile-password-field">Current password<input value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} type="password" autoComplete="current-password" maxLength={512} required/><small>Required to confirm account changes.</small></label></div>{notice && <p className={`admin-profile-form-notice is-${notice.type}`} role="status">{notice.text}</p>}</div><footer><button type="button" className="admin-profile-cancel" onClick={closeEdit}>Cancel</button><button type="button" className="admin-profile-save" disabled={pending || uploading || !currentPassword || !firstName.trim() || !lastName.trim()} onClick={() => void saveProfile()}>{pending ? "Saving..." : "Save Changes"}</button></footer></section></dialog>
  </main>;
}
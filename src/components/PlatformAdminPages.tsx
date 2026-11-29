"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { useAdminBreadcrumb } from "./AdminShell";
import { ArrowDownLeft, ArrowLeftRight, ArrowRight, ArrowUpRight, CalendarDays, ChartNoAxesCombined, CircleHelp, DoorOpen, Ellipsis, Plus, Search, Users, Grid2X2, Table2, ShieldCheck, Copy, Video, KeyRound, Mail, Phone, UserRound, X, Pencil, Trash2, AlertTriangle } from "lucide-react";
import { createFinancialTransaction, recordCopyTradingProfitShare, reviewFinancialTransaction } from "../server/financial-actions";
import { createPlatformCustomer, deletePlatformCustomer, setPlatformCopyTradingAccess, setPlatformMembership, setPlatformPrivateRoomAccess, updatePlatformCustomer, updatePlatformCustomerAccountStatus } from "../server/platform-user-actions";
import type { getPlatformCoachingSchedule, getPlatformRoomData, getPlatformRooms, getPlatformUserDetail, getPlatformUsers, getFinancialLedger } from "../server/platform-queries";

type PlatformUsers = Awaited<ReturnType<typeof getPlatformUsers>>;
type PlatformUser = Awaited<ReturnType<typeof getPlatformUserDetail>>;
type PlatformRoom = Awaited<ReturnType<typeof getPlatformRoomData>>;
type PlatformRooms = Awaited<ReturnType<typeof getPlatformRooms>>;
type Ledger = Awaited<ReturnType<typeof getFinancialLedger>>;
type CoachingSchedule = Awaited<ReturnType<typeof getPlatformCoachingSchedule>>;

function formattedDate(value: string) {
    return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}

function amount(value: number, currency: string) {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 2 }).format(value);
}

function membershipDurationMonths(startsAt: string, expiresAt: string) {
    const start = new Date(startsAt);
    const end = new Date(expiresAt);
    const months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
    return Math.max(1, months);
}

function PageTitle({ eyebrow, title, detail }: { eyebrow: string; title: string; detail: string }) {
    return <header className="platform-page-title"><p className="dash-eyebrow">{eyebrow}</p><h1>{title}</h1><p>{detail}</p></header>;
}

type CustomerListItem = PlatformUsers["items"][number];

function CustomerManagementActions({ user }: { user: CustomerListItem }) {
    const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);

    return <>
        <div className="customer-management-actions">
            <button type="button" title={`Edit ${user.name}`} aria-label={`Edit ${user.name}`} onClick={() => setDialog("edit")}><Pencil size={14} /></button>
            <button type="button" className="is-destructive" title={`Delete ${user.name}`} aria-label={`Delete ${user.name}`} onClick={() => setDialog("delete")}><Trash2 size={14} /></button>
        </div>
        {dialog === "edit" && <CustomerEditDialog key={`edit-${user.id}`} user={user} onClose={() => setDialog(null)} />}
        {dialog === "delete" && <CustomerDeleteDialog key={`delete-${user.id}`} user={user} onClose={() => setDialog(null)} />}
    </>;
}

function CustomerEditDialog({ user, onClose }: { user: CustomerListItem; onClose: () => void }) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const [state, action, isPending] = useActionState(updatePlatformCustomer, { success: false, message: "" });

    useEffect(() => {
        dialogRef.current?.showModal();
    }, []);
    useEffect(() => {
        if (state.success) dialogRef.current?.close();
    }, [state.success]);

    return <dialog ref={dialogRef} className="customer-add-modal customer-manage-dialog" aria-labelledby={`customer-edit-title-${user.id}`} onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <header className="customer-modal-head customer-manage-head"><div><p>Customer management</p><h2 id={`customer-edit-title-${user.id}`}>Edit customer</h2><span>Update {user.name}'s contact details.</span></div><button type="button" onClick={() => dialogRef.current?.close()} aria-label="Close dialog"><X size={18} /></button></header>
        <form action={action} className="customer-manage-form">
            <input type="hidden" name="customerId" value={user.id} />
            <label>Full name<input name="name" defaultValue={user.name} minLength={2} maxLength={120} required /></label>
            <label>Phone number<input name="phone" type="tel" defaultValue={user.phone} maxLength={40} required /></label>
            <label>Email address<input name="email" type="email" defaultValue={user.email ?? ""} maxLength={254} /></label>
            {state.message && <p className={`customer-create-feedback ${state.success ? "is-success" : "is-error"}`} role={state.success ? "status" : "alert"}>{state.message}</p>}
            <footer className="customer-create-footer"><button className="customer-create-cancel" type="button" onClick={() => dialogRef.current?.close()}>Cancel</button><button className="customer-add-submit" type="submit" disabled={isPending}><Pencil size={15} />{isPending ? "Saving..." : "Save changes"}</button></footer>
        </form>
    </dialog>;
}

function CustomerDeleteDialog({ user, onClose }: { user: CustomerListItem; onClose: () => void }) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const [state, action, isPending] = useActionState(deletePlatformCustomer, { success: false, message: "" });
    const [confirmation, setConfirmation] = useState("");
    const confirmationPhrase = `DELETE ${user.clientId}`;

    useEffect(() => {
        dialogRef.current?.showModal();
    }, []);
    useEffect(() => {
        if (state.success) dialogRef.current?.close();
    }, [state.success]);

    return <dialog ref={dialogRef} className="customer-add-modal customer-manage-dialog customer-delete-dialog" aria-labelledby={`customer-delete-title-${user.id}`} onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <header className="customer-modal-head customer-manage-head"><span className="customer-delete-icon"><AlertTriangle size={19} /></span><div><p>Permanent deletion</p><h2 id={`customer-delete-title-${user.id}`}>Delete customer</h2><span>This action cannot be undone.</span></div><button type="button" onClick={() => dialogRef.current?.close()} aria-label="Close dialog"><X size={18} /></button></header>
        <form action={action} className="customer-manage-form">
            <input type="hidden" name="customerId" value={user.id} />
            <div className="customer-delete-warning"><strong>{user.name}</strong><span>Deleting this customer also removes their login, room access, memberships, bookings, payments, and financial transaction history. The deletion itself remains in the audit log.</span></div>
            <label>Type <code>{confirmationPhrase}</code> to confirm<input name="confirmation" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="off" required /></label>
            {state.message && <p className={`customer-create-feedback ${state.success ? "is-success" : "is-error"}`} role={state.success ? "status" : "alert"}>{state.message}</p>}
            <footer className="customer-create-footer"><button className="customer-create-cancel" type="button" onClick={() => dialogRef.current?.close()}>Cancel</button><button className="customer-delete-submit" type="submit" disabled={isPending || confirmation !== confirmationPhrase}><Trash2 size={15} />{isPending ? "Deleting..." : "Delete permanently"}</button></footer>
        </form>
    </dialog>;
}

export function PlatformUsersPage({ users, rooms, view, viewHrefs }: { users: PlatformUsers; rooms: { id: string; name: string; category: string }[]; view: "table" | "grid"; viewHrefs: { table: string; grid: string } }) {
    const [createState, createAction, isCreating] = useActionState(createPlatformCustomer, { success: false, message: "" });
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const stats = users.stats;
    const pagination = users.pagination;
    const items = users.items;
    const from = items.length ? (pagination.page - 1) * pagination.pageSize + 1 : 0;
    const to = (pagination.page - 1) * pagination.pageSize + items.length;

    useEffect(() => {
        if (createState.success) {
            (document.getElementById("customer-add-modal") as HTMLDialogElement | null)?.close();
            (document.getElementById("customer-create-form") as HTMLFormElement | null)?.reset();
            setNewPassword("");
            setConfirmPassword("");
        }
    }, [createState]);

    const passwordMeetsMinimum = newPassword.length >= 10;
    const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword;

    return <div className="platform-page customer-management-page">
        <div className="customer-page-heading"><PageTitle eyebrow="Customer management" title="Users" detail="Manage your clients, memberships and access permissions." /><button className="customer-add-button" type="button" onClick={() => (document.getElementById("customer-add-modal") as HTMLDialogElement | null)?.showModal()}><Plus size={16} />Add User</button></div>

        <section className="customer-kpis" aria-label="Customer overview">
            <article><span className="customer-kpi-icon"><Users size={19} /></span><div><small>Total Customers</small><strong>{stats.total.toLocaleString()}</strong></div><i /></article>
            <article><span className="customer-kpi-icon"><ShieldCheck size={19} /></span><div><small>Active Accounts</small><strong>{stats.activeAccounts.toLocaleString()}</strong></div><i /></article>
            <article><span className="customer-kpi-icon"><DoorOpen size={19} /></span><div><small>Private Rooms Members</small><strong>{stats.privateRoomMembers.toLocaleString()}</strong></div><i /></article>
            <article><span className="customer-kpi-icon"><Copy size={19} /></span><div><small>Active Copy Trading</small><strong>{stats.copyTradingAccounts.toLocaleString()}</strong></div><i /></article>
            <article><span className="customer-kpi-icon"><CalendarDays size={19} /></span><div><small>Upcoming Meetings</small><strong>{stats.upcomingMeetings.toLocaleString()}</strong></div><i /></article>
        </section>

        <section className="customer-toolbar" aria-label="Customer search and filters">
            <form className="customer-filter-form" method="get">
                <label className="customer-search"><Search size={16} /><input name="q" placeholder="Search name, email, client ID or phone" /></label>
                <select name="status" aria-label="Account status"><option value="all">All statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option><option value="SUSPENDED">Suspended</option></select>
                <select name="privateRooms" aria-label="Private Rooms"><option value="all">Private Rooms</option><option value="enabled">Enabled</option><option value="disabled">Disabled</option></select>
                <select name="copyTrading" aria-label="Copy Trading"><option value="all">Copy Trading</option><option value="active">Active</option><option value="inactive">Inactive</option></select>
                <select name="membership" aria-label="Membership"><option value="all">All memberships</option><option value="PRO">Pro</option><option value="VIP">VIP</option><option value="STANDARD">Standard</option><option value="OTHER">Other</option></select>
                <select name="meetings" aria-label="Meetings"><option value="all">All meetings</option><option value="upcoming">Upcoming</option><option value="completed">Completed</option><option value="none">No meetings</option></select>
                <select name="sort" aria-label="Sort customers"><option value="newest">Newest customers</option><option value="oldest">Oldest customers</option><option value="name">Customer name</option></select>
                <input type="hidden" name="page" value="1" /><input type="hidden" name="pageSize" value={pagination.pageSize} /><input type="hidden" name="view" value={view} />
                <button type="submit">Apply</button>
            </form>
            <div className="customer-view-switcher" aria-label="Display mode"><Link className={view === "table" ? "is-active" : ""} href={viewHrefs.table} title="Table view" aria-label="Table view" aria-current={view === "table" ? "page" : undefined}><Table2 size={15} />Table</Link><Link className={view === "grid" ? "is-active" : ""} href={viewHrefs.grid} title="Grid view" aria-label="Grid view" aria-current={view === "grid" ? "page" : undefined}><Grid2X2 size={15} />Grid</Link></div>
        </section>

        <section className="customer-results">
            <header className="customer-results-heading"><div><p className="dash-eyebrow">Customer directory</p><h2>All customers</h2><p>Identity, membership, and service access at a glance.</p></div><span>{items.length} shown <i /> {pagination.total.toLocaleString()} total</span></header>
            {items.length ? view === "table" ? <div className="customer-table-wrap"><table className="customer-table"><thead><tr><th>Customer</th><th>Email</th><th>Client ID</th><th>Membership</th><th>Private Rooms</th><th>Copy Trading</th><th>Account</th><th>Registered</th><th>Actions</th></tr></thead><tbody>{items.map((user) => <tr key={user.id}><td><div className="customer-person"><span>{user.name.slice(0, 1).toUpperCase()}</span><div><strong>{user.name}</strong><small>{user.phone}</small></div></div></td><td>{user.email ?? "Not provided"}</td><td><span className="customer-client-id">{user.clientId}</span></td><td><span className={`customer-badge ${user.activeMembership ? "is-positive" : ""}`}>{user.activeMembership ? "Active membership" : "No membership"}</span></td><td><span className={`customer-access ${user.rooms.length ? "is-on" : ""}`}>{user.rooms.length ? `${user.rooms.length} rooms` : "Disabled"}</span></td><td><span className={`customer-access ${user.copyTradingStatus === "ACTIVE" ? "is-on" : ""}`}>{user.copyTradingStatus === "ACTIVE" ? "Active" : "Inactive"}</span></td><td><span className={`customer-status is-${user.accountStatus.toLowerCase()}`}>{user.accountStatus.toLowerCase()}</span></td><td>{formattedDate(user.createdAt)}</td><td><div className="customer-table-actions"><Link className="customer-details-link" href={`/dashboard/users/${user.id}`}>View <ArrowRight size={13} /></Link><CustomerManagementActions user={user} /></div></td></tr>)}</tbody></table></div> : <div className="customer-grid">{items.map((user) => <article className="customer-grid-card" key={user.id}><div className="customer-grid-card-head"><div className="customer-person"><span className="customer-grid-avatar">{user.name.slice(0, 1).toUpperCase()}</span><div><strong>{user.name}</strong><small>{user.phone}</small></div></div><span className={`customer-status is-${user.accountStatus.toLowerCase()}`}>{user.accountStatus.toLowerCase()}</span></div><p className="customer-grid-email">{user.email ?? "Email not provided"}</p><div className="customer-grid-id"><span>Client ID</span><strong>{user.clientId}</strong></div><dl className="customer-grid-facts"><div><dt>Membership</dt><dd><span className={`customer-badge ${user.activeMembership ? "is-positive" : ""}`}>{user.activeMembership ? "Active" : "None"}</span></dd></div><div><dt>Private Rooms</dt><dd><span className={`customer-access ${user.rooms.length ? "is-on" : ""}`}>{user.rooms.length ? `${user.rooms.length} rooms` : "Disabled"}</span></dd></div><div><dt>Copy Trading</dt><dd><span className={`customer-access ${user.copyTradingStatus === "ACTIVE" ? "is-on" : ""}`}>{user.copyTradingStatus === "ACTIVE" ? "Active" : "Inactive"}</span></dd></div></dl><div className="customer-grid-card-footer"><span><CalendarDays size={13} />Registered {formattedDate(user.createdAt)}</span><div className="customer-grid-actions"><Link className="customer-details-link" href={`/dashboard/users/${user.id}`}>View profile <ArrowRight size={13} /></Link><CustomerManagementActions user={user} /></div></div></article>)}</div> : <div className="dash-empty-state"><Users size={22} /><strong>No customers found</strong><span>Adjust the filters or add the first customer account.</span></div>}
        </section>

        <div className="customer-pagination"><p>Showing {from}-{to} of {pagination.total} customers</p><div><Link href={`?page=${Math.max(1, pagination.page - 1)}&pageSize=${pagination.pageSize}&view=${view}`}>Previous</Link>{Array.from({ length: Math.min(pagination.pageCount, 5) }, (_, index) => index + 1).map((number) => <Link className={number === pagination.page ? "is-current" : ""} href={`?page=${number}&pageSize=${pagination.pageSize}&view=${view}`} key={number}>{number}</Link>)}<Link href={`?page=${Math.min(pagination.pageCount, pagination.page + 1)}&pageSize=${pagination.pageSize}&view=${view}`}>Next</Link></div><form method="get"><label>Per page<select name="pageSize" defaultValue={pagination.pageSize}><option value="10">10</option><option value="20">20</option><option value="50">50</option><option value="100">100</option></select></label><input type="hidden" name="page" value="1" /><input type="hidden" name="view" value={view} /></form></div>

        <dialog id="customer-add-modal" className="customer-add-modal customer-create-dialog" aria-labelledby="customer-add-title" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
            <header className="customer-modal-head customer-create-head">
                <span className="customer-create-mark"><Users size={20} /></span>
                <div><p>Customer management</p><h2 id="customer-add-title">Add a new user</h2><span>Create login access and room entitlements.</span></div>
                <button type="button" onClick={() => (document.getElementById("customer-add-modal") as HTMLDialogElement | null)?.close()} aria-label="Close dialog"><X size={18} /></button>
            </header>
            <form id="customer-create-form" action={createAction} className="customer-add-form customer-create-form">
                <section className="customer-create-section">
                    <div className="customer-create-section-heading"><span><UserRound size={16} /></span><div><h3>Personal details</h3><p>Contact information for this customer.</p></div></div>
                    <div className="customer-create-fields">
                        <label><span>Full name</span><div className="customer-create-input"><UserRound size={15} /><input name="name" autoComplete="name" maxLength={120} minLength={2} placeholder="e.g. Alex Morgan" required /></div></label>
                        <label><span>Phone number</span><div className="customer-create-input"><Phone size={15} /><input name="phone" type="tel" autoComplete="tel" maxLength={40} placeholder="+1 555 010 2040" required /></div></label>
                    </div>
                </section>
                <section className="customer-create-section">
                    <div className="customer-create-section-heading"><span><KeyRound size={16} /></span><div><h3>Login credentials</h3><p>The customer can use these details to sign in.</p></div></div>
                    <div className="customer-create-fields">
                        <label><span>Email address</span><div className="customer-create-input"><Mail size={15} /><input name="email" type="email" autoComplete="email" maxLength={254} placeholder="name@example.com" required /></div></label>
                        <label><span>Password</span><div className="customer-create-input"><KeyRound size={15} /><input name="password" type="password" autoComplete="new-password" minLength={10} maxLength={128} placeholder="Create a password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required /></div><small className={`customer-password-status ${passwordMeetsMinimum ? "is-valid" : ""}`} aria-live="polite">{passwordMeetsMinimum ? "Password length looks good" : `${newPassword.length}/10 characters`}</small></label>
                        <label><span>Confirm password</span><div className={`customer-create-input ${confirmPassword.length ? passwordsMatch ? "is-valid" : "is-invalid" : ""}`}><KeyRound size={15} /><input name="confirmPassword" type="password" autoComplete="new-password" maxLength={128} placeholder="Enter it again" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required /></div>{confirmPassword.length > 0 && <small className={`customer-password-status ${passwordsMatch ? "is-valid" : "is-invalid"}`} aria-live="polite">{passwordsMatch ? "Passwords match" : "Passwords do not match"}</small>}</label>
                    </div>
                    <div className="customer-verified-note"><ShieldCheck size={17} /><span><strong>Email verified</strong>Admin-created accounts are verified immediately.</span></div>
                </section>
                <section className="customer-create-section">
                    <div className="customer-create-section-heading"><span><DoorOpen size={16} /></span><div><h3>Room access</h3><p>Optional. Select published rooms to grant access now.</p></div></div>
                    {rooms.length ? <fieldset className="customer-room-picker"><legend>Available rooms</legend><div>{rooms.map((room) => <label key={room.id}><input type="checkbox" name="roomIds" value={room.id} /><span className="customer-room-picker-icon"><DoorOpen size={15} /></span><span><strong>{room.name}</strong><small>{room.category} room</small></span></label>)}</div></fieldset> : <p className="customer-room-picker-empty">No published rooms are available to assign.</p>}
                    <label className="customer-duration-field"><span>Access duration when rooms are selected</span><div><input name="accessMonths" type="number" min="1" max="120" defaultValue="1" /><span>months</span></div></label>
                </section>
                {createState.message && <p className={`customer-create-feedback ${createState.success ? "is-success" : "is-error"}`} role={createState.success ? "status" : "alert"}>{createState.message}</p>}
                <footer className="customer-create-footer"><button className="customer-create-cancel" type="button" onClick={() => (document.getElementById("customer-add-modal") as HTMLDialogElement | null)?.close()}>Cancel</button><button className="customer-add-submit" type="submit" disabled={isCreating || !passwordMeetsMinimum || !passwordsMatch}><Plus size={16} />{isCreating ? "Creating user..." : "Create verified user"}</button></footer>
            </form>
        </dialog>
    </div>;
}

export function PlatformUserDetailPage({ user }: { user: PlatformUser }) {
    const [membershipMode, setMembershipMode] = useState<"months" | "dates">("months");
    const [activeDetailTab, setActiveDetailTab] = useState("overview");
    useAdminBreadcrumb(user.name);
    const activeMembership = user.memberships.find((membership) => membership.status === "ACTIVE" && new Date(membership.expiresAt) > new Date());
    const activeCopyTrading = user.copyTradingApplications.find((application) => application.status === "ACTIVE");
    const allSessions = user.coachingBookings.flatMap((booking) => booking.sessions.map((session) => ({ ...session, booking })));
    const upcomingSessions = allSessions.filter((session) => session.status === "SCHEDULED" && new Date(`${session.date}T00:00:00`) >= new Date()).sort((a, b) => a.date.localeCompare(b.date));
    const accountStatus = user.account?.accountStatus ?? "INACTIVE";

    useEffect(() => {
        const tabIds = ["overview", "personal", "memberships", "rooms", "copy-trading", "meetings", "activity"];
        const hashTab = window.location.hash.slice(1);
        if (tabIds.includes(hashTab)) setActiveDetailTab(hashTab);

        const handleHashChange = () => {
            const nextTab = window.location.hash.slice(1);
            if (tabIds.includes(nextTab)) setActiveDetailTab(nextTab);
        };
        window.addEventListener("hashchange", handleHashChange);

        const observer = new IntersectionObserver((entries) => {
            const visible = entries
                .filter((entry) => entry.isIntersecting)
                .sort((first, second) => second.intersectionRatio - first.intersectionRatio)[0];
            if (visible?.target.id && tabIds.includes(visible.target.id)) setActiveDetailTab(visible.target.id);
        }, { rootMargin: "-20% 0px -55% 0px", threshold: [0.1, 0.25, 0.5] });

        tabIds.forEach((tabId) => {
            const element = document.getElementById(tabId);
            if (element) observer.observe(element);
        });

        return () => {
            window.removeEventListener("hashchange", handleHashChange);
            observer.disconnect();
        };
    }, []);

    const openDetailTab = (tabId: string) => {
        setActiveDetailTab(tabId);
        window.history.replaceState(null, "", `#${tabId}`);
        document.getElementById(tabId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    return <div className="platform-page customer-detail-page">
        <Link className="customer-back-link" href="/dashboard/users"><ArrowLeftRight size={14} />Customer management</Link>
        <header className="customer-profile-header"><div className="customer-profile-person"><span className="customer-profile-avatar">{user.name.slice(0, 1).toUpperCase()}</span><div><p>{user.clientId}</p><h1>{user.name}</h1><span>{user.email ?? "No email"}</span></div></div><div className="customer-profile-status"><span className={`customer-status is-${accountStatus.toLowerCase()}`}>{accountStatus.toLowerCase()}</span><small>Registered {formattedDate(user.createdAt)}</small></div><div className="customer-profile-actions"><form action={updatePlatformCustomerAccountStatus} className="customer-account-select"><input type="hidden" name="customerId" value={user.id} /><select name="status" defaultValue={accountStatus} aria-label="Account status"><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option><option value="SUSPENDED">Suspended</option></select></form></div></header>

        <nav className="customer-detail-tabs" aria-label="Customer sections" role="tablist">{[{ id: "overview", label: "Overview" }, { id: "personal", label: "Personal Information" }, { id: "memberships", label: "Memberships & Access" }, { id: "rooms", label: "Private Rooms" }, { id: "copy-trading", label: "Copy Trading" }, { id: "meetings", label: "Meetings" }, { id: "activity", label: "Activity History" }].map((tab) => <button type="button" role="tab" aria-selected={activeDetailTab === tab.id} className={activeDetailTab === tab.id ? "is-active" : ""} key={tab.id} onClick={() => openDetailTab(tab.id)}>{tab.label}</button>)}</nav>

        <section id="overview" className="customer-overview-grid">
            <article><span><DoorOpen size={17} /></span><div><small>Private Rooms</small><strong>{user.memberships.reduce((count, membership) => count + membership.assignments.filter((assignment) => !assignment.revokedAt).length, 0)}</strong></div></article>
            <article><span><Copy size={17} /></span><div><small>Copy Trading</small><strong>{activeCopyTrading ? "Active" : "Inactive"}</strong></div></article>
            <article><span><Video size={17} /></span><div><small>Total Meetings</small><strong>{allSessions.length}</strong></div></article>
            <article><span><CalendarDays size={17} /></span><div><small>Upcoming Meetings</small><strong>{upcomingSessions.length}</strong></div></article>
        </section>

        <div className="customer-detail-layout"><div className="customer-detail-main">
            <section id="personal" className="customer-detail-panel"><div className="customer-panel-head"><div><h2>Personal Information</h2><p>Customer contact and account details</p></div></div><dl className="customer-detail-facts"><div><dt>Email</dt><dd>{user.email ?? "Not provided"}</dd></div><div><dt>Phone</dt><dd>{user.phone}</dd></div><div><dt>Client ID</dt><dd>{user.clientId}</dd></div><div><dt>Email verification</dt><dd>{user.account?.emailVerifiedAt ? "Verified" : "Unverified"}</dd></div></dl></section>

            <section id="memberships" className="customer-detail-panel"><div className="customer-panel-head"><div><h2>Memberships &amp; Access</h2><p>Current service entitlements</p></div></div>{activeMembership ? <><div className="customer-membership-current"><span><ShieldCheck size={18} /></span><div><strong>{activeMembership.application.brokerOption.replaceAll("_", " ")} membership</strong><small>{formattedDate(activeMembership.startsAt)} - {formattedDate(activeMembership.expiresAt)}</small></div><span className="customer-status is-active">Active</span></div><button type="button" className="customer-panel-action" onClick={() => { const dialog = document.getElementById(`membership-update-modal-${user.id}`) as HTMLDialogElement | null; if (dialog && !dialog.open) dialog.showModal(); }}>Update duration</button><dialog id={`membership-update-modal-${user.id}`} className="customer-add-modal customer-membership-modal"><div className="customer-modal-head"><div><p>Membership duration</p><h2>Update membership</h2></div><button type="button" onClick={() => { const dialog = document.getElementById(`membership-update-modal-${user.id}`) as HTMLDialogElement | null; dialog?.close(); }}>Close</button></div><form action={setPlatformMembership} className="customer-membership-form"><input type="hidden" name="customerId" value={user.id} /><input type="hidden" name="durationMode" value={membershipMode} /><label>Duration type<select value={membershipMode} onChange={(event) => setMembershipMode(event.target.value as "months" | "dates")}><option value="months">By number of months</option><option value="dates">By exact start/end dates</option></select></label>{membershipMode === "months" ? <label>Duration (calendar months)<input name="months" type="number" min="1" max="120" defaultValue={membershipDurationMonths(activeMembership.startsAt, activeMembership.expiresAt)} required /></label> : <><label>Start date<input name="startDate" type="date" defaultValue={activeMembership.startsAt.slice(0, 10)} required /></label><label>End date<input name="endDate" type="date" defaultValue={activeMembership.expiresAt.slice(0, 10)} required /></label></>}<button type="submit" className="customer-panel-action">Update membership</button></form></dialog></> : <><div className="customer-inline-empty">No active membership</div><form action={setPlatformMembership} className="customer-membership-form"><input type="hidden" name="customerId" value={user.id} /><input type="hidden" name="durationMode" value={membershipMode} /><label>Duration type<select value={membershipMode} onChange={(event) => setMembershipMode(event.target.value as "months" | "dates")}><option value="months">By number of months</option><option value="dates">By exact start/end dates</option></select></label>{membershipMode === "months" ? <label>Duration (calendar months)<input name="months" type="number" min="1" max="120" defaultValue="1" required /></label> : <><label>Start date<input name="startDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required /></label><label>End date<input name="endDate" type="date" required /></label></>}<button type="submit" className="customer-panel-action">Grant membership</button></form></>}</section>

            <section id="rooms" className="customer-detail-panel"><div className="customer-panel-head"><div><h2>Private Rooms</h2><p>Independent membership and Copy Trading room access</p></div>{activeMembership ? <form action={setPlatformPrivateRoomAccess}><input type="hidden" name="customerId" value={user.id} /><input type="hidden" name="enabled" value="false" /><button type="submit" className="customer-panel-action">Disable access</button></form> : <button type="button" className="customer-panel-action" disabled title="Assign an active membership before enabling Private Rooms access">Membership required</button>}</div><div className="customer-room-list">{activeMembership?.assignments.filter((assignment) => !assignment.revokedAt).map((assignment) => <article key={assignment.id}><span><DoorOpen size={16} /></span><div><strong>{assignment.room.name}</strong><small>{activeCopyTrading ? "Independent + Copy Trading" : "Independent membership"}</small></div><span className="customer-status is-active">Active</span></article>)}</div>{activeMembership?.assignments.every((assignment) => assignment.revokedAt) && <div className="customer-inline-empty">No rooms assigned</div>}</section>

            <section id="copy-trading" className="customer-detail-panel"><div className="customer-panel-head"><div><h2>Copy Trading</h2><p>{activeCopyTrading ? "Account is currently active" : "Account is inactive"}</p></div><form action={setPlatformCopyTradingAccess}><input type="hidden" name="customerId" value={user.id} /><input type="hidden" name="enabled" value={activeCopyTrading ? "false" : "true"} /><button type="submit" className="customer-panel-action">{activeCopyTrading ? "Deactivate" : "Activate"}</button></form></div>{user.copyTradingApplications.length ? user.copyTradingApplications.map((application) => <div className="customer-copy-row" key={application.id}><div><strong>{application.brokerName}</strong><small>{application.serverName ?? "Broker server not recorded"}</small></div><span className={`customer-status ${application.status === "ACTIVE" ? "is-active" : ""}`}>{application.status}</span></div>) : <div className="customer-inline-empty">No Copy Trading application</div>}</section>

            <section id="meetings" className="customer-detail-panel"><div className="customer-panel-head"><div><h2>Meetings</h2><p>Upcoming and historical coaching appointments</p></div></div>{allSessions.length ? allSessions.map((session) => <div className="customer-meeting-row" key={session.id}><span><CalendarDays size={16} /></span><div><strong>{session.booking.package} coaching</strong><small>{formattedDate(session.date)} - {Math.floor(session.startMinute / 60).toString().padStart(2, "0")}:{(session.startMinute % 60).toString().padStart(2, "0")}</small></div><span className="customer-status">{session.status}</span></div>) : <div className="customer-inline-empty">No meetings scheduled</div>}</section>

            <section id="activity" className="customer-detail-panel"><div className="customer-panel-head"><div><h2>Activity History</h2><p>Administrative and account events</p></div></div><div className="customer-inline-empty">The existing audit stream is available from VipAuditLog records.</div></section>
        </div>

            <aside className="customer-detail-aside"><section className="customer-detail-panel"><div className="customer-panel-head"><div><h2>Account Overview</h2></div></div><dl className="customer-aside-facts"><div><dt>Status</dt><dd>{accountStatus}</dd></div><div><dt>Registration</dt><dd>{formattedDate(user.createdAt)}</dd></div><div><dt>Membership</dt><dd>{activeMembership ? activeMembership.status : "None"}</dd></div></dl></section><section className="customer-detail-panel"><div className="customer-panel-head"><div><h2>Upcoming Meeting</h2></div></div>{upcomingSessions[0] ? <div className="customer-next-meeting"><strong>{formattedDate(upcomingSessions[0].date)}</strong><small>{upcomingSessions[0].booking.package} coaching</small></div> : <div className="customer-inline-empty">No upcoming meeting</div>}</section></aside></div>
    </div>;
}

export function LegacyPlatformUserDetailPage({ user }: { user: PlatformUser }) {
    return <div className="platform-page"><PageTitle eyebrow="Customer profile" title={user.name} detail={`${user.clientId} · registered ${formattedDate(user.createdAt)}`} /><div className="dash-main-grid"><section className="dash-panel"><div className="dash-section-head"><div><h2>Personal information</h2><p>Verified identity and account status</p></div></div><dl className="platform-details"><div><dt>Email</dt><dd>{user.email ?? "Not provided"}</dd></div><div><dt>Phone</dt><dd>{user.phone}</dd></div><div><dt>Email status</dt><dd>{user.account?.emailVerifiedAt ? "Verified" : "Unverified"}</dd></div><div><dt>Client ID</dt><dd>{user.clientId}</dd></div></dl></section><section className="dash-panel"><div className="dash-section-head"><div><h2>Room memberships</h2><p>Historical and current access</p></div></div>{user.memberships.length ? user.memberships.map((membership) => <div className="platform-simple-row" key={membership.id}><div><strong>{membership.application.brokerOption.replaceAll("_", " ")}</strong><span>{formattedDate(membership.startsAt)} – {formattedDate(membership.expiresAt)}</span></div><span className="dash-badge">{membership.status}</span></div>) : <p className="dash-muted">No membership records.</p>}</section></div><section className="dash-panel platform-table-panel"><div className="dash-section-head"><div><h2>Financial history</h2><p>Recorded transactions only</p></div><Link href="/dashboard/transactions">All transactions <ArrowRight size={13} /></Link></div>{user.financialTransactions.length ? <div className="platform-table-scroll"><table className="platform-table"><thead><tr><th>Type</th><th>Room</th><th>Amount</th><th>Status</th><th>Reference</th><th>Date</th></tr></thead><tbody>{user.financialTransactions.map((transaction) => <tr key={transaction.id}><td>{transaction.type.replaceAll("_", " ")}</td><td>{transaction.room?.name ?? "—"}</td><td>{amount(transaction.amount, transaction.currency)}</td><td><span className={`dash-badge is-${transaction.status.toLowerCase()}`}>{transaction.status}</span></td><td>{transaction.reference ?? "—"}</td><td>{formattedDate(transaction.createdAt)}</td></tr>)}</tbody></table></div> : <div className="dash-empty-state"><ArrowLeftRight size={22} /><strong>No financial records</strong><span>No transactions have been recorded for this customer.</span></div>}</section><section className="dash-panel platform-table-panel"><div className="dash-section-head"><div><h2>Copy trading</h2><p>Application records</p></div></div>{user.copyTradingApplications.length ? <div className="platform-table-scroll"><table className="platform-table"><thead><tr><th>Broker</th><th>Reported balance</th><th>Status</th><th>Submitted</th></tr></thead><tbody>{user.copyTradingApplications.map((application) => <tr key={application.id}><td>{application.brokerName}</td><td>{amount(application.accountBalance, "USD")}</td><td>{application.status}</td><td>{formattedDate(application.createdAt)}</td></tr>)}</tbody></table></div> : <p className="dash-muted">No copy-trading applications.</p>}</section><section className="dash-panel platform-table-panel"><div className="dash-section-head"><div><h2>Coaching and meetings</h2><p>Scheduled session history</p></div></div>{user.coachingBookings.length ? user.coachingBookings.map((booking) => <div className="platform-simple-row" key={booking.id}><div><strong>{booking.package} · {booking.status}</strong><span>{booking.sessions.length} session records · {formattedDate(booking.startDate)} – {formattedDate(booking.endDate)}</span></div></div>) : <p className="dash-muted">No coaching or meeting records.</p>}</section></div>;
}

export function PlatformRoomsPage({ rooms }: { rooms: PlatformRooms }) {
    const activeMembers = rooms.reduce((total, room) => total + room.membersCount, 0);
    const publishedRooms = rooms.filter((room) => room.isPublished).length;

    return <div className="platform-page private-rooms-page">
        <div className="rooms-index-heading">
            <PageTitle eyebrow="Trading management" title="Private Rooms" detail="Manage your private trading spaces." />
            <div className="rooms-index-actions">
                <Link className="dash-primary-button rooms-add-button" href="/dashboard/rooms/new"><Plus size={16} />Add Room</Link>
            </div>
        </div>

        <section className="private-room-kpis" aria-label="Private room overview">
            <article><span className="private-room-kpi-icon"><DoorOpen size={18} /></span><div><strong>{rooms.length}</strong><span>Total rooms</span></div><span className="private-room-kpi-pulse" /></article>
            <article><span className="private-room-kpi-icon"><Users size={18} /></span><div><strong>{activeMembers}</strong><span>Active members</span></div><span className="private-room-kpi-pulse" /></article>
            <article><span className="private-room-kpi-icon"><ChartNoAxesCombined size={18} /></span><div><strong>{publishedRooms}</strong><span>Published rooms</span></div><span className="private-room-kpi-pulse" /></article>
        </section>

        {rooms.length ? <div className="dash-room-cards">{rooms.map((room, index) => <article className={`dash-room-card ${room.isPublished ? "is-published" : "is-hidden"}`} key={room.id}>
            <div className="dash-room-card-media">
                {room.coverImage
                    ? <span className="dash-room-cover" style={{ backgroundImage: `linear-gradient(180deg, rgba(3,11,10,.08), rgba(3,11,10,.82)), url("${room.coverImage.replaceAll('"', '%22')}")` }} />
                    : <span className={`dash-room-cover is-placeholder room-fallback-${index % 4}`}><span className="room-fallback-orbit" /><span className="room-fallback-icon"><DoorOpen size={30} /></span></span>}
                <span className={`dash-room-status ${room.isPublished ? "is-live" : ""}`}>{room.isPublished ? "Published" : "Hidden"}</span>
            </div>
            <div className="dash-room-card-body">
                <span className="dash-eyebrow"><i />{room.category.toUpperCase()} ROOM</span>
                <h2>{room.name}</h2>
                <p>{room.description || "No description added."}</p>
                <div className="dash-room-card-stats">
                    <div><span className="dash-room-stat-icon"><Users size={16} /></span><p><strong>{room.membersCount}</strong><span>Active members</span></p></div>
                    <div><span className="dash-room-stat-icon"><CalendarDays size={16} /></span><p><strong>{formattedDate(room.updatedAt)}</strong><span>Last updated</span></p></div>
                </div>
                <div className="dash-room-card-actions">
                    <Link className="dash-room-card-link" href={`/dashboard/rooms/${room.slug}`}>Manage room <ArrowRight size={15} /></Link>
                    <Link className="dash-room-card-menu" href={`/dashboard/rooms/${room.slug}/edit`} aria-label={`Edit ${room.name}`} title="Edit room"><Ellipsis size={18} /></Link>
                </div>
            </div>
        </article>)}
            <Link className="private-room-create-card" href="/dashboard/rooms/new">
                <span className="private-room-create-icon"><Plus size={24} /></span>
                <span className="private-room-create-title">Create New Room</span>
                <span className="private-room-create-detail">Add a new private room for your members.</span>
                <span className="dash-primary-button rooms-add-button"><Plus size={16} />Add Room</span>
            </Link>
        </div> : <div className="dash-room-cards"><section className="dash-panel rooms-empty-panel"><div className="dash-empty-state"><DoorOpen size={24} /><strong>No private rooms</strong><span>Create the first room and start assigning active members.</span></div></section><Link className="private-room-create-card" href="/dashboard/rooms/new"><span className="private-room-create-icon"><Plus size={24} /></span><span className="private-room-create-title">Create New Room</span><span className="private-room-create-detail">Add a new private room for your members.</span><span className="dash-primary-button rooms-add-button"><Plus size={16} />Add Room</span></Link></div>}
    </div>;
}

export function PlatformRoomPage({ room }: { room: PlatformRoom }) {
    const totalProfitByCurrency = room.transactions.reduce((result, transaction) => {
        result[transaction.currency] = (result[transaction.currency] ?? 0) + transaction.amount;
        return result;
    }, {} as Record<string, number>);
    return <div className="platform-page"><PageTitle eyebrow={`${room.category} room`} title={room.name} detail={room.description} /><div className="dash-kpis dash-mini-kpis"><article className="dash-kpi"><div className="dash-kpi-top"><span>Active members</span><Users size={17} /></div><strong>{room.members.length}</strong></article><article className="dash-kpi"><div className="dash-kpi-top"><span>Published posts</span><ChartNoAxesCombined size={17} /></div><strong>{room.posts.length}</strong></article><article className="dash-kpi"><div className="dash-kpi-top"><span>Room status</span><CircleHelp size={17} /></div><strong className="dash-kpi-word">{room.isPublished ? "Available" : "Hidden"}</strong></article></div><div className="dash-main-grid"><section className="dash-panel"><div className="dash-section-head"><div><h2>Recorded performance</h2><p>Completed profit transactions assigned to this room</p></div></div>{Object.keys(totalProfitByCurrency).length ? Object.entries(totalProfitByCurrency).map(([currency, total]) => <div className="platform-profit-row" key={currency}><span>{currency}</span><strong>{amount(total, currency)}</strong></div>) : <div className="dash-empty-state"><ChartNoAxesCombined size={22} /><strong>No profit data</strong><span>No completed profit records are assigned to this room.</span></div>}</section><section className="dash-panel"><div className="dash-section-head"><div><h2>Room settings</h2><p>Access configuration</p></div></div><div className="platform-details"><div><dt>Room name</dt><dd>{room.name}</dd></div><div><dt>Availability</dt><dd>{room.isPublished ? "Published" : "Not published"}</dd></div><div><dt>Created</dt><dd>{formattedDate(room.createdAt)}</dd></div><div><dt>Membership rules</dt><dd>Access follows active membership assignments.</dd></div></div></section></div><section className="dash-panel platform-table-panel"><div className="dash-section-head"><div><h2>Members</h2><p>{room.members.length} active assignments</p></div></div>{room.members.length ? <div className="platform-table-scroll"><table className="platform-table"><thead><tr><th>Customer</th><th>Email</th><th>Client ID</th><th>Status</th><th>Membership expires</th><th>Joined</th></tr></thead><tbody>{room.members.map((member) => <tr key={member.id}><td><Link href={`/dashboard/users/${member.id}`}>{member.name}</Link></td><td>{member.email ?? "—"}</td><td>{member.clientId}</td><td><span className="dash-badge is-positive">{member.status}</span></td><td>{formattedDate(member.expiresAt)}</td><td>{formattedDate(member.createdAt)}</td></tr>)}</tbody></table></div> : <div className="dash-empty-state"><Users size={22} /><strong>No active members</strong><span>Only active room assignments are shown.</span></div>}</section><section className="dash-panel platform-table-panel"><div className="dash-section-head"><div><h2>Trading performance</h2><p>Historical room-level profit ledger</p></div></div>{room.transactions.length ? <div className="platform-table-scroll"><table className="platform-table"><thead><tr><th>Customer</th><th>Profit</th><th>Currency</th><th>Date</th></tr></thead><tbody>{room.transactions.map((transaction) => <tr key={transaction.id}><td>{transaction.customer.name}</td><td>{amount(transaction.amount, transaction.currency)}</td><td>{transaction.currency}</td><td>{formattedDate(transaction.createdAt)}</td></tr>)}</tbody></table></div> : <p className="dash-muted">No room-specific profit history has been recorded.</p>}</section></div>;
}

export function FinancialLedgerPage({ title, type, ledger }: { title: string; type?: "DEPOSIT" | "WITHDRAWAL" | "PROFIT"; ledger: Ledger }) {
    const rows = type ? ledger.transactions.filter((transaction) => transaction.type === type) : ledger.transactions;
    return <div className="platform-page"><PageTitle eyebrow="Financial management" title={title} detail="Manually maintained records. No payments are processed by this platform." /><section className="dash-panel platform-form-panel"><div className="dash-section-head"><div><h2>Record transaction</h2><p>Amounts are stored exactly as entered and tagged by currency.</p></div></div><form action={createFinancialTransaction} className="platform-entry-form"><label>Customer<select name="customerId" required defaultValue=""><option value="" disabled>Select customer</option>{ledger.customers.map((customer) => <option value={customer.id} key={customer.id}>{customer.name}{customer.email ? ` · ${customer.email}` : ""}</option>)}</select></label><label>Type<select name="type" required defaultValue={type ?? "DEPOSIT"}>{type ? <option value={type}>{type.replaceAll("_", " ")}</option> : <><option value="DEPOSIT">Deposit</option><option value="WITHDRAWAL">Withdrawal</option><option value="PROFIT">Profit</option></>}</select></label><label>Amount<input name="amount" type="number" min="0.01" max="1000000000" step="0.01" required /></label><label>Currency<select name="currency" defaultValue="USD"><option>USD</option><option>EUR</option><option>MAD</option></select></label><label>Room<select name="roomId" defaultValue=""><option value="">Unassigned</option>{["vip", "pro", "standard"].map((slug) => <option value={slug} key={slug}>{slug.toUpperCase()}</option>)}</select></label><label>Reference<input name="reference" maxLength={100} /></label><label className="platform-entry-notes">Notes<input name="notes" maxLength={500} /></label><button className="dash-primary-button" type="submit">Save record <ArrowRight size={14} /></button></form></section><section className="dash-panel platform-table-panel"><div className="dash-section-head"><div><h2>Ledger</h2><p>{rows.length} records</p></div><span className="dash-muted">Status changes are written to the audit log.</span></div>{rows.length ? <div className="platform-table-scroll"><table className="platform-table"><thead><tr><th>Customer</th><th>Type</th><th>Amount</th><th>Room</th><th>Status</th><th>Reference</th><th>Created</th><th>Review</th></tr></thead><tbody>{rows.map((transaction) => <tr key={transaction.id}><td>{transaction.customer.name}</td><td>{transaction.type.replaceAll("_", " ")}</td><td>{amount(transaction.amount, transaction.currency)}</td><td>{transaction.room?.name ?? "—"}</td><td><span className={`dash-badge is-${transaction.status.toLowerCase()}`}>{transaction.status}</span></td><td>{transaction.reference ?? "—"}</td><td>{formattedDate(transaction.createdAt)}</td><td>{transaction.status === "PENDING" && <div className="platform-review-actions"><form action={reviewFinancialTransaction}><input type="hidden" name="id" value={transaction.id} /><button name="decision" value={transaction.type === "PROFIT" ? "complete" : "verify"}>Approve</button></form><form action={reviewFinancialTransaction}><input type="hidden" name="id" value={transaction.id} /><button name="decision" value="reject">Reject</button></form></div>}</td></tr>)}</tbody></table></div> : <div className="dash-empty-state">{type === "DEPOSIT" ? <ArrowDownLeft size={22} /> : type === "WITHDRAWAL" ? <ArrowUpRight size={22} /> : <ArrowLeftRight size={22} />}<strong>No records</strong><span>Nothing is seeded or assumed. Add verified records as they occur.</span></div>}</section></div>;
}

export function ProfitSharingPage({ ledger }: { ledger: Ledger }) {
    const shares = ledger.transactions.filter((transaction) => transaction.type === "PROFIT_SHARE");
    return <div className="platform-page"><PageTitle eyebrow="Financial management" title="Profit sharing" detail="Copy-trading profit shares follow the recorded 50% agreement. Payments remain external." /><section className="dash-panel platform-form-panel"><div className="dash-section-head"><div><h2>Record copy-trading profit</h2><p>Saving a broker-reported profit creates the gross profit record and its 50% customer share.</p></div></div><form action={recordCopyTradingProfitShare} className="platform-entry-form"><label>Active copy account<select name="applicationId" required defaultValue=""><option value="" disabled>Select account</option>{ledger.activeApplications.map((application) => <option value={application.id} key={application.id}>{application.customerName} · {application.brokerName}</option>)}</select></label><label>Gross profit<input name="grossProfit" type="number" min="0.01" max="100000000" step="0.01" required /></label><label>Currency<select name="currency" defaultValue="USD"><option>USD</option><option>EUR</option><option>MAD</option></select></label><label>Reference<input name="reference" maxLength={90} required placeholder="Broker statement reference" /></label><button className="dash-primary-button" type="submit">Record 50% share <ArrowRight size={14} /></button></form></section><section className="dash-panel platform-table-panel"><div className="dash-section-head"><div><h2>Profit-share ledger</h2><p>{shares.length} records</p></div></div>{shares.length ? <div className="platform-table-scroll"><table className="platform-table"><thead><tr><th>Customer</th><th>Amount due</th><th>Currency</th><th>Status</th><th>Reference</th><th>Date</th><th /></tr></thead><tbody>{shares.map((share) => <tr key={share.id}><td>{share.customer.name}</td><td>{amount(share.amount, share.currency)}</td><td>{share.currency}</td><td><span className={`dash-badge is-${share.status.toLowerCase()}`}>{share.status}</span></td><td>{share.reference ?? "—"}</td><td>{formattedDate(share.createdAt)}</td><td>{share.status === "PENDING" && <form action={reviewFinancialTransaction}><input type="hidden" name="id" value={share.id} /><button className="platform-row-action" name="decision" value="complete">Mark settled <ArrowRight size={13} /></button></form>}</td></tr>)}</tbody></table></div> : <div className="dash-empty-state"><ChartNoAxesCombined size={22} /><strong>No profit shares</strong><span>Shares appear only after an administrator records actual generated profit.</span></div>}</section></div>;
}

export function CoachingSchedulePage({ bookings, title, meetings = false }: { bookings: CoachingSchedule; title: string; meetings?: boolean }) {
    const sessions = bookings.flatMap((booking) => booking.sessions.map((session) => ({ ...session, booking })));
    return <div className="platform-page"><PageTitle eyebrow="Customer management" title={title} detail={meetings ? "Booked coaching appointments and meeting history." : "Recurring trading education sessions and availability."} /><section className="dash-panel platform-table-panel"><div className="dash-section-head"><div><h2>{meetings ? "Meeting schedule" : "Trading session schedule"}</h2><p>{sessions.length} scheduled records</p></div></div>{sessions.length ? <div className="platform-table-scroll"><table className="platform-table"><thead><tr><th>Date</th><th>Customer</th><th>Program</th><th>Time</th><th>Session status</th><th>Booking status</th></tr></thead><tbody>{sessions.map((session) => <tr key={session.id}><td>{formattedDate(session.date)}</td><td><Link href={`/dashboard/users/${session.booking.customerId}`}>{session.booking.customer}</Link><small>{session.booking.email ?? "No email"}</small></td><td>{session.booking.package}</td><td>{Math.floor(session.startMinute / 60).toString().padStart(2, "0")}:{(session.startMinute % 60).toString().padStart(2, "0")} · {session.durationMinutes} min</td><td>{session.status}</td><td>{session.booking.status}</td></tr>)}</tbody></table></div> : <div className="dash-empty-state"><CircleHelp size={22} /><strong>No schedule records</strong><span>Confirmed coaching schedules will appear here.</span></div>}</section></div>;
}

export function AdminSettingsPage({ username, email }: { username: string; email: string | null }) {
    return <div className="platform-page"><PageTitle eyebrow="System" title="Settings" detail="Platform configuration and account security." /><section className="dash-panel platform-table-panel"><div className="dash-section-head"><div><h2>Administrator account</h2><p>Current signed-in profile</p></div></div><dl className="platform-details"><div><dt>Username</dt><dd>{username}</dd></div><div><dt>Email</dt><dd>{email ?? "No email configured"}</dd></div><div><dt>Login route</dt><dd><Link href="/vip/login">/vip/login</Link></dd></div></dl><p className="dash-muted">Admin credential changes are managed through the configured account seed and deployment secrets.</p></section><section className="dash-panel platform-table-panel"><div className="dash-section-head"><div><h2>Room configuration</h2><p>VIP, Pro, and Standard room records</p></div></div><div className="platform-simple-row"><span>Room content and access</span><span className="dash-badge">Managed through room records</span></div></section></div>;
}

export function AdminProfilePage({ username, email }: { username: string; email: string | null }) {
    return <div className="platform-page"><PageTitle eyebrow="System" title="Admin profile" detail="Administrator identity and access." /><section className="dash-panel platform-table-panel"><dl className="platform-details"><div><dt>Username</dt><dd>{username}</dd></div><div><dt>Email</dt><dd>{email ?? "No email configured"}</dd></div><div><dt>Role</dt><dd>Administrator</dd></div></dl><Link className="dash-primary-button" href="/dashboard/settings">Account settings <ArrowRight size={14} /></Link></section></div>;
}


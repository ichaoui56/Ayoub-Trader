"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck, Crown, DoorOpen, Plus, Search, Users, X } from "lucide-react";
import { useAdminBreadcrumb } from "./AdminShell";
import { createPlatformCustomer, setPlatformMembership, setPlatformPrivateRoomAccess } from "../server/user-management-actions";
import type { getPlatformRoomData, getPlatformRooms, getPlatformUserDetail, getPlatformUsers } from "../server/workspace-queries";

type PlatformUsers = Awaited<ReturnType<typeof getPlatformUsers>>;
type PlatformUser = Awaited<ReturnType<typeof getPlatformUserDetail>>;
type PlatformRoom = Awaited<ReturnType<typeof getPlatformRoomData>>;
type PlatformRooms = Awaited<ReturnType<typeof getPlatformRooms>>;

function formattedDate(value: string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}

function PageTitle({ eyebrow, title, detail }: { eyebrow: string; title: string; detail: string }) {
  return <header className="platform-page-title"><p className="dash-eyebrow">{eyebrow}</p><h1>{title}</h1><p>{detail}</p></header>;
}

export function PlatformUsersPage({ users, rooms }: { users: PlatformUsers; rooms: { id: string; name: string }[]; view: "table" | "grid"; viewHrefs: { table: string; grid: string } }) {
  const [createState, createAction, isCreating] = useActionState(createPlatformCustomer, { success: false, message: "" });
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const passwordMeetsMinimum = newPassword.length >= 10;
  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword;
  const { items, pagination, stats } = users;
  const from = items.length ? (pagination.page - 1) * pagination.pageSize + 1 : 0;
  const to = (pagination.page - 1) * pagination.pageSize + items.length;

  useEffect(() => {
    if (!createState.success) return;
    (document.getElementById("customer-add-modal") as HTMLDialogElement | null)?.close();
    (document.getElementById("customer-create-form") as HTMLFormElement | null)?.reset();
    setNewPassword("");
    setConfirmPassword("");
  }, [createState.success]);

  return <div className="platform-page customer-management-page">
    <div className="customer-page-heading"><PageTitle eyebrow="Customer management" title="Users" detail="Manage clients, memberships, and private-room access." /><button className="customer-add-button" type="button" onClick={() => (document.getElementById("customer-add-modal") as HTMLDialogElement | null)?.showModal()}><Plus size={16} />Add User</button></div>

    <section className="customer-kpis" aria-label="Customer overview">
      <article><span className="customer-kpi-icon"><Users size={19} /></span><div><small>Total Customers</small><strong>{stats.total.toLocaleString()}</strong></div></article>
      <article><span className="customer-kpi-icon"><Users size={19} /></span><div><small>Active Accounts</small><strong>{stats.activeAccounts.toLocaleString()}</strong></div></article>
      <article><span className="customer-kpi-icon"><DoorOpen size={19} /></span><div><small>Private Rooms Members</small><strong>{stats.privateRoomMembers.toLocaleString()}</strong></div></article>
    </section>

    <section className="customer-toolbar">
      <form className="customer-filter-form" method="get">
        <label className="customer-search"><Search size={16} /><input name="q" placeholder="Search name, email, client ID or phone" /></label>
        <select name="status" aria-label="Account status"><option value="all">All statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select>
        <select name="privateRooms" aria-label="Private Rooms"><option value="all">Private Rooms</option><option value="enabled">Enabled</option><option value="disabled">Disabled</option></select>
        <select name="membership" aria-label="Membership"><option value="all">All memberships</option><option value="PRO">Pro</option><option value="VIP">VIP</option><option value="STANDARD">Standard</option><option value="OTHER">Other</option></select>
        <input type="hidden" name="page" value="1" /><input type="hidden" name="pageSize" value={pagination.pageSize} />
        <button type="submit">Apply</button>
      </form>
    </section>

    <section className="customer-results">
      <header className="customer-results-heading"><div><p className="dash-eyebrow">Customer directory</p><h2>All customers</h2></div><span>{items.length} shown / {pagination.total} total</span></header>
      {items.length ? <div className="customer-table-wrap"><table className="customer-table"><thead><tr><th scope="col">Customer</th><th scope="col">Email</th><th scope="col">Username</th><th scope="col">Private Rooms</th><th scope="col">Account</th><th scope="col">Registered</th><th scope="col">Actions</th></tr></thead><tbody>{items.map((user) => <tr key={user.id}><td><div className="customer-person"><span>{user.name.slice(0, 1).toUpperCase()}</span><div><strong>{user.name}</strong><small>{user.phone}</small></div></div></td><td className="customer-table-email" title={user.email}>{user.email}</td><td><span className="customer-client-id">{user.username}</span></td><td><span className={`customer-access ${user.rooms.length ? "is-on" : ""}`}>{user.rooms.length ? `${user.rooms.length} rooms` : "None"}</span></td><td><span className={`customer-status is-${user.accountStatus.toLowerCase()}`}>{user.accountStatus.toLowerCase()}</span></td><td>{formattedDate(user.createdAt)}</td><td><Link className="customer-details-link" href={`/dashboard/users/${user.id}`}>View <ArrowRight size={13} /></Link></td></tr>)}</tbody></table></div> : <p className="dash-muted">No customers found.</p>}
    </section>

    <div className="customer-pagination"><p>Showing {from}-{to} of {pagination.total} customers</p></div>

    <dialog id="customer-add-modal" className="customer-add-modal" aria-labelledby="customer-add-title" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <header className="customer-modal-head"><div><p>Customer management</p><h2 id="customer-add-title">Add a new user</h2></div><button type="button" onClick={() => (document.getElementById("customer-add-modal") as HTMLDialogElement | null)?.close()} aria-label="Close"><X size={18} /></button></header>
      <form id="customer-create-form" action={createAction} className="customer-add-form">
        <label>Full name<input name="name" minLength={2} maxLength={120} required /></label>
        <label>Phone number<input name="phone" type="tel" maxLength={40} required /></label>
        <label>Email address<input name="email" type="email" maxLength={254} required /></label>
        <label>Password<input name="password" type="password" minLength={10} maxLength={128} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required /></label>
        <label>Confirm password<input name="confirmPassword" type="password" maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required /></label>
        {rooms.length ? <fieldset><legend>Room access</legend>{rooms.map((room) => <label key={room.id}><input type="checkbox" name="roomIds" value={room.id} />{room.name}</label>)}</fieldset> : null}
        <label>Access duration (months)<input name="accessMonths" type="number" min="1" max="120" defaultValue="1" /></label>
        {createState.message ? <p role={createState.success ? "status" : "alert"}>{createState.message}</p> : null}
        <footer className="customer-create-footer"><button type="button" onClick={() => (document.getElementById("customer-add-modal") as HTMLDialogElement | null)?.close()}>Cancel</button><button type="submit" disabled={isCreating || !passwordMeetsMinimum || !passwordsMatch}>Create user</button></footer>
      </form>
    </dialog>
  </div>;
}

export function PlatformUserDetailPage({ user }: { user: PlatformUser }) {
  const [membershipMode, setMembershipMode] = useState<"months" | "dates">("months");
  useAdminBreadcrumb(user.name);
  const activeMembership = user.memberships.find((membership) => membership.status === "ACTIVE" && new Date(membership.expiresAt) > new Date());
  const accountStatus = user.isActive ? "ACTIVE" : "INACTIVE";

  return <div className="platform-page customer-detail-page">
    <Link className="customer-back-link" href="/dashboard/users"><ArrowLeft size={14} />Customer management</Link>
    <header className="customer-profile-header">
      <div className="customer-profile-person"><span className="customer-profile-avatar">{user.name.slice(0, 1).toUpperCase()}</span><div><p>@{user.username}</p><h1>{user.name}</h1><span>{user.email}</span></div></div>
      <div className="customer-profile-status"><span className={`customer-status is-${accountStatus.toLowerCase()}`}>{accountStatus.toLowerCase()}</span><small>Account status</small></div>
    </header>

    <div className="customer-detail-layout">
      <div className="customer-detail-main">
        <section id="personal" className="customer-detail-panel">
          <div className="customer-panel-head"><div><h2>Personal Information</h2><p>Contact details and customer identifier.</p></div></div>
          <dl className="customer-detail-facts"><div><dt>Email</dt><dd>{user.email}</dd></div><div><dt>Phone</dt><dd>{user.phone}</dd></div><div><dt>Username</dt><dd>{user.username}</dd></div><div><dt>Registered</dt><dd>{formattedDate(user.createdAt)}</dd></div></dl>
        </section>

        <section id="memberships" className="customer-detail-panel">
          <div className="customer-panel-head"><div><h2>Memberships &amp; Access</h2><p>Set the customer&apos;s membership period.</p></div></div>
          {activeMembership ? <div className="customer-membership-current"><span><BadgeCheck size={16} /></span><div><strong>Active membership</strong><small>Active until {formattedDate(activeMembership.expiresAt)}</small></div><span className="customer-status is-active">Active</span></div> : <p className="customer-inline-empty">No active membership.</p>}
          <form action={setPlatformMembership} className="customer-membership-form">
            <input type="hidden" name="customerId" value={user.id} /><input type="hidden" name="durationMode" value={membershipMode} />
            <label>Duration type<select value={membershipMode} onChange={(event) => setMembershipMode(event.target.value as "months" | "dates")}><option value="months">By months</option><option value="dates">By dates</option></select></label>
            {membershipMode === "months" ? <label>Duration in months<input name="months" type="number" min="1" max="120" defaultValue="1" /></label> : <><label>Start date<input name="startDate" type="date" required /></label><label>End date<input name="endDate" type="date" required /></label></>}
            <button className="customer-panel-action" type="submit">Update membership</button>
          </form>
        </section>
      </div>

      <aside className="customer-detail-aside">
        <section id="rooms" className="customer-detail-panel">
          <div className="customer-panel-head"><div><h2>Private Rooms</h2><p>Room access assigned to this customer.</p></div></div>
          {activeMembership && user.isActive ? <form action={setPlatformPrivateRoomAccess} className="customer-room-access-form"><input type="hidden" name="customerId" value={user.id} /><fieldset><legend>Rooms granted to this customer</legend>{user.availableRooms.map((room) => <label key={room.id}><input type="checkbox" name="roomIds" value={room.id} defaultChecked={user.roomAccesses.some((access) => access.roomId === room.id)} />{room.name}{!room.isPublished ? " (unpublished)" : ""}</label>)}</fieldset><button className="customer-panel-action" type="submit">Save room access</button></form> : <p className="customer-inline-empty">Create a valid membership and keep the account active before granting room access.</p>}
          <div className="customer-room-list">{user.roomAccesses.map((access) => <article key={access.id}><span><DoorOpen size={15} /></span><div><strong>{access.room.name}</strong><small>{access.room.isPublished ? "Room access granted" : "Room unpublished"}</small></div></article>)}</div>
        </section>
      </aside>
    </div>
  </div>;
}

export function PlatformRoomsPage({ rooms }: { rooms: PlatformRooms }) {
  return <div className="platform-page private-rooms-page">
    <div className="rooms-index-heading">
      <PageTitle eyebrow="Trading management" title="Private Rooms" detail="Manage your private trading spaces." />
      <div className="rooms-index-actions"><Link className="dash-primary-button rooms-add-button" href="/dashboard/rooms/new"><Plus size={15} />Add room</Link></div>
    </div>
    <section className="private-room-kpis" aria-label="Private room overview">
      <article><span className="private-room-kpi-icon"><DoorOpen size={18} /></span><div><strong>{rooms.length.toLocaleString()}</strong><span>Total rooms</span></div></article>
      <article><span className="private-room-kpi-icon"><Crown size={18} /></span><div><strong>{rooms.filter((room) => room.isPublished).length.toLocaleString()}</strong><span>Published rooms</span></div></article>
      <article><span className="private-room-kpi-icon"><Users size={18} /></span><div><strong>{rooms.reduce((total, room) => total + room.membersCount, 0).toLocaleString()}</strong><span>Active memberships</span></div></article>
    </section>
    <div className="dash-room-cards">
      {rooms.map((room, index) => <article className={`dash-room-card ${room.isPublished ? "is-published" : "is-hidden"}`} key={room.id}>
        <div className="dash-room-card-media">
          <div className={`dash-room-cover ${room.coverImage ? "" : `is-placeholder room-fallback-${index % 3 + 1}`}`} style={room.coverImage ? { backgroundImage: `url("${room.coverImage}")` } : undefined} aria-hidden="true">
            {!room.coverImage && <><span className="room-fallback-orbit" /><span className="room-fallback-icon"><Crown size={22} /></span></>}
          </div>
          <span className={`dash-room-status ${room.isPublished ? "is-live" : ""}`}>{room.isPublished ? "Published" : "Unpublished"}</span>
        </div>
        <div className="dash-room-card-body">
          <p className="dash-eyebrow"><i />{room.category} room</p>
          <h2>{room.name}</h2>
          <p>{room.description || "No description added."}</p>
          <div className="dash-room-card-stats">
            <div><span className="dash-room-stat-icon"><Users size={15} /></span><p><strong>{room.membersCount.toLocaleString()}</strong><span>Active members</span></p></div>
            <div><span className="dash-room-stat-icon"><DoorOpen size={15} /></span><p><strong>{room.isPublished ? "Available" : "Hidden"}</strong><span>Room access</span></p></div>
          </div>
          <div className="dash-room-card-actions"><Link className="dash-room-card-link" href={`/dashboard/rooms/${room.slug}`}>Manage room <ArrowUpRight size={14} /></Link></div>
        </div>
      </article>)}
    </div>
  </div>;
}

export function PlatformRoomPage({ room }: { room: PlatformRoom }) {
  return <div className="platform-page"><PageTitle eyebrow={`${room.category} room`} title={room.name} detail={room.description} /><section className="dash-panel"><h2>Room members</h2>{room.members.length ? room.members.map((member) => <article key={member.id}><Link href={`/dashboard/users/${member.id}`}><strong>{member.name}</strong></Link><span>{member.email ?? ""}</span></article>) : <p>No active members.</p>}</section></div>;
}

export function AdminSettingsPage({ username, email }: { username: string; email: string | null }) {
  return <div className="platform-page"><PageTitle eyebrow="System" title="Settings" detail="Platform configuration and account security." /><dl className="platform-details"><div><dt>Username</dt><dd>{username}</dd></div><div><dt>Email</dt><dd>{email ?? "No email configured"}</dd></div></dl></div>;
}

export function AdminProfilePage({ username, email }: { username: string; email: string | null }) {
  return <div className="platform-page"><PageTitle eyebrow="Account" title="Admin profile" detail="Current signed-in administrator." /><dl className="platform-details"><div><dt>Username</dt><dd>{username}</dd></div><div><dt>Email</dt><dd>{email ?? "No email configured"}</dd></div></dl></div>;
}

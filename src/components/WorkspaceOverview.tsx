import Link from "next/link";
import { ArrowRight, DoorOpen, Users, ShieldCheck } from "lucide-react";
import type { getWorkspaceOverview } from "../server/workspace-overview";

type Overview = Awaited<ReturnType<typeof getWorkspaceOverview>>;

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}

export default function WorkspaceOverview({ overview }: { overview: Overview }) {
  const cards = [
    { label: "Customers", value: overview.summary.customers, note: "Registered accounts", Icon: Users },
    { label: "Valid memberships", value: overview.summary.activeMemberships, note: "Active and unexpired", Icon: ShieldCheck },
    { label: "Published rooms", value: overview.summary.publishedRooms, note: `${overview.summary.rooms} total rooms`, Icon: DoorOpen },
  ];
  return <div className="platform-dashboard">
    <div className="dash-welcome-row"><div><p className="dash-eyebrow">Admin workspace</p><h1>Overview</h1><p className="dash-subtitle">Users, membership validity, and room access.</p></div><Link className="dash-quick-link" href="/dashboard/users"><Users size={15} />Manage users <ArrowRight size={14} /></Link></div>
    <section className="dash-kpis" aria-label="Workspace totals">{cards.map(({ label, value, note, Icon }) => <article className="dash-kpi is-green" key={label}><div className="dash-kpi-top"><span>{label}</span><i><Icon size={18} /></i></div><strong className="dash-kpi-value">{value.toLocaleString()}</strong><p>{note}</p><span className="dash-kpi-comparison">Current totals</span></article>)}</section>
    <div className="dash-main-grid">
      <section className="dash-panel"><div className="dash-section-head"><div><h2>Rooms</h2><p>Current access grants for active customers</p></div><Link href="/dashboard/rooms">Manage <ArrowRight size={14} /></Link></div>
        {overview.rooms.length ? <div className="dash-row-list">{overview.rooms.map((room) => <Link className="dash-activity-row" href={`/dashboard/rooms/${room.slug}`} key={room.id}><span className="dash-activity-icon is-user"><DoorOpen size={16} /></span><div className="dash-row-main"><strong>{room.name}</strong><span>{room.description || (room.isPublished ? "Published room" : "Unpublished room")}</span></div><span className="dash-badge">{room.members} members</span></Link>)}</div> : <div className="dash-empty-state"><DoorOpen size={21} /><strong>No rooms created</strong><span>Create a room to start publishing updates and managing access.</span></div>}
      </section>
      <section className="dash-panel"><div className="dash-section-head"><div><h2>Recent customers</h2><p>Latest account registrations</p></div><Link href="/dashboard/users">All users <ArrowRight size={14} /></Link></div>
        {overview.recentUsers.length ? <div className="dash-row-list">{overview.recentUsers.map((user) => <Link className="dash-activity-row" href={`/dashboard/users/${user.id}`} key={user.id}><span className="dash-activity-icon is-user"><Users size={16} /></span><div className="dash-row-main"><strong>{user.name}</strong><span>{user.email} · @{user.username}</span></div><span className={`dash-badge ${user.isActive ? "is-positive" : ""}`}>{user.isActive ? user.hasActiveMembership ? "Member" : "Customer" : "Inactive"}</span><time>{dateLabel(user.createdAt)}</time></Link>)}</div> : <div className="dash-empty-state"><Users size={21} /><strong>No customers yet</strong><span>Customers appear here after signup or admin creation.</span></div>}
      </section>
    </div>
  </div>;
}
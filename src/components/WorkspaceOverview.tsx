import Link from "next/link";
import {
  ArrowLeftRight,
  ArrowRight,
  Bell,
  CalendarDays,
  Crown,
  DoorOpen,
  UsersRound,
} from "lucide-react";
import type { getWorkspaceOverview } from "../server/workspace-overview";

type Overview = Awaited<ReturnType<typeof getWorkspaceOverview>>;

function relativeTime(value: string) {
  const difference = (new Date(value).getTime() - Date.now()) / 1000;
  const absoluteDifference = Math.abs(difference);
  const units: [number, Intl.RelativeTimeFormatUnit, number][] = [
    [60, "second", 1],
    [3600, "minute", 60],
    [86400, "hour", 3600],
    [604800, "day", 86400],
    [2629800, "week", 604800],
    [31557600, "month", 2629800],
    [Infinity, "year", 31557600],
  ];
  const [threshold, unit, divisor] = units.find(([limit]) => absoluteDifference < limit) ?? units.at(-1)!;
  void threshold;
  return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(Math.round(difference / divisor), unit);
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

export default function WorkspaceOverview({ overview }: { overview: Overview }) {
  const cards = [
    { label: "Total Users", value: overview.summary.customers, note: "Customer accounts", Icon: UsersRound, tone: "green" },
    { label: "Total Rooms", value: overview.summary.rooms, note: "Private communities", Icon: DoorOpen, tone: "violet" },
    { label: "Active Memberships", value: overview.summary.activeMemberships, note: "Active and unexpired", Icon: Crown, tone: "amber" },
    { label: "Copy Traders", value: overview.summary.copyTraders, note: "Registered accounts", Icon: ArrowLeftRight, tone: "blue" },
  ];
  const quickActions = [
    { href: "/dashboard/users", label: "Manage Users", Icon: UsersRound, tone: "green" },
    { href: "/dashboard/rooms", label: "Manage Rooms", Icon: DoorOpen, tone: "violet" },
    { href: "/dashboard/users?membership=NONE", label: "Create Membership", Icon: Crown, tone: "amber" },
    { href: "/dashboard/copy-trading", label: "Manage Copy Trading", Icon: ArrowLeftRight, tone: "blue" },
  ];
  const today = new Intl.DateTimeFormat("en", { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(new Date());

  return <div className="admin-overview">
    <header className="admin-overview-header admin-overview-hero">
      <div>
        <p className="admin-overview-eyebrow">AYOUB TRADER · ADMIN</p>
        <h1>Welcome back, {overview.adminName}.</h1>
        <p className="admin-overview-subtitle">A clear view of your platform today.</p>
      </div>
      <span className="admin-overview-date"><CalendarDays size={16} />{today}</span>
    </header>

    <section className="admin-overview-kpis" aria-label="Platform totals">
      {cards.map(({ label, value, note, Icon, tone }) => <article className={`admin-overview-kpi is-${tone}`} key={label}>
        <span className="admin-overview-kpi-icon"><Icon size={20} aria-hidden="true" /></span>
        <div className="admin-overview-kpi-content">
          <span className="admin-overview-kpi-label">{label}</span>
          <strong>{value.toLocaleString()}</strong>
          <small>{note}</small>
        </div>
      </article>)}
    </section>

    <section className="admin-overview-actions" aria-labelledby="admin-overview-actions-title">
      <div className="admin-overview-section-heading">
        <h2 id="admin-overview-actions-title">Quick Actions</h2>
      </div>
      <div className="admin-overview-action-grid">
        {quickActions.map(({ href, label, Icon, tone }) => <Link className={`admin-overview-action is-${tone}`} href={href} key={label}>
          <span className="admin-overview-action-icon"><Icon size={19} aria-hidden="true" /></span>
          <strong>{label}</strong>
          <ArrowRight className="admin-overview-action-arrow" size={17} aria-hidden="true" />
        </Link>)}
      </div>
    </section>

    <section className="admin-overview-lower" aria-label="Recent platform activity">
      <section className="admin-overview-panel" aria-labelledby="admin-overview-notifications-title">
        <div className="admin-overview-panel-heading">
          <h2 id="admin-overview-notifications-title"><Bell size={18} />Last Notifications</h2>
          <Link href="/dashboard/notifications">View all <ArrowRight size={14} /></Link>
        </div>
        {overview.notifications.length ? <div className="admin-overview-list">
          {overview.notifications.map((notification) => <Link className="admin-overview-notification" href={notification.href} key={notification.id}>
            <span className="admin-overview-row-icon is-green"><Bell size={17} aria-hidden="true" /></span>
            <span className="admin-overview-row-copy">
              <strong>{notification.title}</strong>
              <span>{notification.message}</span>
              <small>{notification.customerName ? `${notification.customerName} · ` : ""}{relativeTime(notification.createdAt)}</small>
            </span>
            {notification.isUnread && <i className="admin-overview-unread" aria-label="Unread" />}
          </Link>)}
        </div> : <div className="admin-overview-empty"><Bell size={20} /><strong>No recent notifications</strong><span>New platform activity will appear here.</span></div>}
      </section>

      <section className="admin-overview-panel" aria-labelledby="admin-overview-rooms-title">
        <div className="admin-overview-panel-heading">
          <h2 id="admin-overview-rooms-title"><DoorOpen size={18} />Last Rooms</h2>
          <Link href="/dashboard/rooms">View all <ArrowRight size={14} /></Link>
        </div>
        {overview.rooms.length ? <div className="admin-overview-list">
          {overview.rooms.map((room) => <Link className="admin-overview-room" href={`/dashboard/rooms/${room.slug}`} key={room.id}>
            <span className="admin-overview-room-thumb">
              {room.coverImage ? <img src={room.coverImage} alt="" loading="lazy" /> : <DoorOpen size={19} aria-hidden="true" />}
            </span>
            <span className="admin-overview-row-copy">
              <strong>{room.name}</strong>
              <small>{room.members} {room.members === 1 ? "member" : "members"} · {relativeTime(room.createdAt)}</small>
            </span>
            <span className={`admin-overview-status${room.isPublished ? " is-live" : ""}`}>{room.isPublished ? "Published" : "Draft"}</span>
          </Link>)}
        </div> : <div className="admin-overview-empty"><DoorOpen size={20} /><strong>No rooms yet</strong><span>Newly created rooms will appear here.</span></div>}
      </section>

      <section className="admin-overview-panel" aria-labelledby="admin-overview-users-title">
        <div className="admin-overview-panel-heading">
          <h2 id="admin-overview-users-title"><UsersRound size={18} />Last Users</h2>
          <Link href="/dashboard/users">View all <ArrowRight size={14} /></Link>
        </div>
        {overview.recentUsers.length ? <div className="admin-overview-list">
          {overview.recentUsers.map((user) => <Link className="admin-overview-user" href={`/dashboard/users/${user.id}`} key={user.id}>
            <span className="admin-overview-user-avatar">
              {user.profileImage ? <img src={user.profileImage} alt="" loading="lazy" /> : initials(user.name)}
            </span>
            <span className="admin-overview-row-copy">
              <strong>{user.name}</strong>
              <small>{relativeTime(user.createdAt)}</small>
            </span>
            <span className={`admin-overview-status${user.isActive && user.hasActiveMembership ? " is-live" : ""}`}>
              {!user.isActive ? "Inactive" : user.hasActiveMembership ? "Member" : "Standard"}
            </span>
          </Link>)}
        </div> : <div className="admin-overview-empty"><UsersRound size={20} /><strong>No users yet</strong><span>New registrations will appear here.</span></div>}
      </section>
    </section>
  </div>;
}
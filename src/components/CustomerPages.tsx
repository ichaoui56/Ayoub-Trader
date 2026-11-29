"use client";

import Link from "next/link";
import { useRef } from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowRight, ArrowUpRight, BadgeCheck, Bell, CalendarDays, ChartNoAxesCombined, CheckCircle2, CheckSquare, CircleAlert, CircleHelp, Clock3, Crown, DoorOpen, Eye, Flag, Gem, LockKeyhole, LogOut, Plane, ShieldCheck, Star, UsersRound, Wallet, X, Zap } from "lucide-react";
import { reportVipProofSent, signOutVipClient, updateRoomNotificationPreference } from "../server/vip-actions";
import type { getCustomerAppData } from "../server/platform-queries";
import CustomerAppointmentForm from "./CustomerAppointmentForm";
import VipApplicationForm from "./VipApplicationForm";
import VipProfileForm from "./VipProfileForm";
import VipAttachmentDownload from "./VipAttachmentDownload";
import CopyTradingRequestForm from "./CopyTradingRequestForm";
import { useLocale } from "./LocaleProvider";

type CustomerData = Awaited<ReturnType<typeof getCustomerAppData>>;

function amount(value: number, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 2 }).format(value);
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}

function MemberChip({ active }: { active: boolean }) {
  return <span className={`client-status ${active ? "is-active" : ""}`}>{active ? "ACTIVE" : "NO ACCESS"}</span>;
}

export function CustomerHomePage({ data }: { data: CustomerData }) {
  const { t } = useLocale();
  const activeMemberships = data.memberships.filter((membership) => membership.status === "ACTIVE" && new Date(membership.expiresAt) > new Date());
  const activeRooms = new Set(activeMemberships.flatMap((membership) => membership.assignments.map(({ room }) => room.slug)));
  const activeAssignments = activeMemberships.reduce((total, membership) => total + membership.assignments.length, 0);
  const profitRecords = data.transactions.filter((transaction) => transaction.type === "PROFIT" && transaction.status === "COMPLETED");
  const currencies = [...new Set(profitRecords.map((record) => record.currency))];
  const recent = data.transactions.slice(0, 4);
  const completedEntries = data.transactions.filter((transaction) => transaction.status === "COMPLETED").length;
  const unreadNotifications = data.notifications.filter((notification) => !notification.readAt).length;
  return <div className="client-page client-home">
    <div className="client-welcome"><div><p className="client-eyebrow">{t("PRIVATE ACCOUNT")}</p><h1>{t("Welcome back,")} <span>{data.client.name.split(" ")[0]}</span></h1><p>{t("Your account activity and room access.")}</p></div><details className="client-notification-menu"><summary aria-label={`Notifications${unreadNotifications ? `, ${unreadNotifications} unread` : ""}`}><Bell size={19} />{unreadNotifications > 0 && <span>{unreadNotifications}</span>}</summary><div className="client-notification-popover"><div className="client-notification-popover-heading"><strong>Notifications</strong><small>{unreadNotifications ? `${unreadNotifications} unread` : "You're all caught up"}</small></div>{data.notifications.length ? data.notifications.slice(0, 4).map((notification) => <article className={!notification.readAt ? "is-unread" : ""} key={notification.id}><BadgeCheck size={16} /><div><strong>{notification.title}</strong><p>{notification.message}</p><time>{dateLabel(notification.createdAt)}</time></div></article>) : <p className="client-notification-empty">No updates at the moment.</p>}</div></details></div>
    <section className="client-balance"><div className="client-balance-copy"><div className="client-balance-top"><Wallet size={19} /><span>{t("Available balance")}</span></div><strong>{t("Not tracked")}</strong><p>{t("Broker balances are not stored in this platform.")}</p></div><div className="client-balance-actions"><Link href="/app/transactions"><ArrowDownLeft size={16} />{t("Deposits")}</Link><Link href="/app/transactions"><ArrowUpRight size={16} />{t("Withdrawals")}</Link></div></section>
    <section className="client-stat-grid" aria-label="Account overview">
      <article><span className="client-stat-icon"><UsersRound size={18} /></span><div><small>{t("Room memberships")}</small><strong>{activeRooms.size}</strong></div></article>
      <article><span className="client-stat-icon is-profit"><ChartNoAxesCombined size={18} /></span><div><small>{t("Recorded profit")}</small>{currencies.length ? currencies.map((currency) => <strong className="client-compact-money" key={currency}>{amount(profitRecords.filter((row) => row.currency === currency).reduce((sum, row) => sum + row.amount, 0), currency)}</strong>) : <strong className="client-compact-money">No records</strong>}</div></article>
      <article><span className="client-stat-icon is-assignments"><CheckSquare size={18} /></span><div><small>{t("Active assignments")}</small><strong>{activeAssignments || "—"}</strong></div></article>
      <article><span className="client-stat-icon is-completed"><Flag size={18} /></span><div><small>{t("Completed entries only")}</small><strong>{completedEntries || "—"}</strong></div></article>
    </section>
    <section className="client-section client-home-rooms"><div className="client-section-heading"><div><p className="client-eyebrow">{t("ACCESS")}</p><h2>{t("My rooms")}</h2><p className="client-section-description">Your assigned spaces and current access.</p></div><Link href="/app/rooms">{t("View all")} <ArrowRight size={14} /></Link></div><div className="client-room-strip">{data.rooms.map((room) => { const category = room.category.toLowerCase(); const RoomIcon = category === "general" ? Plane : category === "pro" ? Crown : category === "standard" ? Star : category === "vip" ? Gem : DoorOpen; const authorized = activeRooms.has(room.slug); return <Link className={`client-room-tile ${authorized ? "is-open" : ""}`} data-category={category} href="/app/rooms" key={room.id}><span className="client-room-category">{room.category.toUpperCase()}</span><RoomIcon className="client-room-watermark" size={38} /><strong>{room.name}</strong><small><LockKeyhole size={13} />{authorized ? "Access active" : "Restricted"}</small><ArrowRight className="client-room-arrow" size={15} /></Link>; })}</div></section>
    <div className="client-home-lower-grid"><section className="client-section client-activity-section"><div className="client-section-heading"><div><p className="client-eyebrow">{t("ACCOUNT ACTIVITY")}</p><h2>{t("Recent activity")}</h2></div><Link href="/app/transactions">{t("View history")} <ArrowRight size={14} /></Link></div>{recent.length ? <div className="client-list">{recent.map((transaction) => <article className="client-list-row" key={transaction.id}><span className={`client-transaction-mark is-${transaction.type.toLowerCase()}`}>{transaction.type === "DEPOSIT" ? <ArrowDownLeft size={16} /> : transaction.type === "WITHDRAWAL" ? <ArrowUpRight size={16} /> : <ArrowLeftRight size={16} />}</span><div><strong>{transaction.type.replaceAll("_", " ")}</strong><small><time>{dateLabel(transaction.createdAt)}</time><span className={`client-activity-status is-${transaction.status.toLowerCase()}`}>{transaction.status}</span></small></div><b>{amount(transaction.amount, transaction.currency)}</b></article>)}</div> : <div className="client-empty"><ArrowLeftRight size={21} /><strong>{t("No recent activity yet")}</strong><span>{t("Your activity will appear here once available.")}</span></div>}</section>
      <section className="client-section client-results-section"><div className="client-section-heading"><div><p className="client-eyebrow">{t("PERFORMANCE")}</p><h2>{t("Trading results")}</h2></div><ChartNoAxesCombined size={18} /></div>{profitRecords.length ? <div className="client-profit-list">{currencies.map((currency) => { const total = profitRecords.filter((row) => row.currency === currency).reduce((sum, row) => sum + row.amount, 0); return <div key={currency}><span>{currency} · recorded profit</span><strong>{amount(total, currency)}</strong></div>; })}</div> : <div className="client-empty"><ChartNoAxesCombined size={21} /><strong>{t("No performance records")}</strong><span>{t("Reported profit will appear after it is recorded and verified.")}</span></div>}</section></div>
    {data.notifications.length > 0 && <section className="client-section client-updates-section"><div className="client-section-heading"><div><p className="client-eyebrow">UPDATES</p><h2>Latest notifications</h2></div></div><div className="client-list">{data.notifications.slice(0, 3).map((notification) => <div className="client-notice" key={notification.id}><BadgeCheck size={16} /><div><strong>{notification.title}</strong><p>{notification.message}</p><small>{dateLabel(notification.createdAt)}</small></div></div>)}</div></section>}
  </div>;
}

export function CustomerRoomsPage({ data }: { data: CustomerData }) {
  const activeRooms = new Set(data.memberships.filter((membership) => membership.status === "ACTIVE" && new Date(membership.expiresAt) > new Date()).flatMap((membership) => membership.assignments.map(({ room }) => room.slug)));
  const copyTradingFreeRooms = new Set(data.copyTradingFreeRoomIds);
  return <div className="client-page"><div className="client-welcome"><div><p className="client-eyebrow">MEMBERSHIP ACCESS</p><h1>Rooms</h1><p>Room access is based on your active assignments.</p></div><LockKeyhole size={22} className="client-accent-icon" /></div><div className="client-room-list">{data.rooms.map((room) => { const authorized = activeRooms.has(room.slug) || copyTradingFreeRooms.has(room.id); return <article className={`client-room-card ${authorized ? "is-authorized" : "is-restricted"}`} key={room.id}>{room.coverImage ? <div className="client-room-cover" style={{ backgroundImage: `linear-gradient(180deg, rgba(3,11,10,.05), rgba(3,11,10,.92)), url("${room.coverImage.replaceAll('"', '%22')}")` }} /> : <div className="client-room-cover is-placeholder"><DoorOpen size={24} /></div>}<div className="client-room-card-body"><div className="client-room-card-top"><div><p className="client-eyebrow">{room.category.toUpperCase()} ROOM</p><h2>{room.name}</h2></div><MemberChip active={authorized} /></div><p>{room.description || "Private market updates and member information."}</p><div className="client-room-card-meta"><span>{room._count.posts} {room._count.posts === 1 ? "update" : "updates"}</span><span>{copyTradingFreeRooms.has(room.id) ? "FREE ACCESS - COPY TRADING" : authorized ? "Access active" : "Membership required"}</span></div><div className="client-room-card-footer">{authorized ? <Link href={`/app/rooms/${room.slug}`}>Open room <ArrowRight size={14} /></Link> : <span><LockKeyhole size={13} />Restricted</span>}<BadgeCheck size={17} /></div></div></article>; })}</div><section className="client-section"><div className="client-section-heading"><div><p className="client-eyebrow">MEMBERSHIP HISTORY</p><h2>My memberships</h2></div></div>{data.memberships.length ? <div className="client-list">{data.memberships.map((membership) => <div className="client-list-row" key={membership.id}><span className="client-transaction-mark"><LockKeyhole size={15} /></span><div><strong>{membership.brokerOption.replaceAll("_", " ")}</strong><small>{membership.assignments.map(({ room }) => room.name).join(", ") || "Rooms pending assignment"}</small></div><b className="client-status-text">{membership.status}</b></div>)}</div> : <div className="client-empty"><CircleHelp size={20} /><strong>No membership yet</strong><span>Approved access will be shown here.</span></div>}</section><section className="client-section"><div className="client-section-heading"><div><p className="client-eyebrow">APPLICATIONS</p><h2>Application history</h2></div></div>{data.applications.length ? <div className="client-list">{data.applications.map((application) => <article className="client-application-row" key={application.id}><div><strong>{application.brokerOption.replaceAll("_", " ")} · {application.status.replaceAll("_", " ")}</strong><small>{dateLabel(application.createdAt)} · {application.id}</small>{application.adminFeedback && <small>Team note: {application.adminFeedback}</small>}</div>{application.payments[0] && <span className="dash-badge">{application.payments[0].currency} {application.payments[0].amount.toFixed(2)} · {application.payments[0].status}</span>}{["SUBMITTED", "PROOF_REPORTED", "UNDER_REVIEW", "MORE_INFO_REQUIRED"].includes(application.status) && <form action={reportVipProofSent}><input type="hidden" name="id" value={application.id} /><button className="platform-row-action">Report proof sent <ArrowRight size={13} /></button></form>}</article>)}</div> : <div className="client-empty"><CircleHelp size={20} /><strong>No applications yet</strong><span>Submit an application for private room access below.</span></div>}</section><section className="client-section"><VipApplicationForm settings={data.settings} /></section></div>;
}

export function CustomerCopyTradingPage({ data }: { data: CustomerData }) {
  const { t } = useLocale();
  const detailsDialogRef = useRef<HTMLDialogElement>(null);
  const application = data.copyTradingApplications[0];
  const approved = application?.status === "APPROVED" || application?.status === "ACTIVE" || application?.status === "AUTHORIZED";
  const pending = application ? ["PENDING", "NEW", "UNDER_REVIEW", "AUTHORIZATION_PENDING"].includes(application.status) : false;
  const rejected = application?.status === "REJECTED";
  const paused = application?.status === "PAUSED";
  const minimumBalance = Number(data.settings.copyTradingMinimumBalance ?? "20");
  const brokerUrl = data.settings.brokerReferralUrl;
  const whatsappNumber = data.settings.whatsappNumber?.replace(/[^\d]/g, "") ?? "";
  const whatsappUrl = application && whatsappNumber ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(`Hello Ayoub, I have submitted my Copy Trading application through the Ayoub Trader platform. Please review my request and confirm my account. Customer: ${data.client.name}. Reference: ${application.id}`)}` : "";
  const statusTone = approved ? "active" : rejected ? "rejected" : paused ? "paused" : application?.status === "UNDER_REVIEW" || application?.status === "AUTHORIZATION_PENDING" ? "review" : application ? "pending" : "empty";
  const statusLabel = application ? application.status.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase()) : t("No application yet");
  const statusDescription = approved
    ? t("Your Copy Trading application has been approved. Your account has access to Copy Trading features.")
    : rejected
      ? t("This application was not approved. Review the administrator’s feedback and submit updated details if needed.")
      : paused
        ? t("Your Copy Trading access is paused. Contact support if you need help restoring access.")
        : application?.status === "UNDER_REVIEW"
          ? t("An administrator is reviewing your account details. We’ll update your status when the review is complete.")
          : application?.status === "AUTHORIZATION_PENDING"
            ? t("Your application is waiting for broker authorization.")
            : application
              ? t("Your application has been received and is waiting for manual verification.")
              : t("Apply to connect your trading account to our Copy Trading service.");
  const StatusIcon = approved ? CheckCircle2 : rejected ? CircleAlert : paused ? LockKeyhole : application?.status === "UNDER_REVIEW" ? Eye : Clock3;
  const maskedAccountLogin = application?.accountLogin ? `•••• ${application.accountLogin.slice(-4)}` : t("Not provided");
  const registrationType = application?.registrationType.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

  return (
    <div className="client-page client-copy-page">
      <section className="copy-page-hero">
        <div className="copy-page-hero-copy">
          <p className="copy-page-kicker"><span />{t("COPY TRADING")}</p>
          <h1>{t("Copy Trading")}</h1>
          <p>{t("Follow a professional trading strategy with secure, read-only account access.")}</p>
          <div className="copy-page-hero-note"><ShieldCheck size={15} /><span>{t("Your broker credentials remain protected")}</span></div>
        </div>
        <div className="copy-page-hero-art" aria-hidden="true"><ChartNoAxesCombined size={34} /><span>01</span></div>
      </section>

      <section className="copy-page-benefits" aria-label={t("Copy Trading benefits")}>
        <article><span><ChartNoAxesCombined size={19} /></span><div><h2>{t("Professional strategy")}</h2><p>{t("Follow a managed trading approach")}</p></div></article>
        <article><span><ShieldCheck size={19} /></span><div><h2>{t("Secure and reliable")}</h2><p>{t("Read-only account credentials")}</p></div></article>
        <article><span><Zap size={19} /></span><div><h2>{t("Automatic execution")}</h2><p>{t("Trades follow the active strategy")}</p></div></article>
        <article><span><Crown size={19} /></span><div><h2>{t("Member benefits")}</h2><p>{t("Private Rooms access after approval")}</p></div></article>
      </section>

      {application ? <section className={`copy-status-panel is-${statusTone}`} aria-labelledby="copy-status-title">
        <div className="copy-status-primary">
          <span className="copy-status-emblem"><StatusIcon size={25} /></span>
          <div><p className="copy-status-eyebrow">{t("YOUR APPLICATION STATUS")}</p><h2 id="copy-status-title">{statusLabel}</h2><p className="copy-status-description">{statusDescription}</p></div>
        </div>
        <dl className="copy-status-meta">
          <div><dt>{t("Application ID")}</dt><dd className="copy-status-id">{application.id}</dd></div>
          <div><dt>{t("Submitted")}</dt><dd>{dateLabel(application.submittedAt)}</dd></div>
          <div><dt>{t("Broker and platform")}</dt><dd>{application.brokerName} · {application.tradingPlatform}</dd></div>
        </dl>
        <div className="copy-status-actions">
          <button type="button" onClick={() => detailsDialogRef.current?.showModal()} aria-haspopup="dialog"><Eye size={15} />{t("View details")}<ArrowRight size={14} /></button>
          {whatsappUrl && !approved && <a href={whatsappUrl} target="_blank" rel="noreferrer">{rejected ? t("Contact support") : t("Confirm via WhatsApp")} <ArrowRight size={13} /></a>}
        </div>
        {rejected && application.rejectionReason && <p className="copy-status-feedback"><strong>{t("Administrator feedback")}</strong>{application.rejectionReason}</p>}
      </section> : <section className="copy-empty-status">
        <span><CheckCircle2 size={21} /></span><div><p className="copy-status-eyebrow">{t("YOUR APPLICATION STATUS")}</p><h2>{t("No application yet")}</h2><p>{t("Start with your broker details and a verified trading account.")}</p></div>
        <a href="#copy-application">{t("Start application")} <ArrowRight size={14} /></a>
      </section>}

      <section className="copy-page-promo">
        <div className="copy-page-promo-copy"><p className="copy-page-kicker"><span />{t("BROKER PROMOTION")}</p><h2>{t("Start Copy Trading Today")}</h2><p>{data.settings.copyTradingBrokerPromo}</p><small>{t("Eligibility and bonus terms are controlled by the broker. Deposits do not automatically guarantee a bonus.")}</small>
          {(brokerUrl || !application || rejected) && <a href={brokerUrl || "#copy-application"} target={brokerUrl ? "_blank" : undefined} rel={brokerUrl ? "noreferrer" : undefined}>{brokerUrl ? t("Learn more") : t("Get started")} <ArrowRight size={14} /></a>}
        </div>
      </section>

      {approved && <section className="copy-access-panel">
        <span className="copy-access-icon"><Crown size={20} /></span>
        <div><p className="copy-status-eyebrow">{t("APPROVED ACCOUNT")}</p><h2>{t("Private Rooms access")}</h2><p>{data.copyTradingFreeRoomIds.length ? t("Your approved account includes FREE Private Rooms access.") : t("Your Copy Trading account is active.")}</p></div>
        <span className="copy-access-count"><strong>{data.copyTradingFreeRoomIds.length}</strong><small>{t("rooms")}</small></span>
        <Link href="/app/rooms">{t("Open rooms")} <ArrowRight size={14} /></Link>
      </section>}

      {(!application || rejected) && <section id="copy-application" className="copy-application-panel" aria-labelledby="copy-application-title">
        <header className="copy-application-heading">
          <span><UsersRound size={20} /></span><div><p className="copy-page-kicker"><span />{t("ACCESS REQUEST")}</p><h2 id="copy-application-title">{t("Copy Trading Application")}</h2><p>{t("Complete the form to request access to our copy trading service.")}</p></div>
          <div className="copy-minimum-chip"><small>{t("REQUIRED MINIMUM")}</small><strong>${minimumBalance.toLocaleString("en-US")}</strong></div>
        </header>
        <CopyTradingRequestForm />
      </section>}

      {application && <dialog ref={detailsDialogRef} className="copy-details-dialog" aria-labelledby="copy-details-title" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <header className="copy-details-header"><div><p className="copy-page-kicker"><span />{t("APPLICATION DETAILS")}</p><h2 id="copy-details-title">{t("Your Copy Trading application")}</h2></div><button type="button" aria-label={t("Close details")} onClick={() => detailsDialogRef.current?.close()}><X size={18} /></button></header>
        <div className="copy-details-body">
          <div className={`copy-details-status is-${statusTone}`}><StatusIcon size={18} /><div><strong>{statusLabel}</strong><p>{statusDescription}</p></div></div>
          <dl className="copy-details-grid">
            <div><dt>{t("Application ID")}</dt><dd className="copy-status-id">{application.id}</dd></div>
            <div><dt>{t("Submitted")}</dt><dd>{dateLabel(application.submittedAt)}</dd></div>
            <div><dt>{t("Broker name")}</dt><dd>{application.brokerName}</dd></div>
            <div><dt>{t("Trading platform")}</dt><dd>{application.tradingPlatform}</dd></div>
            <div><dt>{t("Account login")}</dt><dd>{maskedAccountLogin}</dd></div>
            <div><dt>{t("Trading server")}</dt><dd>{application.tradingServer ?? application.serverName ?? t("Not provided")}</dd></div>
            <div><dt>{t("Registration type")}</dt><dd>{registrationType}</dd></div>
            {application.approvedAt && <div><dt>{t("Approved on")}</dt><dd>{dateLabel(application.approvedAt)}</dd></div>}
            {application.rejectedAt && <div><dt>{t("Updated on")}</dt><dd>{dateLabel(application.rejectedAt)}</dd></div>}
          </dl>
          {rejected && application.rejectionReason && <div className="copy-details-feedback"><strong>{t("Administrator feedback")}</strong><p>{application.rejectionReason}</p></div>}
        </div>
        <footer className="copy-details-footer"><span>{t("Your investor password is never shown here.")}</span><button type="button" onClick={() => detailsDialogRef.current?.close()}>{t("Close")}</button></footer>
      </dialog>}
    </div>
  );
}

export function CustomerTransactionsPage({ data }: { data: CustomerData }) {
  return <div className="client-page"><div className="client-welcome"><div><p className="client-eyebrow">ACCOUNT ACTIVITY</p><h1>Transactions</h1><p>Financial records attached to your customer account.</p></div><ArrowLeftRight size={22} className="client-accent-icon" /></div>{data.transactions.length ? <div className="client-list client-transactions">{data.transactions.map((transaction) => <article className="client-list-row" key={transaction.id}><span className={`client-transaction-mark is-${transaction.type.toLowerCase()}`}>{transaction.type === "DEPOSIT" ? <ArrowDownLeft size={16} /> : transaction.type === "WITHDRAWAL" ? <ArrowUpRight size={16} /> : <ArrowLeftRight size={16} />}</span><div><strong>{transaction.type.replaceAll("_", " ")}</strong><small>{dateLabel(transaction.createdAt)} · {transaction.room?.name ?? transaction.status}</small>{transaction.reference && <small>Ref {transaction.reference}</small>}</div><b>{amount(transaction.amount, transaction.currency)}</b></article>)}</div> : <div className="client-empty client-empty-large"><ArrowLeftRight size={23} /><strong>No transaction records yet</strong><span>Deposits, withdrawals, and recorded profit will appear here when an administrator adds them.</span></div>}</div>;
}

export function CustomerProfilePage({ data }: { data: CustomerData }) {
  const activeMembership = data.memberships.find((membership) => membership.status === "ACTIVE" && new Date(membership.expiresAt) > new Date());
  const rooms = [...new Set(data.memberships.flatMap((membership) => membership.assignments.map(({ room }) => room.name)))];
  return <div className="client-page"><div className="client-welcome"><div><p className="client-eyebrow">ACCOUNT</p><h1>Profile</h1><p>Your client identity and access status.</p></div><span className="client-profile-avatar">{data.client.name.slice(0, 1).toUpperCase()}</span></div><section className="client-profile-panel"><dl><div><dt>Full name</dt><dd>{data.client.name}</dd></div><div><dt>Email</dt><dd>{data.client.email}</dd></div><div><dt>Client ID</dt><dd>{data.client.clientId}</dd></div><div><dt>Room access</dt><dd>{rooms.join(", ") || "No room assigned"}</dd></div><div><dt>Membership</dt><dd>{activeMembership ? `Active through ${dateLabel(activeMembership.expiresAt)}` : "No active membership"}</dd></div><div><dt>Appointments</dt><dd>{data.bookings.length} coaching records</dd></div></dl></section><section className="client-section"><div className="client-section-heading"><div><p className="client-eyebrow">PROFILE & SECURITY</p><h2>Account details</h2></div></div><VipProfileForm name={data.client.name} phone={data.client.phone} /></section><section className="client-section"><div className="client-section-heading"><div><p className="client-eyebrow">NOTIFICATIONS</p><h2>Room messages</h2></div></div><form action={updateRoomNotificationPreference} className="flex flex-wrap items-center justify-between gap-4 border border-[#172019]/10 bg-white p-4"><label className="flex items-center gap-3 text-sm font-semibold"><input className="size-4 accent-[#087a2f]" type="checkbox" name="roomNotificationsEnabled" defaultChecked={data.client.roomNotificationsEnabled} /><span>Notify me about messages in my rooms</span></label><button className="min-h-10 bg-[#172019] px-4 text-xs font-bold text-white transition hover:bg-[#087a2f]" type="submit">Save notification settings</button></form></section><section className="client-section"><div className="client-section-heading"><div><p className="client-eyebrow">SCHEDULE</p><h2>Meetings</h2></div><Link href="/app/appointments">View schedule <ArrowRight size={14} /></Link></div>{data.bookings.length ? <div className="client-list">{data.bookings.slice(0, 3).map((booking) => <div className="client-list-row" key={booking.id}><span className="client-transaction-mark"><CalendarDays size={16} /></span><div><strong>{booking.package} · {booking.status}</strong><small>{booking.sessions.length} sessions · {dateLabel(booking.startDate)} – {dateLabel(booking.endDate)}</small></div></div>)}</div> : <div className="client-empty"><CalendarDays size={20} /><strong>No meetings scheduled</strong><span>Your confirmed schedule will appear here.</span></div>}</section><form action={signOutVipClient}><button className="client-signout" type="submit"><LogOut size={16} />Sign out</button></form></div>;
}

export function CustomerRoomDetailPage({ data, slug }: { data: CustomerData; slug: string }) {
  const room = data.assignedRooms.find((entry) => entry.slug === slug);
  if (!room) return <div className="client-page"><div className="client-empty client-empty-large"><LockKeyhole size={23} /><strong>Room access unavailable</strong><span>This room is not assigned to an active membership on your account.</span><Link href="/app/rooms">Back to rooms <ArrowRight size={14} /></Link></div></div>;

  const posts = [...room.posts].sort((a, b) => new Date(a.publishedAt ?? a.createdAt).getTime() - new Date(b.publishedAt ?? b.createdAt).getTime());
  return (
    <div className="client-page">
      <div className="client-welcome"><div><p className="client-eyebrow">{room.category.toUpperCase()} ROOM</p><h1>{room.name}</h1><p>{room.description}</p></div><LockKeyhole size={22} className="client-accent-icon" /></div>
      <section className="client-room-chat" aria-label={`${room.name} conversation`}>
        <header className="client-room-chat-head"><div><span>Ayoub Trader</span><small>Admin updates</small></div><BadgeCheck size={17} /></header>
        <div className="client-room-chat-feed">
          {posts.length ? posts.map((post) => (
            <article className={`client-room-message ${post.isPinned ? "is-pinned" : ""}`} key={post.id}>
              <div className="client-room-message-meta"><strong>{post.isPinned ? "Pinned update" : "Admin update"}</strong><time>{post.publishedAt ? dateLabel(post.publishedAt) : ""}</time></div>
              <h2>{post.title}</h2>
              <div className="client-room-message-body">{post.body}</div>
              {post.attachments.length > 0 && <div className="client-post-attachments">{post.attachments.map((attachment) => <VipAttachmentDownload key={attachment.id} id={attachment.id} filename={attachment.filename} mimeType={attachment.mimeType} />)}</div>}
            </article>
          )) : <div className="client-empty client-empty-large"><ChartNoAxesCombined size={22} /><strong>No published updates</strong><span>New room posts will appear here.</span></div>}
        </div>
      </section>
      <Link className="client-back-link" href="/app/rooms">Back to rooms <ArrowRight size={14} /></Link>
    </div>
  );
}

export function CustomerAppointmentsPage({ data }: { data: CustomerData }) {
  return (
    <div className="client-page">
      <div className="client-welcome"><div><p className="client-eyebrow">SCHEDULE</p><h1>Appointments</h1><p>Your recurring coaching schedule and meeting history.</p></div><CalendarDays size={22} className="client-accent-icon" /></div>
      <CustomerAppointmentForm />
      {data.bookings.length ? data.bookings.map((booking) => <section className="client-section client-booking" key={booking.id}><div className="client-section-heading"><div><p className="client-eyebrow">{booking.package} · {booking.status}</p><h2>{dateLabel(booking.startDate)} – {dateLabel(booking.endDate)}</h2></div><span className="client-status">{booking.remainingSessions} REMAINING</span></div><p className="client-muted">{booking.meetingMode === "IN_PERSON" ? `In person · ${booking.meetingCity ?? "City not listed"}` : "Online session"}</p><div className="client-booking-sessions">{booking.sessions.map((session) => <div key={session.id}><span>{dateLabel(session.date)}</span><strong>{String(Math.floor(session.startMinute / 60)).padStart(2, "0")}:{String(session.startMinute % 60).padStart(2, "0")}</strong><small>{session.status}</small></div>)}</div></section>) : <div className="client-empty client-empty-large"><CalendarDays size={23} /><strong>No appointments yet</strong><span>Your recurring schedule requests will appear here.</span></div>}
    </div>
  );
}
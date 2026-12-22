"use client";

import Link from "next/link";
import { ArrowRight, CalendarDays, ChartNoAxesCombined, ChevronRight, Clock3, Crown, DoorOpen, LockKeyhole, MessageSquareText, ShieldCheck } from "lucide-react";
import type { getCustomerAppData, getCustomerRoomData } from "../server/workspace-queries";
import { useLocale } from "./LocaleProvider";
import CustomerProfileView from "./CustomerProfileView";

type CustomerData = Awaited<ReturnType<typeof getCustomerAppData>>;
type CustomerRoomData = Awaited<ReturnType<typeof getCustomerRoomData>>;

function dateLabel(value: string | Date, locale: string) {
  const dateLocale = locale === "fr" ? "fr-FR" : locale === "ar" ? "ar" : "en-US";
  return new Intl.DateTimeFormat(dateLocale, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}

function membershipIsValid(membership: CustomerData["memberships"][number]) {
  const now = new Date();
  return membership.status === "ACTIVE" && new Date(membership.startsAt) <= now && new Date(membership.expiresAt) > now;
}

export function CustomerHomePage({ data }: { data: CustomerData }) {
  const { locale, t } = useLocale();
  const now = new Date();
  const activeMembership = data.memberships.find(membershipIsValid);
  const latestMembership = activeMembership ?? data.memberships[0];
  const account = data.copyTradingAccount;
  const copyTradingActive = account?.status === "APPROVED" && Boolean(account.expiresAt && new Date(account.expiresAt) > now);
  const copyTradingStatus = !account ? "Not applied" : copyTradingActive ? "Active" : account.status === "APPROVED" ? account.expiresAt ? "Expired" : "Approved" : account.status === "EXPIRED" ? "Expired" : account.status === "PENDING" ? "Under review" : account.status === "SUSPENDED" ? "Paused" : "Rejected";
  const totalRoomUpdates = data.rooms.reduce((total, room) => total + room._count.posts, 0);
  const membershipDaysLeft = activeMembership ? Math.max(0, Math.ceil((new Date(activeMembership.expiresAt).getTime() - now.getTime()) / 86_400_000)) : null;

  return <div className="client-page client-home">
    <header className="client-welcome client-home-welcome"><div><p className="client-eyebrow">{t("MEMBER OVERVIEW")}</p><h1>{t("Welcome back,")} <span>{data.client.firstName}</span></h1><p>{t("Your private rooms, membership, and copy trading at a glance.")}</p><span className="client-home-welcome-accent" /></div></header>
    <section className="client-stat-grid" aria-label={t("Account overview")}>
      <Link href="/app/rooms" className="client-home-stat"><span className="client-stat-icon"><DoorOpen size={18} /></span><div><small>{t("Rooms you can access")}</small><strong>{data.rooms.length.toLocaleString(locale)}</strong></div><ChevronRight className="client-home-stat-chevron" size={17} /></Link>
      <Link href="/app/rooms" className="client-home-stat"><span className="client-stat-icon"><MessageSquareText size={18} /></span><div><small>{t("Room updates")}</small><strong>{totalRoomUpdates.toLocaleString(locale)}</strong></div><ChevronRight className="client-home-stat-chevron" size={17} /></Link>
      <Link href="/app/profile" className="client-home-stat is-membership"><span className="client-stat-icon"><Crown size={18} /></span><div><small>{t("Membership")}</small><strong className="client-home-stat-label">{t(activeMembership ? "Active" : "Inactive")}</strong></div><ChevronRight className="client-home-stat-chevron" size={17} /></Link>
      <Link href="/app/copy-trading" className="client-home-stat"><span className="client-stat-icon"><ChartNoAxesCombined size={18} /></span><div><small>{t("Copy trading")}</small><strong className="client-home-stat-label">{t(copyTradingStatus)}</strong></div><ChevronRight className="client-home-stat-chevron" size={17} /></Link>
    </section>
    <div className="client-home-service-grid">
      <section className="client-section client-home-service is-membership">
        <div className="client-section-heading"><div><p className="client-eyebrow"><Crown size={15} />{t("PRIVATE MEMBERSHIP")}</p><h2>{t("Membership details")}</h2></div><LockKeyhole size={19} /></div>
        <div className="client-home-details">
          <div><span>{t("Status")}</span><strong className={`client-home-status${activeMembership ? " is-active" : ""}`}>{t(activeMembership ? "Active" : latestMembership?.status === "SUSPENDED" ? "Suspended" : latestMembership && new Date(latestMembership.expiresAt) <= now ? "Expired" : latestMembership ? "Scheduled" : "Not assigned")}</strong></div>
          <div><span>{t("Started")}</span><strong><CalendarDays size={14} />{latestMembership ? dateLabel(latestMembership.startsAt, locale) : t("Not available")}</strong></div>
          <div><span>{t(activeMembership ? "Renews / ends" : "Last expiry")}</span><strong><CalendarDays size={14} />{latestMembership ? dateLabel(latestMembership.expiresAt, locale) : t("Not available")}</strong></div>
        </div>
        {membershipDaysLeft !== null && <p className="client-home-detail-note"><Clock3 size={14} />{membershipDaysLeft === 0 ? t("Membership ends today") : `${membershipDaysLeft.toLocaleString(locale)} ${t("days remaining")}`}</p>}
        <Link className="client-home-service-link" href="/app/profile">{t("View account details")} <ArrowRight size={14} /></Link>
      </section>
      <section className="client-section client-home-service is-copy-trading">
        <div className="client-section-heading"><div><p className="client-eyebrow"><ChartNoAxesCombined size={15} />{t("TRADING SERVICE")}</p><h2>{t("Copy trading")}</h2></div><ChartNoAxesCombined size={20} /></div>
        <div className="client-home-copy-status"><span className={`client-home-status-mark${copyTradingActive ? " is-active" : account ? " is-pending" : ""}`}><ChartNoAxesCombined size={18} /></span><div><strong>{t(copyTradingStatus)}</strong><small>{account?.type === "OUR_BROKER" ? t("Ayoub Trader broker") : account?.brokerName || (account ? t("External broker") : t("No application submitted"))}</small></div></div>
        {account && <div className="client-home-details">
          <div><span>{t(account.activatedAt ? "Activated" : "Submitted")}</span><strong><CalendarDays size={14} />{dateLabel(account.activatedAt ?? account.submittedAt, locale)}</strong></div>
          {account.expiresAt && <div><span>{t("Access expires")}</span><strong><CalendarDays size={14} />{dateLabel(account.expiresAt, locale)}</strong></div>}
        </div>}
        <Link className="client-home-service-link" href="/app/copy-trading">{t("Manage copy trading")} <ArrowRight size={14} /></Link>
      </section>
    </div>
    <section className="client-section client-home-rooms"><div className="client-section-heading"><div><p className="client-eyebrow"><LockKeyhole size={14} />{t("ROOM ACCESS")}</p><h2>{t("My private rooms")}</h2><p className="client-section-description">{data.rooms.length.toLocaleString(locale)} {t("rooms")} · {totalRoomUpdates.toLocaleString(locale)} {t("updates available")}</p></div><Link href="/app/rooms">{t("View all rooms")} <ArrowRight size={14} /></Link></div>
      {data.rooms.length ? <div className="client-room-list">{data.rooms.map((room) => <article className={`client-room-card is-authorized${room.name.toLowerCase().includes("vip") ? " is-vip" : ""}${room.name.toLowerCase().includes("standard") ? " is-standard" : ""}${room.name.toLowerCase().includes("pro") ? " is-pro" : ""}`} key={room.id}><div className={`client-room-cover${room.coverImage ? "" : " is-placeholder"}`}>{room.coverImage ? <img src={room.coverImage} alt="" loading="lazy" /> : <span className="client-room-placeholder-mark" aria-hidden="true">{room.name.toLowerCase().includes("vip") ? <Crown size={24} /> : room.name.toLowerCase().includes("pro") || room.name.toLowerCase().includes("standard") ? <ChartNoAxesCombined size={24} /> : <DoorOpen size={24} />}</span>}<span className="client-status is-active">{t("ACTIVE")}</span></div><div className="client-room-card-body"><div className="client-room-card-top"><div><p className="client-eyebrow">{t("PRIVATE ROOM")}</p><h2>{room.name}</h2></div></div><p>{room.description || t("Private updates from your admin team.")}</p><div className="client-room-card-meta"><span><MessageSquareText size={13} />{room._count.posts.toLocaleString(locale)} {t("posts")}</span><span><CalendarDays size={13} />{room.posts[0] ? `${t("Updated")} ${dateLabel(room.posts[0].createdAt, locale)}` : t("No updates yet")}</span></div><div className="client-room-card-footer"><Link href={`/app/rooms/${room.slug}`}>{t("Open room")} <ArrowRight size={14} /></Link></div></div></article>)}</div> : <div className="client-empty"><LockKeyhole size={22} /><strong>{t("No room access yet")}</strong><span>{t("Your administrator will add rooms to your account.")}</span></div>}
    </section>
  </div>;
}

export function CustomerRoomsPage({ data }: { data: CustomerData }) {
  const { locale, t } = useLocale();
  const activeMembership = data.memberships.some(membershipIsValid);
  const totalUpdates = data.rooms.reduce((total, room) => total + room._count.posts, 0);

  return <div className="client-page client-private-rooms">
    <header className="client-welcome"><div><p className="client-eyebrow">{t("YOUR ROOM ACCESS")}</p><h1>{t("Private Rooms")}</h1><p>{t("Your assigned private trading spaces and latest updates.")}</p></div><DoorOpen size={23} className="client-accent-icon" /></header>
    <section className="client-stat-grid client-private-room-stats" aria-label="Private room overview">
      <article><span className="client-stat-icon"><DoorOpen size={18} /></span><div><small>{t("Assigned rooms")}</small><strong>{data.rooms.length.toLocaleString(locale)}</strong></div></article>
      <article><span className="client-stat-icon"><MessageSquareText size={18} /></span><div><small>{t("Room updates")}</small><strong>{totalUpdates.toLocaleString(locale)}</strong></div></article>
      <article><span className="client-stat-icon"><ShieldCheck size={18} /></span><div><small>{t("Membership")}</small><strong>{t(activeMembership ? "Active" : "Inactive")}</strong></div></article>
    </section>
    {data.rooms.length ? <div className="client-room-list client-private-room-list">{data.rooms.map((room) => <article className="client-room-card client-private-room-card is-authorized" key={room.id}>
      <div className={`client-room-cover${room.coverImage ? "" : " is-placeholder"}`} style={room.coverImage ? { backgroundImage: `linear-gradient(180deg, rgba(3,11,10,.04), rgba(3,11,10,.42)), url("${room.coverImage.replaceAll('"', "%22")}")` } : undefined}>{!room.coverImage && <DoorOpen size={24} />}<span className="dash-room-status is-live">{t("Assigned")}</span></div>
      <div className="client-room-card-body"><div className="client-room-card-top"><div><p className="client-eyebrow">{t("PRIVATE ROOM")}</p><h2>{room.name}</h2></div></div><p>{room.description || t("Private updates from your admin team.")}</p><div className="client-room-card-meta"><span><MessageSquareText size={13} />{room._count.posts.toLocaleString(locale)} {t("updates")}</span><span><CalendarDays size={13} />{room.posts[0] ? `${t("Updated")} ${dateLabel(room.posts[0].createdAt, locale)}` : t("No updates yet")}</span></div><div className="client-room-card-footer"><Link href={`/app/rooms/${room.slug}`}>{t("Open room")} <ArrowRight size={14} /></Link></div></div>
    </article>)}</div> : <div className="client-empty client-empty-large"><LockKeyhole size={23} /><strong>{t("No room access yet")}</strong><span>{t("Your administrator will add rooms to your account.")}</span></div>}
  </div>;
}

export function CustomerProfilePage({ data }: { data: CustomerData }) {
  return <CustomerProfileView data={data} />;
}

export function CustomerRoomDetailPage({ room }: { room: CustomerRoomData }) {
  const { locale, t } = useLocale();
  const totalPages = Math.max(1, Math.ceil(room.postsTotal / room.postsPageSize));
  return <div className="client-page">
    <header className="client-welcome"><div><p className="client-eyebrow">{t("PRIVATE ROOM")}</p><h1>{room.name}</h1><p>{room.description}</p></div><LockKeyhole size={22} /></header>
    <section className="client-room-chat" aria-label={`${room.name} ${t("posts")}`}><header className="client-room-chat-head"><div><span>{t("Room updates")}</span><small>{t("Read-only")}</small></div><ShieldCheck size={17} /></header>
      <div className="client-room-chat-feed">{room.posts.length ? room.posts.map((post) => <article className={`client-room-message${post.isPinned ? " is-pinned" : ""}`} key={post.id}>
        <div className="client-room-message-meta"><strong>{t(post.isPinned ? "Pinned update" : "Admin update")}</strong><time>{dateLabel(post.createdAt, locale)}</time></div>
        {post.body && <div className="client-room-message-body">{post.body}</div>}
        {post.attachments.length > 0 && <div className="client-post-attachments">{post.attachments.map((attachment) => attachment.mimeType.startsWith("image/")
          ? <a key={attachment.id} href={attachment.url} target="_blank" rel="noreferrer"><img src={attachment.url} alt="Room attachment" loading="lazy" /></a>
          : <audio key={attachment.id} controls preload="metadata" src={attachment.url}>{t("Audio playback is not supported.")}</audio>)}</div>}
      </article>) : <div className="client-empty client-empty-large"><MessageSquareText size={22} /><strong>{t("No posts yet")}</strong><span>{t("New updates will appear here.")}</span></div>}</div>
      {totalPages > 1 && <nav className="client-room-pagination" aria-label={t("Post pages")}><Link aria-disabled={room.postsPage <= 1} href={`/app/rooms/${room.slug}?page=${Math.max(1, room.postsPage - 1)}`}>{t("Previous")}</Link><span>{t("Page")} {room.postsPage.toLocaleString(locale)} {t("of")} {totalPages.toLocaleString(locale)}</span><Link aria-disabled={room.postsPage >= totalPages} href={`/app/rooms/${room.slug}?page=${Math.min(totalPages, room.postsPage + 1)}`}>{t("Next")}</Link></nav>}
      <footer className="client-room-readonly"><LockKeyhole size={15} /><span>{t("Posts in this room are read-only for customers.")}</span></footer>
    </section>
    <Link className="client-back-link" href="/app/rooms">{t("Back to rooms")} <ArrowRight size={14} /></Link>
  </div>;
}
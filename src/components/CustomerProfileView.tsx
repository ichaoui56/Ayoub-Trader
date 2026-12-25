"use client";

import Link from "next/link";
import { ArrowRight, BadgeCheck, CalendarDays, ChartNoAxesCombined, ChevronRight, Clock3, Crown, LockKeyhole, Mail, MessageSquareText, Phone, Settings, ShieldCheck, UserRound } from "lucide-react";
import type { getCustomerAppData } from "../server/workspace-queries";
import { useLocale } from "./LocaleProvider";
import VipProfileForm from "./VipProfileForm";
import CustomerNotificationSettings from "./CustomerNotificationSettings";

type CustomerData = Awaited<ReturnType<typeof getCustomerAppData>>;

function dateLabel(value: string, locale: string) {
  const dateLocale = locale === "fr" ? "fr-FR" : locale === "ar" ? "ar" : "en-US";
  return new Intl.DateTimeFormat(dateLocale, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}

function accessPeriodLabel(start: string, end: string, t: (phrase: string) => string) {
  const startsAt = new Date(start);
  const expiresAt = new Date(end);
  const monthDifference = (expiresAt.getUTCFullYear() - startsAt.getUTCFullYear()) * 12
    + expiresAt.getUTCMonth() - startsAt.getUTCMonth();
  const completedMonths = Math.max(0, monthDifference - (expiresAt.getUTCDate() < startsAt.getUTCDate() ? 1 : 0));
  const years = Math.floor(completedMonths / 12);
  const months = completedMonths % 12;
  if (years) return `${years} ${t(years === 1 ? "Year" : "Years")}${months ? ` ${months} ${t("Months")}` : ""}`;
  if (completedMonths) return `${completedMonths} ${t(completedMonths === 1 ? "Month" : "Months")}`;
  const days = Math.max(1, Math.ceil((expiresAt.getTime() - startsAt.getTime()) / 86_400_000));
  return `${days} ${t(days === 1 ? "Day" : "Days")}`;
}

export default function CustomerProfileView({ data }: { data: CustomerData }) {
  const { locale, t } = useLocale();
  const now = new Date();
  const activeMembership = data.memberships.find((membership) => membership.status === "ACTIVE" && new Date(membership.startsAt) <= now && new Date(membership.expiresAt) > now);
  const latestMembership = data.memberships[0];
  const copyAccount = data.copyTradingAccount;
  const copyTradingActive = copyAccount?.status === "APPROVED" && Boolean(copyAccount.expiresAt && new Date(copyAccount.expiresAt) > now);
  const copyTradingStatus = !copyAccount ? "Not enrolled"
    : copyTradingActive ? "Active"
      : copyAccount.status === "PENDING" ? "Under review"
        : copyAccount.status.charAt(0) + copyAccount.status.slice(1).toLowerCase();
  const membershipStatus = activeMembership ? "Active"
    : latestMembership?.status === "SUSPENDED" ? "Suspended"
      : latestMembership?.status === "ACTIVE" && new Date(latestMembership.startsAt) > now ? "Upcoming"
        : latestMembership ? "Expired" : "No membership";

  return <div className="client-page client-profile-page">
    <header className="client-profile-hero">
      <div className="client-profile-avatar-wrap"><span className="client-profile-avatar">{data.client.profileImage ? <img src={data.client.profileImage} alt="" /> : data.client.firstName.slice(0, 1).toUpperCase()}</span><span className="client-profile-avatar-mark"><Crown size={13} /></span></div>
      <div className="client-profile-identity"><p className="client-eyebrow">{t("CUSTOMER PROFILE")}</p><h1>{data.client.name}</h1><span>@{data.client.username}</span></div>
      <div className="client-profile-hero-status"><span className="client-profile-status-label"><i />{t("Account active")}</span><small><CalendarDays size={14} />{t("Member since")} {dateLabel(data.client.createdAt.toISOString(), locale)}</small></div>
    </header>

    <section className="client-profile-panel client-profile-details">
      <div className="client-profile-section-heading"><div className="client-profile-heading-copy"><span className="client-profile-heading-icon"><UserRound size={19} /></span><div><p className="client-eyebrow">{t("YOUR ACCOUNT")}</p><h2>{t("Personal details")}</h2><p className="client-profile-details-description">{t("Your account information")}</p></div></div></div>
      <dl>
        <div><dt><span className="client-profile-detail-icon"><UserRound size={16} /></span><span>{t("Full name")}</span></dt><dd>{data.client.name}</dd></div>
        <div><dt><span className="client-profile-detail-icon"><Mail size={16} /></span><span>{t("Email address")}</span></dt><dd>{data.client.email}</dd></div>
        <div><dt><span className="client-profile-detail-icon"><BadgeCheck size={16} /></span><span>{t("Username")}</span></dt><dd>@{data.client.username}</dd></div>
        <div><dt><span className="client-profile-detail-icon"><Phone size={16} /></span><span>{t("Phone number")}</span></dt><dd>{data.client.phone || t("Not added")}</dd></div>
      </dl>
    </section>

    <div className="client-profile-service-grid">
      <section className="client-profile-access is-premium" aria-labelledby="profile-room-access-title">
        <div className="client-profile-membership-header"><div className="client-profile-membership-identity"><span className="client-profile-membership-shield"><ShieldCheck size={38} /><Crown size={17} aria-hidden="true" /></span><div><h2 id="profile-room-access-title">{t("Private Community Rooms Membership")}</h2><p>{t("Your access to exclusive trading rooms.")}</p></div></div><span className={`client-profile-status is-${activeMembership ? "active" : "inactive"}`}>{t(activeMembership ? "Membership active" : membershipStatus)}{activeMembership && <BadgeCheck size={14} />}</span></div>
        <div className="client-profile-membership-summary">
          <div className="client-profile-membership-dates">
            <div><CalendarDays size={18} /><span><small>{t("Started")}</small><strong>{latestMembership ? dateLabel(latestMembership.startsAt, locale) : t("No membership period")}</strong></span></div>
            <div><CalendarDays size={18} /><span><small>{t("Expires")}</small><strong>{latestMembership ? dateLabel(latestMembership.expiresAt, locale) : t("No membership period")}</strong></span></div>
            <div className="client-profile-membership-duration"><strong>{latestMembership ? accessPeriodLabel(latestMembership.startsAt, latestMembership.expiresAt, t) : t(membershipStatus)}</strong><small>{t("Access Period")}</small></div>
          </div>
          <Crown className="client-profile-membership-crown" size={74} aria-hidden="true" />
        </div>
        <div className="client-profile-room-list">
          <div className="client-profile-list-heading"><strong>{t("Assigned Rooms")}</strong></div>
          {data.rooms.length ? data.rooms.map((room) => <Link className="client-profile-room" href={`/app/rooms/${room.slug}`} key={room.id}>
            <span className="client-profile-room-icon"><img src={room.coverImage || "/customer-dashboard-bull.png"} alt="" /></span><span className="client-profile-room-copy"><strong>{room.name}</strong><small>{room._count.posts.toLocaleString(locale)} {t("posts")}</small></span><span className="client-profile-room-access"><i />{t("Access active")}</span><ChevronRight size={20} aria-hidden="true" />
          </Link>) : <div className="client-profile-empty"><LockKeyhole size={17} /><span>{t("No private rooms are currently available to your account.")}</span></div>}
        </div>
        <Link className="client-profile-open-rooms" href="/app/rooms"><MessageSquareText size={16} />{t("Open Rooms")}<ArrowRight size={17} /></Link>
      </section>

      <section className="client-profile-access is-trading client-profile-copy-card" aria-labelledby="profile-copy-trading-title">
        <div className="client-profile-copy-banner">
          <div className="client-profile-copy-heading">
            <span className="client-profile-copy-icon"><ChartNoAxesCombined size={24} /></span>
            <div className="client-profile-copy-title"><h2 id="profile-copy-trading-title">{t("Copy Trading Subscription")}</h2><small>{copyAccount?.type === "OUR_BROKER" ? t("Ayoub Trader broker") : copyAccount?.brokerName || t("Copy Trading account")}</small></div>
            <span className={`client-profile-status is-${copyTradingActive ? "active" : "inactive"}`}>{t(copyTradingActive ? "Subscription active" : copyTradingStatus)}{copyTradingActive && <BadgeCheck size={14} />}</span>
          </div>
          <p>{t("Follow the best traders and copy their strategies.")}</p>
        </div>
        <div className="client-profile-copy-dates">
          <div><span className="client-profile-copy-date-icon"><CalendarDays size={18} /></span><span><small>{t(copyAccount?.activatedAt ? "Activated" : "APPLICATION SUBMITTED")}</small><strong>{copyAccount?.activatedAt ? dateLabel(copyAccount.activatedAt, locale) : copyAccount ? dateLabel(copyAccount.submittedAt, locale) : t("Not enrolled")}</strong></span></div>
          <div><span className="client-profile-copy-date-icon"><CalendarDays size={18} /></span><span><small>{t(copyAccount?.expiresAt ? "Expires" : "ACCOUNT STATUS")}</small><strong>{copyAccount?.expiresAt ? dateLabel(copyAccount.expiresAt, locale) : t(copyTradingStatus)}</strong></span></div>
        </div>
        <div className="client-profile-copy-duration"><Clock3 size={25} /><span><small>{t("Access Period")}</small><strong>{copyAccount?.activatedAt && copyAccount.expiresAt ? accessPeriodLabel(copyAccount.activatedAt, copyAccount.expiresAt, t) : t(copyTradingStatus)}</strong></span></div>
        <Link className="client-profile-service-link" href="/app/copy-trading"><Settings size={17} />{t(copyAccount ? "Manage Copy Trading" : "Explore Copy Trading")}<ArrowRight size={17} /></Link>
      </section>
    </div>

    <CustomerNotificationSettings />
    <VipProfileForm name={data.client.name} phone={data.client.phone} />
  </div>;
}
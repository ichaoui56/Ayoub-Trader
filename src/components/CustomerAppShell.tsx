"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BadgeCheck, Bell, ChartNoAxesCombined, ChevronDown, ChevronRight, Crown, Headset, House, Image as ImageIcon, LogOut, Mic2, Monitor, Moon, MessageSquareText, Search, Sun, UserRound, UsersRound, X } from "lucide-react";
import { signOutCustomer } from "../server/customer-account-actions";
import { getCustomerNotificationsPage, markVipNotificationRead } from "../server/customer-app-actions";
import Logo from "./Logo";
import { useLocale } from "./LocaleProvider";
import "../mobile-bottom-navigation.css";

const navigation = [
  { href: "/app", label: "Home", Icon: House, exact: true },
  { href: "/app/rooms", label: "Rooms", Icon: UsersRound },
  { href: "/app/copy-trading", label: "Copy Trading", Icon: ChartNoAxesCombined },
  { href: "/app/coaching", label: "Coaching", Icon: Headset },
  { href: "/app/profile", label: "Account", Icon: UserRound },
];

type CustomerThemePreference = "light" | "dark" | "system";

const themeOptions: { value: CustomerThemePreference; label: string; Icon: typeof Sun }[] = [
  { value: "light", label: "Light mode", Icon: Sun },
  { value: "dark", label: "Dark mode", Icon: Moon },
  { value: "system", label: "System mode", Icon: Monitor },
];

type CustomerNotification = { id: string; title: string; message: string; titleFr: string | null; titleAr: string | null; messageFr: string | null; messageAr: string | null; kind: string; roomSlug: string | null; createdAt: string; readAt: string | null };

function notificationDate(value: string, locale: string) {
  const dateLocale = locale === "fr" ? "fr-FR" : locale === "ar" ? "ar" : "en-US";
  return new Intl.DateTimeFormat(dateLocale, { month: "short", day: "numeric" }).format(new Date(value));
}

function notificationIcon(kind: string) {
  if (kind === "ROOM_IMAGE") return <ImageIcon size={16} aria-hidden="true" />;
  if (kind === "ROOM_VOICE") return <Mic2 size={16} aria-hidden="true" />;
  if (kind === "ROOM_TEXT" || kind === "ROOM_MIXED") return <MessageSquareText size={16} aria-hidden="true" />;
  return <BadgeCheck size={16} aria-hidden="true" />;
}

function localizedNotification(notification: CustomerNotification, locale: string) {
  if (locale === "fr") return { title: notification.titleFr || notification.title, message: notification.messageFr || (notification.kind === "ROOM_VOICE" ? "Message vocal" : notification.kind === "ROOM_IMAGE" ? "Photo" : notification.message) };
  if (locale === "ar") return { title: notification.titleAr || notification.title, message: notification.messageAr || (notification.kind === "ROOM_VOICE" ? "رسالة صوتية" : notification.kind === "ROOM_IMAGE" ? "صورة" : notification.message) };
  return { title: notification.title, message: notification.message };
}

function CustomerThemeBootstrap({ storageKey }: { storageKey: string }) {
  const safeStorageKey = JSON.stringify(storageKey).replaceAll("<", "\\u003c");
  const script = `(()=>{try{const k=${safeStorageKey};const s=localStorage.getItem(k);const p=s==="light"||s==="dark"||s==="system"?s:"system";const m=window.matchMedia("(prefers-color-scheme: dark)");const r=p==="system"?(m.matches?"dark":"light"):p;const e=document.currentScript&&document.currentScript.parentElement;if(e){e.dataset.customerTheme=r;e.dataset.customerThemePreference=p}}catch{}})()`;

  return <script type={typeof window === "undefined" ? "text/javascript" : "text/plain"} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: script }} />;
}

export default function CustomerAppShell({ children, client, supportEmail, whatsappNumber, notifications, unreadNotificationCount }: { children: React.ReactNode; client: { name: string; clientId: string }; supportEmail: string; whatsappNumber: string; notifications: CustomerNotification[]; unreadNotificationCount: number }) {
  const pathname = usePathname();
  const router = useRouter();
  const { locale, setLocale, t } = useLocale();
  const shellRef = useRef<HTMLDivElement>(null);
  const notificationMenuRef = useRef<HTMLDetailsElement>(null);
  const sidebarProfileMenuRef = useRef<HTMLDetailsElement>(null);
  const profileMenuRef = useRef<HTMLDetailsElement>(null);
  const notificationScrollRef = useRef<HTMLDivElement>(null);
  const notificationRequestVersion = useRef(0);
  const loadingMoreNotificationsRef = useRef(false);
  const storageKey = `ayoub-trader-customer-theme:${client.clientId}`;
  const avatarInitials = client.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "AT";
  const [locallyReadNotifications, setLocallyReadNotifications] = useState<Set<string>>(() => new Set());
  const [notificationsDrawerOpen, setNotificationsDrawerOpen] = useState(false);
  const [allNotifications, setAllNotifications] = useState<CustomerNotification[]>(notifications);
  const [notificationSearch, setNotificationSearch] = useState("");
  const [appliedNotificationSearch, setAppliedNotificationSearch] = useState("");
  const [notificationsOffset, setNotificationsOffset] = useState(0);
  const [notificationsHaveMore, setNotificationsHaveMore] = useState(true);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsLoadingMore, setNotificationsLoadingMore] = useState(false);
  const [notificationsLoadError, setNotificationsLoadError] = useState(false);
  const unreadNotifications = Math.max(0, unreadNotificationCount - locallyReadNotifications.size);
  const supportHref = supportEmail ? `mailto:${supportEmail}` : whatsappNumber ? `https://wa.me/${whatsappNumber.replace(/\D/g, "")}` : "";
  const [themePreference, setThemePreference] = useState<CustomerThemePreference>("system");
  const [activeTheme, setActiveTheme] = useState<"light" | "dark">("light");
  const themePreferenceRef = useRef<CustomerThemePreference>("system");
  const systemPrefersDark = useRef(false);

  useEffect(() => {
    setLocallyReadNotifications(new Set());
  }, [unreadNotificationCount]);

  useEffect(() => {
    if (notificationMenuRef.current) notificationMenuRef.current.open = false;
    if (sidebarProfileMenuRef.current) sidebarProfileMenuRef.current.open = false;
    if (profileMenuRef.current) profileMenuRef.current.open = false;
    setNotificationsDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!notificationsDrawerOpen) return;
    const timer = window.setTimeout(() => setAppliedNotificationSearch(notificationSearch.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [notificationSearch, notificationsDrawerOpen]);

  useEffect(() => {
    if (!notificationsDrawerOpen) return;
    let active = true;
    const requestVersion = ++notificationRequestVersion.current;
    setAllNotifications([]);
    setNotificationsOffset(0);
    setNotificationsHaveMore(true);
    setNotificationsLoading(true);
    setNotificationsLoadError(false);
    getCustomerNotificationsPage(appliedNotificationSearch, 0)
      .then((page) => {
        if (!active) return;
        setAllNotifications(page.notifications);
        setNotificationsOffset(page.nextOffset);
        setNotificationsHaveMore(page.hasMore);
      })
      .catch(() => {
        if (active) setNotificationsLoadError(true);
      })
      .finally(() => {
        if (active && requestVersion === notificationRequestVersion.current) setNotificationsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [appliedNotificationSearch, notificationsDrawerOpen]);

  useEffect(() => {
    if (!notificationsDrawerOpen) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setNotificationsDrawerOpen(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [notificationsDrawerOpen]);

  async function loadMoreNotifications() {
    if (!notificationsDrawerOpen || !notificationsHaveMore || notificationsLoading || notificationsLoadingMore || loadingMoreNotificationsRef.current) return;
    loadingMoreNotificationsRef.current = true;
    setNotificationsLoadingMore(true);
    setNotificationsLoadError(false);
    const requestVersion = notificationRequestVersion.current;
    try {
      const page = await getCustomerNotificationsPage(appliedNotificationSearch, notificationsOffset);
      if (requestVersion !== notificationRequestVersion.current) return;
      setAllNotifications((current) => {
        const existingIds = new Set(current.map((notification) => notification.id));
        return [...current, ...page.notifications.filter((notification) => !existingIds.has(notification.id))];
      });
      setNotificationsOffset(page.nextOffset);
      setNotificationsHaveMore(page.hasMore);
    } catch {
      if (requestVersion === notificationRequestVersion.current) setNotificationsLoadError(true);
    } finally {
      loadingMoreNotificationsRef.current = false;
      if (requestVersion === notificationRequestVersion.current) setNotificationsLoadingMore(false);
    }
  }

  async function openNotification(notification: CustomerNotification) {
    if (notificationMenuRef.current) notificationMenuRef.current.open = false;
    setNotificationsDrawerOpen(false);
    if (!notification.readAt && !locallyReadNotifications.has(notification.id)) {
      setLocallyReadNotifications((current) => new Set(current).add(notification.id));
      const readAt = new Date().toISOString();
      setAllNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, readAt } : item));
      try {
        await markVipNotificationRead(notification.id);
      } catch {
        setLocallyReadNotifications((current) => {
          const next = new Set(current);
          next.delete(notification.id);
          return next;
        });
        setAllNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, readAt: null } : item));
        return;
      }
      router.refresh();
    }
    if (notification.roomSlug) router.push(`/app/rooms/${notification.roomSlug}`);
  }

  useEffect(() => {
    const refreshNotifications = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const interval = window.setInterval(refreshNotifications, 30000);
    return () => window.clearInterval(interval);
  }, [router]);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    let storedPreference: string | null = null;
    try {
      storedPreference = window.localStorage.getItem(storageKey);
    } catch {
      // Continue with the system preference when storage is unavailable.
    }
    const preference: CustomerThemePreference = storedPreference === "light" || storedPreference === "dark" || storedPreference === "system" ? storedPreference : "system";
    const shell = shellRef.current;
    systemPrefersDark.current = mediaQuery.matches;
    themePreferenceRef.current = preference;
    setThemePreference(preference);
    setActiveTheme(preference === "system" ? (mediaQuery.matches ? "dark" : "light") : preference);
    if (shell) {
      shell.dataset.customerThemePreference = preference;
      shell.dataset.customerTheme = preference === "system" ? (mediaQuery.matches ? "dark" : "light") : preference;
    }

    const handleSystemChange = (event: MediaQueryListEvent) => {
      systemPrefersDark.current = event.matches;
      if (themePreferenceRef.current === "system" && shellRef.current) {
        const theme = event.matches ? "dark" : "light";
        shellRef.current.dataset.customerTheme = theme;
        setActiveTheme(theme);
      }
    };
    mediaQuery.addEventListener("change", handleSystemChange);
    return () => mediaQuery.removeEventListener("change", handleSystemChange);
  }, [storageKey]);

  const selectTheme = (preference: CustomerThemePreference) => {
    themePreferenceRef.current = preference;
    setThemePreference(preference);
    setActiveTheme(preference === "system" ? (systemPrefersDark.current ? "dark" : "light") : preference);
    try {
      window.localStorage.setItem(storageKey, preference);
    } catch {
      // The current selection still applies when storage is unavailable.
    }
    const shell = shellRef.current;
    if (shell) {
      shell.dataset.customerThemePreference = preference;
      shell.dataset.customerTheme = preference === "system" ? (systemPrefersDark.current ? "dark" : "light") : preference;
    }
  };

  const themeSelector = (location: "header" | "profile") => (
    <div className={`customer-theme-selector is-${location}`} role="group" aria-label={t("Customer appearance")}>
      {location === "profile" && <span>{t("Appearance")}</span>}
      {location === "header" ? (
        <button type="button" title={t(activeTheme === "dark" ? "Light mode" : "Dark mode")} aria-label={t(activeTheme === "dark" ? "Light mode" : "Dark mode")} aria-pressed={activeTheme === "dark"} onClick={() => selectTheme(activeTheme === "dark" ? "light" : "dark")}>
          {activeTheme === "dark" ? <Moon size={16} strokeWidth={2} /> : <Sun size={16} strokeWidth={2} />}
        </button>
      ) : (
        <div>
          {themeOptions.map(({ value, label, Icon }) => (
            <button key={value} type="button" title={t(label)} aria-label={t(label)} aria-pressed={themePreference === value} onClick={() => selectTheme(value)}>
              <Icon size={15} strokeWidth={2} />
            </button>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div ref={shellRef} className="customer-app-shell" data-customer-theme="light" data-customer-theme-preference="system" suppressHydrationWarning>
      <CustomerThemeBootstrap storageKey={storageKey} />
      <aside className="customer-sidebar">
        <Logo href="/app" compact className="customer-sidebar-logo" />
        <p className="customer-sidebar-label">{t("PRIVATE ACCOUNT")}</p>
        <nav className="customer-side-navigation" aria-label={t("Customer navigation")}>{navigation.map(({ href, label, Icon, exact }) => {
          const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
          return <Link key={href} href={href} aria-label={t(label)} aria-current={active ? "page" : undefined} className={`customer-side-link ${active ? "is-current" : ""}`}><Icon size={18} strokeWidth={active ? 2.3 : 1.8} /><span>{t(label)}</span></Link>;
        })}</nav>
        <div className="customer-sidebar-bottom">
          <section className="customer-membership-card" aria-label={t("Private membership")}>
            <span className="customer-membership-icon"><ChartNoAxesCombined size={19} /></span>
            <p>{t("PRIVATE MEMBERSHIP")}</p>
            <strong>{t("Trade smarter, grow stronger")}</strong>
            <small>{t("Private insights and member access.")}</small>
            <Link href="/app" className="customer-membership-link">{t("Membership details")}<ChevronRight size={14} /></Link>
          </section>
          {supportHref && <a className="customer-support-link" href={supportHref} aria-label={t("Support")}><Headset size={17} /><span>{t("Support")}</span><ChevronRight size={15} /></a>}
          <details ref={sidebarProfileMenuRef} className="customer-sidebar-profile">
            <summary aria-label={t("Open profile menu")}>
              <span className="customer-sidebar-avatar">{avatarInitials}</span>
              <span className="customer-sidebar-profile-copy"><strong>{client.name}</strong><small>{t("Private member")}</small></span>
              <ChevronDown size={15} />
            </summary>
            <div className="customer-sidebar-profile-menu"><Link href="/app/profile">{t("Account details")}<UserRound size={15} /></Link><form action={signOutCustomer}><button type="submit"><LogOut size={15} />{t("Log out")}</button></form></div>
          </details>
        </div>
      </aside>
      <div className="customer-workspace">
        <header className="customer-topbar">
          <Logo href="/app" compact className="customer-mobile-logo" />
          <div className="customer-topbar-spacer" />
          <div className="customer-language-switch" role="group" aria-label={t("Choose language")}>{(["en", "fr", "ar"] as const).map((option) => <button key={option} type="button" aria-pressed={locale === option} onClick={() => setLocale(option)}>{option === "ar" ? "ع" : option.toUpperCase()}</button>)}</div>
          {themeSelector("header")}
          <details ref={notificationMenuRef} className="customer-notification-menu">
            <summary aria-label={`${t("Notifications")}${unreadNotifications ? `, ${unreadNotifications} ${t("unread")}` : ""}`}><Bell size={18} />{unreadNotifications > 0 && <span>{unreadNotifications > 9 ? "9+" : unreadNotifications}</span>}</summary>
            <div className="customer-notification-popover">
              <div className="customer-notification-heading"><strong>{t("Notifications")}</strong><small>{unreadNotifications ? `${unreadNotifications} ${t("unread")}` : t("You're all caught up")}</small></div>
              {notifications.length ? notifications.map((notification) => {
                const isUnread = !notification.readAt && !locallyReadNotifications.has(notification.id);
                const copy = localizedNotification(notification, locale);
                return <button className={`customer-notification-item${isUnread ? " is-unread" : " is-read"}`} type="button" key={notification.id} onClick={() => void openNotification(notification)} aria-label={`${copy.title}. ${copy.message}`}>
                  <span className="customer-notification-icon">{notificationIcon(notification.kind)}</span>
                  <span className="customer-notification-copy"><strong>{copy.title}</strong><span>{copy.message}</span><time>{notificationDate(notification.createdAt, locale)}</time></span>
                  {isUnread && <span className="customer-notification-unread-dot" aria-label={t("Unread")} />}
                </button>;
              }) : <p className="customer-notification-empty">{t("No updates at the moment.")}</p>}
              <button className="customer-notification-see-all" type="button" onClick={() => {
                if (notificationMenuRef.current) notificationMenuRef.current.open = false;
                setNotificationSearch("");
                setAppliedNotificationSearch("");
                setNotificationsDrawerOpen(true);
              }}>
                <span>{t("See all notifications")}</span><ChevronRight size={15} aria-hidden="true" />
              </button>
            </div>
          </details>
          <Link className="customer-vip-link" href="/app" aria-label={t("Premium member")}><Crown size={18} /><span><strong>VIP</strong><small>{t("Premium member")}</small></span></Link>
          <div className="customer-identity"><strong>{client.name}</strong><small>{client.clientId}</small></div>
          <details ref={profileMenuRef} className="customer-profile-menu">
            <summary aria-label={t("Open profile menu")}><UserRound size={18} /><span className="customer-profile-dot" /></summary>
            <div className="customer-profile-popover"><div><strong>{client.name}</strong><small>{client.clientId}</small></div><div className="customer-profile-language"><span>{t("Choose language")}</span><div className="customer-language-switch" role="group" aria-label={t("Choose language")}>{(["en", "fr", "ar"] as const).map((option) => <button key={option} type="button" aria-pressed={locale === option} onClick={() => setLocale(option)}>{option === "ar" ? "ع" : option.toUpperCase()}</button>)}</div></div>{themeSelector("profile")}<Link href="/app/profile">{t("Account details")}<UserRound size={15} /></Link><form action={signOutCustomer}><button type="submit"><LogOut size={15} />{t("Log out")}</button></form></div>
          </details>
        </header>
        <main className="customer-main-content">{children}</main>
      </div>
      {notificationsDrawerOpen && <div className="customer-notifications-backdrop" onClick={() => setNotificationsDrawerOpen(false)}>
        <aside className="customer-notifications-drawer" role="dialog" aria-modal="true" aria-labelledby="customer-notifications-title" onClick={(event) => event.stopPropagation()}>
          <header className="customer-notifications-drawer-header">
            <div><p>{t("ACCOUNT UPDATES")}</p><h2 id="customer-notifications-title">{t("All notifications")}</h2><span>{unreadNotifications} {t("unread")}</span></div>
            <button type="button" aria-label={t("Close notifications")} onClick={() => setNotificationsDrawerOpen(false)}><X size={19} /></button>
          </header>
          <label className="customer-notifications-search"><Search size={17} aria-hidden="true" /><input type="search" value={notificationSearch} onChange={(event) => setNotificationSearch(event.target.value)} placeholder={t("Search notifications")} aria-label={t("Search notifications")} />{notificationSearch && <button type="button" onClick={() => setNotificationSearch("")} aria-label={t("Clear notification search")}><X size={15} /></button>}</label>
          <div className="customer-notifications-list" ref={notificationScrollRef} onScroll={(event) => {
            const element = event.currentTarget;
            if (element.scrollHeight - element.scrollTop - element.clientHeight < 140) void loadMoreNotifications();
          }}>
            {notificationsLoading ? <div className="customer-notifications-skeleton-list" aria-label={t("Loading notifications")}>{Array.from({ length: 6 }, (_, index) => <div className="customer-notification-skeleton" key={index}><i /><span><b /><b /><small /></span></div>)}</div> : allNotifications.length ? allNotifications.map((notification) => {
              const isUnread = !notification.readAt && !locallyReadNotifications.has(notification.id);
              const copy = localizedNotification(notification, locale);
              return <button className={`customer-notification-item customer-notification-drawer-item${isUnread ? " is-unread" : " is-read"}`} type="button" key={notification.id} onClick={() => void openNotification(notification)} aria-label={`${copy.title}. ${copy.message}`}>
                <span className="customer-notification-icon">{notificationIcon(notification.kind)}</span>
                <span className="customer-notification-copy"><strong>{copy.title}</strong><span>{copy.message}</span><time>{notificationDate(notification.createdAt, locale)}</time></span>
                {isUnread && <span className="customer-notification-unread-dot" aria-label={t("Unread")} />}
              </button>;
            }) : !notificationsLoadError && <p className="customer-notifications-empty">{appliedNotificationSearch ? t("No notifications match your search.") : t("You do not have any notifications yet.")}</p>}
            {notificationsLoadingMore && <div className="customer-notifications-skeleton-list" aria-label={t("Loading more notifications")}>{Array.from({ length: 3 }, (_, index) => <div className="customer-notification-skeleton" key={index}><i /><span><b /><b /><small /></span></div>)}</div>}
            {notificationsLoadError && <div className="customer-notifications-load-error"><span>{t("Could not load notifications.")}</span><button type="button" onClick={() => void loadMoreNotifications()}>{t("Try again")}</button></div>}
            {!notificationsHaveMore && !notificationsLoading && allNotifications.length > 0 && <p className="customer-notifications-end">{t("You’re all caught up.")}</p>}
          </div>
        </aside>
      </div>}
      <nav className="customer-bottom-navigation" aria-label={t("Customer navigation")}>
        <div>{navigation.map(({ href, label, Icon, exact }) => {
          const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
          return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`customer-bottom-navigation-link${active ? " is-current" : ""}${label === "Copy Trading" ? " is-copy-trading" : ""}`}><span className="customer-bottom-navigation-icon"><Icon size={20} strokeWidth={active ? 2.3 : 1.8} aria-hidden="true" /></span><span>{t(label)}</span></Link>;
        })}</div>
      </nav>
    </div>
  );
}
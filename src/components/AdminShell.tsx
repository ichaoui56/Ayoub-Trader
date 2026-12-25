"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChartNoAxesCombined,
  ChevronDown,
  ChevronRight,
  CalendarDays,
  CreditCard,
  Clock3,
  DoorOpen,
  Headphones,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Search,
  Sun,
  UserRound,
  Users,
  X,
} from "lucide-react";
import Logo from "./Logo";
import AdminNotificationBell from "./AdminNotificationBell";
import { signOutAdmin } from "../server/admin-actions";
import "../admin-sidebar.css";

const primaryNavigation = [
  { href: "/dashboard", label: "Dashboard", Icon: LayoutDashboard, exact: true },
  { href: "/dashboard/users", label: "Users", Icon: Users },
  { href: "/dashboard/analytics", label: "Analytics", Icon: ChartNoAxesCombined },
];

const AdminBreadcrumbContext = createContext<(label: string | null) => void>(() => {});

export function useAdminBreadcrumb(label: string) {
  const setBreadcrumbLabel = useContext(AdminBreadcrumbContext);
  useEffect(() => {
    setBreadcrumbLabel(label);
    return () => setBreadcrumbLabel(null);
  }, [label, setBreadcrumbLabel]);
}

export default function AdminShell({ children, username }: { children: React.ReactNode; username: string }) {
  const pathname = usePathname();
  const searchInput = useRef<HTMLInputElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [sidebarPreferenceReady, setSidebarPreferenceReady] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [breadcrumbLabel, setBreadcrumbLabel] = useState<string | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [coachingOpen, setCoachingOpen] = useState(() => pathname.startsWith("/dashboard/coaching"));
  const isCustomerDetailPath = /^\/dashboard\/users\/[^/]+$/.test(pathname);
  const currentBreadcrumb = pathname === "/dashboard"
    ? "Overview"
    : pathname === "/dashboard/coaching/sessions"
      ? "Coaching / Sessions"
      : isCustomerDetailPath
        ? breadcrumbLabel ?? "Customer"
        : pathname.split("/").at(-1)?.replaceAll("-", " ");
  const sidebarWidth = collapsed ? "md:pl-[88px]" : "md:pl-[268px]";

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const savedTheme = window.localStorage.getItem("ayoub-trader-admin-theme");
    const preference = savedTheme === "light" || savedTheme === "dark" ? savedTheme : "system";
    const resolvedTheme = preference === "system" ? (media.matches ? "dark" : "light") : preference;
    document.documentElement.dataset.adminTheme = resolvedTheme;
    setTheme(resolvedTheme);
    const syncSystemTheme = () => {
      if (window.localStorage.getItem("ayoub-trader-admin-theme") === "system") {
        const resolved = media.matches ? "dark" : "light";
        document.documentElement.dataset.adminTheme = resolved;
        setTheme(resolved);
      }
    };
    media.addEventListener("change", syncSystemTheme);
    return () => media.removeEventListener("change", syncSystemTheme);
  }, []);

  useEffect(() => {
    const syncSidebar = () => {
      const savedPreference = window.localStorage.getItem("ayoub-trader-admin-sidebar");
      setCollapsed(savedPreference === "collapsed");
    };
    syncSidebar();
    window.addEventListener("ayoub-trader-sidebar-preference", syncSidebar);
    return () => window.removeEventListener("ayoub-trader-sidebar-preference", syncSidebar);
  }, []);

  useEffect(() => {
    const savedPreference = window.localStorage.getItem("ayoub-trader-admin-sidebar");
    if (savedPreference === "collapsed" || savedPreference === "expanded") {
      setCollapsed(savedPreference === "collapsed");
    }
    setSidebarPreferenceReady(true);
  }, []);

  useEffect(() => {
    if (!sidebarPreferenceReady) return;
    window.localStorage.setItem("ayoub-trader-admin-sidebar", collapsed ? "collapsed" : "expanded");
  }, [collapsed, sidebarPreferenceReady]);

  useEffect(() => {
    if (pathname.startsWith("/dashboard/coaching")) setCoachingOpen(true);
  }, [pathname]);

  useEffect(() => {
    function handleSearchShortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInput.current?.focus();
      }
    }
    window.addEventListener("keydown", handleSearchShortcut);
    return () => window.removeEventListener("keydown", handleSearchShortcut);
  }, []);

  function isActive(href: string, exact = false) {
    return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  }

  function toggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    document.documentElement.dataset.adminTheme = nextTheme;
    try {
      window.localStorage.setItem("ayoub-trader-admin-theme", nextTheme);
    } catch {
      // The active theme still applies for this session when storage is unavailable.
    }
  }

  return (
    <AdminBreadcrumbContext.Provider value={setBreadcrumbLabel}>
    <div className="admin-shell min-h-screen bg-[#050d0c] text-[#f3f8f5]">
      {mobileOpen && <button className="fixed inset-0 z-40 bg-black/70 md:hidden" onClick={() => setMobileOpen(false)} aria-label="Close navigation" />}
      <aside className={`admin-sidebar fixed inset-y-0 left-0 z-50 flex w-64 flex-col transition-[width,transform] duration-220 ease-out ${collapsed ? "is-collapsed md:w-[76px]" : "is-expanded md:w-64"} ${mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}`}>
        <div className={`admin-sidebar-header flex h-[92px] items-center px-4 ${collapsed ? "md:justify-center md:px-2" : "justify-between"}`}>
          <Logo href="/dashboard" compact className={collapsed ? "md:hidden" : ""} />
          <span className={`hidden text-xs font-extrabold tracking-[.14em] text-[#00d68f] ${collapsed ? "md:block" : ""}`}>AT</span>
          <button className="grid size-9 place-items-center rounded-md text-[#91a59a] hover:bg-white/5 hover:text-white md:hidden" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X size={18} /></button>
          <button className="admin-sidebar-collapse hidden size-9 place-items-center md:grid" onClick={() => setCollapsed((value) => !value)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"}>{collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}</button>
        </div>
        <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-5" aria-label="Admin navigation">
          <p className={`mb-2 px-3 text-[9px] font-extrabold tracking-[.16em] text-[#53695d] ${collapsed ? "md:hidden" : ""}`}>MAIN</p>
          {primaryNavigation.slice(0, 1).map(({ href, label, Icon, exact }) => <Link key={href} href={href} onClick={() => setMobileOpen(false)} title={collapsed ? label : undefined} aria-current={isActive(href, exact) ? "page" : undefined} className={`admin-nav-link mb-1 flex min-h-10 items-center gap-3 rounded-md px-3 text-xs font-semibold transition ${isActive(href, exact) ? "is-active" : "text-[#91a69b] hover:bg-white/[.04] hover:text-white"}`}><Icon size={17} /><span className={collapsed ? "md:hidden" : ""}>{label}</span></Link>)}
          <p className={`mb-2 mt-6 px-3 text-[9px] font-extrabold tracking-[.16em] text-[#53695d] ${collapsed ? "md:hidden" : ""}`}>TRADING MANAGEMENT</p>
          <Link href="/dashboard/rooms" onClick={() => setMobileOpen(false)} title={collapsed ? "Private Rooms" : undefined} aria-current={isActive("/dashboard/rooms") ? "page" : undefined} className={`admin-nav-link mb-1 flex min-h-10 items-center gap-3 rounded-md px-3 text-xs font-semibold transition ${isActive("/dashboard/rooms") ? "is-active" : "text-[#91a69b] hover:bg-white/[.04] hover:text-white"}`}><DoorOpen size={17} /><span className={collapsed ? "md:hidden" : ""}>Private Rooms</span></Link>
          <Link href="/dashboard/copy-trading" onClick={() => setMobileOpen(false)} title={collapsed ? "Copy Trading" : undefined} aria-current={isActive("/dashboard/copy-trading") ? "page" : undefined} className={`admin-nav-link mb-1 flex min-h-10 items-center gap-3 rounded-md px-3 text-xs font-semibold transition ${isActive("/dashboard/copy-trading") ? "is-active" : "text-[#91a69b] hover:bg-white/[.04] hover:text-white"}`}><ChartNoAxesCombined size={17} /><span className={collapsed ? "md:hidden" : ""}>Copy Trading</span></Link>
          <div className="admin-coaching-menu">
            <div className={`admin-coaching-parent ${isActive("/dashboard/coaching") ? "is-active" : ""}`}>
              <Link href="/dashboard/coaching" onClick={() => setMobileOpen(false)} title={collapsed ? "Coaching" : undefined} aria-current={pathname === "/dashboard/coaching" ? "page" : undefined} className="admin-coaching-link"><Headphones size={17} /><span className={collapsed ? "md:hidden" : ""}>Coaching</span></Link>
              {!collapsed && <button type="button" className="admin-coaching-toggle" onClick={() => setCoachingOpen((value) => !value)} aria-expanded={coachingOpen} aria-controls="coaching-submenu" aria-label={coachingOpen ? "Collapse Coaching submenu" : "Expand Coaching submenu"}><ChevronRight size={15} /></button>}
            </div>
            <div id="coaching-submenu" className={`admin-coaching-submenu ${coachingOpen && !collapsed ? "is-open" : ""}`}>
              <Link href="/dashboard/coaching/plans" onClick={() => setMobileOpen(false)} aria-current={pathname === "/dashboard/coaching/plans" ? "page" : undefined} className={pathname === "/dashboard/coaching/plans" ? "is-active" : ""}><CalendarDays size={14} /><span>Plans</span></Link>
              <Link href="/dashboard/coaching/subscriptions" onClick={() => setMobileOpen(false)} aria-current={pathname === "/dashboard/coaching/subscriptions" ? "page" : undefined} className={pathname === "/dashboard/coaching/subscriptions" ? "is-active" : ""}><CreditCard size={14} /><span>Subscriptions</span></Link>
              <Link href="/dashboard/coaching/sessions" onClick={() => setMobileOpen(false)} aria-current={pathname === "/dashboard/coaching/sessions" ? "page" : undefined} className={pathname === "/dashboard/coaching/sessions" ? "is-active" : ""}><Clock3 size={14} /><span>Sessions</span></Link>
            </div>
          </div>
          {primaryNavigation.slice(1).map(({ href, label, Icon }) => <Link key={href} href={href} onClick={() => setMobileOpen(false)} title={collapsed ? label : undefined} aria-current={isActive(href) ? "page" : undefined} className={`admin-nav-link mb-1 flex min-h-10 items-center gap-3 rounded-md px-3 text-xs font-semibold transition ${isActive(href) ? "is-active" : "text-[#91a69b] hover:bg-white/[.04] hover:text-white"}`}><Icon size={17} /><span className={collapsed ? "md:hidden" : ""}>{label}</span></Link>)}
        </nav>
        <div className="admin-sidebar-bottom">
          <Link href="/dashboard/settings" className={`admin-sidebar-bottom-link ${isActive("/dashboard/settings") ? "is-active" : ""}`} title={collapsed ? "Settings" : undefined} aria-current={isActive("/dashboard/settings") ? "page" : undefined}><Settings size={17} /><span className={collapsed ? "md:hidden" : ""}>Settings</span></Link>
          <Link href="/dashboard/profile" className={`admin-sidebar-bottom-link ${isActive("/dashboard/profile") ? "is-active" : ""}`} title={collapsed ? "Admin profile" : undefined} aria-current={isActive("/dashboard/profile") ? "page" : undefined}><UserRound size={17} /><span className={collapsed ? "md:hidden" : ""}>Admin profile</span></Link>
          <form action={signOutAdmin}><button className="admin-sidebar-logout" title={collapsed ? "Log out" : undefined}><LogOut size={17} /><span className={collapsed ? "md:hidden" : ""}>Log out</span></button></form>
          <div className={`admin-sidebar-profile ${collapsed ? "md:justify-center" : ""}`}><span className="admin-sidebar-avatar">{username.slice(0, 1).toUpperCase()}<i/></span><div className={collapsed ? "md:hidden" : ""}><strong>{username}</strong><small>Online</small></div></div>
        </div>
      </aside>
      <div className={`min-h-screen transition-[padding] duration-200 ${sidebarWidth}`}>
        <header className="admin-topbar sticky top-0 z-30 flex h-[68px] items-center justify-between gap-4 border-b border-emerald-400/10 bg-[#07110f]/95 px-4 backdrop-blur-md sm:px-7">
          <div className="flex min-w-0 items-center gap-3"><button className="grid size-9 place-items-center rounded-md border border-white/10 text-[#91a69b] md:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={18} /></button><div className="hidden text-[11px] text-[#71877b] sm:block">Workspace <span className="mx-2 text-[#33463a]">/</span><span className={`font-semibold ${isCustomerDetailPath && breadcrumbLabel ? "" : "capitalize"} text-[#dce9e1]`}>{currentBreadcrumb}</span></div></div>
          <form action="/dashboard/users" className="admin-global-search"><Search size={16} /><input ref={searchInput} type="search" name="q" placeholder="Search clients..." aria-label="Search users" /><kbd>⌘ K</kbd></form>
          <div className="flex shrink-0 items-center gap-2">
            <AdminNotificationBell />
            <button type="button" className="admin-theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}>{theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}</button>
            <details className="relative"><summary className="flex cursor-pointer list-none items-center gap-2 rounded-md px-2 py-1.5 hover:bg-white/[.04]"><span className="admin-user-avatar">{username.slice(0, 1).toUpperCase()}</span><span className="hidden text-xs font-semibold sm:block">{username}</span><ChevronDown size={14} className="text-[#71877b]" /></summary><div className="absolute right-0 top-12 z-50 w-48 rounded-md border border-white/10 bg-[#10251d] p-1 shadow-xl"><Link className="flex min-h-9 items-center gap-2 rounded px-2 text-xs text-[#b8c8be] hover:bg-white/[.05]" href="/dashboard/profile"><UserRound size={14} />Admin profile</Link><Link className="flex min-h-9 items-center gap-2 rounded px-2 text-xs text-[#b8c8be] hover:bg-white/[.05]" href="/dashboard/settings"><Settings size={14} />Settings</Link></div></details>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-7 sm:py-8">{children}</main>
      </div>
    </div>
    </AdminBreadcrumbContext.Provider>
  );
}
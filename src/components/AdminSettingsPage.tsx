"use client";

import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { Bell, Check, ChevronRight, Globe2, LayoutDashboard, LockKeyhole, Mail, MonitorCog, Palette, RotateCcw, Save, ShieldCheck, SlidersHorizontal, Table2, Eye, EyeOff, X } from "lucide-react";
import { updateAdminAccount } from "../server/admin-actions";
import "../admin-settings.css";

const THEME_KEY = "ayoub-trader-admin-theme";
const SIDEBAR_KEY = "ayoub-trader-admin-sidebar";
const DENSITY_KEY = "ayoub-trader-admin-density";
const LANGUAGE_KEY = "ayoub-trader-admin-language";
const NOTIFICATION_KEY = "ayoub-trader-admin-notifications";
const DASHBOARD_KEY = "ayoub-trader-admin-dashboard-preferences";

type Category = "security" | "notifications" | "appearance" | "language" | "email" | "dashboard";
type Notice = { type: "success" | "error"; text: string } | null;

const defaultNotifications = {
  email: true,
  platform: true,
  marketing: false,
  system: true,
  security: true,
  coaching: true,
  copyTrading: true,
  privateRooms: true,
};

const defaultDashboard = {
  landing: "/dashboard",
  sidebar: "expanded",
  layout: "comfortable",
  dataDisplay: "updated",
  tableDensity: "comfortable",
  pageSize: "12",
};

export default function AdminSettingsPage({ username, email }: { username: string; email: string | null }) {
  const [category, setCategory] = useState<Category>("security");
  const [notifications, setNotifications] = useState(defaultNotifications);
  const [theme, setTheme] = useState<"light" | "dark" | "system">("system");
  const [accent, setAccent] = useState("emerald");
  const [density, setDensity] = useState("comfortable");
  const [sidebar, setSidebar] = useState("expanded");
  const [language, setLanguage] = useState("en");
  const [dashboard, setDashboard] = useState(defaultDashboard);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const savedDensity = window.localStorage.getItem(DENSITY_KEY);
    if (savedDensity) document.documentElement.dataset.adminDensity = savedDensity;
    const savedAccent = window.localStorage.getItem("ayoub-trader-admin-accent");
    if (savedAccent) document.documentElement.dataset.adminAccent = savedAccent;

    const hash = window.location.hash.replace("#", "") as Category;
    if (["security", "notifications", "appearance", "language", "email", "dashboard"].includes(hash)) setCategory(hash);

    try {
      const savedTheme = window.localStorage.getItem(THEME_KEY);
      setTheme(savedTheme === "light" || savedTheme === "dark" ? savedTheme : "system");
      setSidebar(window.localStorage.getItem(SIDEBAR_KEY) === "collapsed" ? "collapsed" : "expanded");
      setDensity(window.localStorage.getItem(DENSITY_KEY) || "comfortable");
      setLanguage(window.localStorage.getItem(LANGUAGE_KEY) || "en");
      setAccent(window.localStorage.getItem("ayoub-trader-admin-accent") || "emerald");
      const savedNotifications = window.localStorage.getItem(NOTIFICATION_KEY);
      if (savedNotifications) setNotifications({ ...defaultNotifications, ...JSON.parse(savedNotifications) });
      const savedDashboard = window.localStorage.getItem(DASHBOARD_KEY);
      if (savedDashboard) setDashboard({ ...defaultDashboard, ...JSON.parse(savedDashboard) });
    } catch {
      setNotice({ type: "error", text: "Some saved preferences could not be loaded." });
    }
  }, []);

  function selectCategory(next: Category) {
    setCategory(next);
    setNotice(null);
    window.history.replaceState(null, "", `/dashboard/settings#${next}`);
  }

  function applyTheme(next: "light" | "dark" | "system") {
    setTheme(next);
    const resolved = next === "system" ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : next;
    document.documentElement.dataset.adminTheme = resolved;
    window.localStorage.setItem(THEME_KEY, next);
  }

  function applyAccent(next: string) {
    setAccent(next);
    document.documentElement.dataset.adminAccent = next;
    window.localStorage.setItem("ayoub-trader-admin-accent", next);
  }

  function applyDensity(next: string) {
    setDensity(next);
    document.documentElement.dataset.adminDensity = next;
  }

  function savePreferences(message = "Preferences saved.") {
    setPending(true);
    setNotice(null);
    window.setTimeout(() => {
      try {
        window.localStorage.setItem(NOTIFICATION_KEY, JSON.stringify(notifications));
        window.localStorage.setItem(DENSITY_KEY, density);
        window.localStorage.setItem(LANGUAGE_KEY, language);
        window.localStorage.setItem(DASHBOARD_KEY, JSON.stringify(dashboard));
        window.localStorage.setItem(SIDEBAR_KEY, sidebar);
        window.dispatchEvent(new Event("ayoub-trader-sidebar-preference"));
        document.documentElement.dataset.adminDensity = density;
        setNotice({ type: "success", text: message });
      } catch {
        setNotice({ type: "error", text: "The preferences could not be saved." });
      } finally {
        setPending(false);
      }
    }, 280);
  }

  function resetDefaults() {
    setNotifications(defaultNotifications);
    setTheme("system");
    setAccent("emerald");
    setDensity("comfortable");
    setSidebar("expanded");
    setLanguage("en");
    setDashboard(defaultDashboard);
    try {
      window.localStorage.removeItem(NOTIFICATION_KEY);
      window.localStorage.removeItem(DENSITY_KEY);
      window.localStorage.removeItem(LANGUAGE_KEY);
      window.localStorage.removeItem("ayoub-trader-admin-accent");
      window.localStorage.removeItem(DASHBOARD_KEY);
      window.localStorage.setItem(SIDEBAR_KEY, "expanded");
      window.localStorage.setItem(THEME_KEY, "system");
      const resolved = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
      document.documentElement.dataset.adminTheme = resolved;
      setTheme("system");
    } catch {
      setNotice({ type: "error", text: "The defaults could not be applied." });
      return;
    }
    (document.getElementById("admin-settings-reset-dialog") as HTMLDialogElement | null)?.close();
    setNotice({ type: "success", text: "Settings reset to defaults." });
  }

  function openPassword() {
    setCurrentPassword(""); setNewPassword(""); setConfirmation(""); setVisible(false); setNotice(null);
    (document.getElementById("admin-settings-password-dialog") as HTMLDialogElement | null)?.showModal();
  }

  async function changePassword() {
    if (newPassword.length < 12) { setNotice({ type: "error", text: "Use at least 12 characters for the new password." }); return; }
    if (newPassword !== confirmation) { setNotice({ type: "error", text: "New passwords do not match." }); return; }
    setPending(true); setNotice(null);
    try {
      await updateAdminAccount({ username, email: email ?? "", currentPassword, newPassword, confirmation });
      setPending(false);
      setCurrentPassword(""); setNewPassword(""); setConfirmation("");
      (document.getElementById("admin-settings-password-dialog") as HTMLDialogElement | null)?.close();
      setNotice({ type: "success", text: "Password changed successfully." });
    } catch (error) {
      setNotice({ type: "error", text: error instanceof Error ? error.message : "The password could not be changed." });
      setPending(false);
    }
  }

  const categories: Array<{ id: Category; label: string; Icon: typeof ShieldCheck }> = [
    { id: "security", label: "Security", Icon: ShieldCheck },
    { id: "notifications", label: "Notifications", Icon: Bell },
    { id: "appearance", label: "Appearance", Icon: Palette },
    { id: "language", label: "Language", Icon: Globe2 },
    { id: "email", label: "Email Preferences", Icon: Mail },
    { id: "dashboard", label: "Dashboard Preferences", Icon: Table2 },
  ];

  const notificationItems = [
    ["email", "Email Notifications", "Receive important updates by email."],
    ["platform", "Platform Notifications", "Get notified about activity on your dashboard."],
    ["marketing", "Marketing Emails", "Receive news and updates about AYOUB TRADES."],
    ["system", "System Alerts", "Receive critical account and platform alerts."],
    ["security", "Security Notifications", "Get notified about security-related account activity."],
    ["coaching", "Coaching Notifications", "Updates about coaching plans and sessions."],
    ["copyTrading", "Copy Trading Notifications", "Application and copy trading workflow updates."],
    ["privateRooms", "Private Room Notifications", "Updates from rooms you administer."],
  ] as const;

  function Toggle({ field, title, description, icon: Icon, locked = false }: { field: keyof typeof notifications; title: string; description: string; icon: typeof Bell; locked?: boolean }) {
    return <div className="admin-settings-toggle-row"><span className="admin-settings-toggle-icon"><Icon size={18}/></span><div><strong>{title}</strong><p>{description}</p></div><button type="button" role="switch" aria-checked={notifications[field]} aria-label={title} disabled={locked} className={`admin-settings-switch ${notifications[field] ? "is-on" : ""}`} onClick={() => setNotifications((value) => ({ ...value, [field]: !value[field] }))}><span/></button></div>;
  }

  return <main className="admin-settings-page">
    <header className="admin-settings-hero"><div><p><SlidersHorizontal size={14}/>SETTINGS</p><h1>Settings</h1><span>Customize your dashboard and manage your preferences.</span></div><div className="admin-settings-hero-art" aria-hidden="true"><span/><span/><span/><span/><i/><i/><i/></div></header>

    <div className="admin-settings-layout">
      <aside className="admin-settings-nav"><nav aria-label="Settings categories">{categories.map(({ id, label, Icon }) => <button type="button" key={id} className={category === id ? "is-active" : ""} onClick={() => selectCategory(id)}><Icon size={17}/><span>{label}</span><ChevronRight size={15}/></button>)}</nav></aside>

      <section className="admin-settings-content">
        {category === "security" && <>
          <header className="admin-settings-section-heading"><span className="admin-settings-section-icon"><ShieldCheck size={20}/></span><div><h2>Security Settings</h2><p>Protect your administrator account.</p></div></header>
          <div className="admin-settings-security-grid"><article className="admin-settings-password-card"><div className="admin-settings-lock-art"><LockKeyhole size={42}/><span><Check size={13}/></span></div><button type="button" onClick={openPassword}><LockKeyhole size={15}/>Change Password</button></article><div className="admin-settings-security-options"><div className="admin-settings-security-row"><span><LockKeyhole size={18}/></span><div><strong>Two-Factor Authentication</strong><p>Setup is not available because 2FA is not enabled by the backend.</p></div><b className="admin-settings-disabled-badge">Unavailable</b></div><Toggle field="security" title="Login Notifications" description="Get notified about new login attempts." icon={Bell}/><div className="admin-settings-security-row"><span><MonitorCog size={18}/></span><div><strong>Active Sessions</strong><p>Session review and termination are not exposed by the backend.</p></div><b className="admin-settings-disabled-badge">Unavailable</b></div></div></div>
        </>}

        {category === "notifications" && <><header className="admin-settings-section-heading"><span className="admin-settings-section-icon"><Bell size={20}/></span><div><h2>Notification Preferences</h2><p>Choose how you want to be notified.</p></div></header><div className="admin-settings-toggle-grid">{notificationItems.map(([field, title, description]) => <Toggle key={field} field={field as keyof typeof notifications} title={title} description={description} icon={field === "email" || field === "security" ? Mail : Bell}/>)}</div></>}

        {category === "appearance" && <><header className="admin-settings-section-heading"><span className="admin-settings-section-icon"><Palette size={20}/></span><div><h2>Appearance</h2><p>Personalize the dashboard experience.</p></div></header><div className="admin-settings-group"><h3>Theme</h3><div className="admin-settings-theme-grid">{(["light", "dark", "system"] as const).map((option) => <button type="button" key={option} className={`admin-settings-theme-card is-${option} ${theme === option ? "is-selected" : ""}`} onClick={() => applyTheme(option)}><span className="admin-settings-theme-preview"><i/><i/><i/></span><strong>{option === "system" ? "System Default" : `${option[0].toUpperCase()}${option.slice(1)} Mode`}</strong>{theme === option && <Check size={15}/>}</button>)}</div></div><div className="admin-settings-group"><h3>Accent Color</h3><div className="admin-settings-accent-grid">{[["emerald","#10B981"],["teal","#14B8A6"],["blue","#3B82F6"],["amber","#F59E0B"]].map(([name,color]) => <button type="button" aria-label={`${name} accent`} key={name} className={accent === name ? "is-selected" : ""} style={{ "--accent-choice": color } as CSSProperties} onClick={() => applyAccent(name)}><span/><strong>{name}</strong>{accent === name && <Check size={14}/>}</button>)}</div></div><div className="admin-settings-group"><h3>Interface Density</h3><div className="admin-settings-choice-grid"><button type="button" className={density === "comfortable" ? "is-selected" : ""} onClick={() => applyDensity("comfortable")}>Comfortable</button><button type="button" className={density === "compact" ? "is-selected" : ""} onClick={() => applyDensity("compact")}>Compact</button></div></div><div className="admin-settings-group"><h3>Sidebar Preference</h3><div className="admin-settings-choice-grid"><button type="button" className={sidebar === "expanded" ? "is-selected" : ""} onClick={() => setSidebar("expanded")}>Expanded by default</button><button type="button" className={sidebar === "collapsed" ? "is-selected" : ""} onClick={() => setSidebar("collapsed")}>Collapsed by default</button></div></div></>}

        {category === "language" && <><header className="admin-settings-section-heading"><span className="admin-settings-section-icon"><Globe2 size={20}/></span><div><h2>Language Settings</h2><p>Choose the dashboard language preference.</p></div></header><div className="admin-settings-language-card"><label>Current language<select value={language} onChange={(event) => setLanguage(event.target.value)}><option value="en">English</option><option value="fr">French - interface support varies</option><option value="ar">Arabic - interface support varies</option></select></label><p>Saved preferences are applied where the dashboard has matching translations. English is the confirmed interface default.</p></div></>}

        {category === "email" && <><header className="admin-settings-section-heading"><span className="admin-settings-section-icon"><Mail size={20}/></span><div><h2>Email Preferences</h2><p>Control optional account and platform emails.</p></div></header><div className="admin-settings-toggle-grid"><Toggle field="security" title="Account Security Emails" description="Required security messages remain enabled." icon={ShieldCheck} locked/><Toggle field="platform" title="Platform Announcements" description="News and important platform updates." icon={Bell}/><Toggle field="coaching" title="Coaching Updates" description="Coaching subscriptions and session activity." icon={Bell}/><Toggle field="copyTrading" title="Copy Trading Updates" description="Application and workflow updates." icon={Bell}/><Toggle field="privateRooms" title="Private Room Updates" description="Announcements and room administration updates." icon={Bell}/><Toggle field="marketing" title="Marketing Communications" description="Promotional updates and campaigns." icon={Mail}/></div></>}

        {category === "dashboard" && <><header className="admin-settings-section-heading"><span className="admin-settings-section-icon"><LayoutDashboard size={20}/></span><div><h2>Dashboard Preferences</h2><p>Set your preferred workspace behavior.</p></div></header><div className="admin-settings-dashboard-grid"><label>Default landing page<select value={dashboard.landing} onChange={(event) => setDashboard((value) => ({ ...value, landing: event.target.value }))}><option value="/dashboard">Dashboard overview</option><option value="/dashboard/users">Users</option><option value="/dashboard/coaching">Coaching</option><option value="/dashboard/analytics">Analytics</option></select></label><label>Sidebar behavior<select value={dashboard.sidebar} onChange={(event) => setDashboard((value) => ({ ...value, sidebar: event.target.value }))}><option value="expanded">Expanded</option><option value="collapsed">Collapsed</option></select></label><label>Preferred layout<select value={dashboard.layout} onChange={(event) => setDashboard((value) => ({ ...value, layout: event.target.value }))}><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select></label><label>Data display<select value={dashboard.dataDisplay} onChange={(event) => setDashboard((value) => ({ ...value, dataDisplay: event.target.value }))}><option value="updated">Newest updates first</option><option value="name">Name or title</option></select></label><label>Table density<select value={dashboard.tableDensity} onChange={(event) => setDashboard((value) => ({ ...value, tableDensity: event.target.value }))}><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select></label><label>Items per page<select value={dashboard.pageSize} onChange={(event) => setDashboard((value) => ({ ...value, pageSize: event.target.value }))}><option value="12">12 items</option><option value="24">24 items</option><option value="48">48 items</option></select></label></div></>}

        {notice && <p className={`admin-settings-notice is-${notice.type}`} role="status">{notice.text}</p>}
        <footer className="admin-settings-actions"><button type="button" className="admin-settings-reset" onClick={() => (document.getElementById("admin-settings-reset-dialog") as HTMLDialogElement | null)?.showModal()}><RotateCcw size={14}/>Reset to Defaults</button><button type="button" className="admin-settings-save" disabled={pending} onClick={() => savePreferences()}><Save size={15}/>{pending ? "Saving..." : "Save Changes"}</button></footer>
      </section>
    </div>

    {notice && <div className={`admin-settings-toast is-${notice.type}`} role="status"><Check size={16}/><span>{notice.text}</span><button type="button" aria-label="Dismiss" onClick={() => setNotice(null)}><X size={14}/></button></div>}

    <dialog id="admin-settings-password-dialog" className="admin-settings-dialog" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}><section><header><div><p>ACCOUNT SECURITY</p><h2>Change Password</h2></div><button type="button" aria-label="Close" onClick={() => (document.getElementById("admin-settings-password-dialog") as HTMLDialogElement | null)?.close()}><X size={18}/></button></header><div className="admin-settings-password-form"><label>Current password<span><input type={visible ? "text" : "password"} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" maxLength={512}/><button type="button" aria-label={visible ? "Hide passwords" : "Show passwords"} onClick={() => setVisible((value) => !value)}>{visible ? <EyeOff size={16}/> : <Eye size={16}/>}</button></span></label><label>New password<input type={visible ? "text" : "password"} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" minLength={12} maxLength={128}/></label><label>Confirm new password<input type={visible ? "text" : "password"} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="new-password" minLength={12} maxLength={128}/></label></div><footer><button type="button" onClick={() => (document.getElementById("admin-settings-password-dialog") as HTMLDialogElement | null)?.close()}>Cancel</button><button type="button" className="is-primary" disabled={pending || !currentPassword || newPassword.length < 12 || newPassword !== confirmation} onClick={() => void changePassword()}>{pending ? "Saving..." : "Change Password"}</button></footer></section></dialog>

    <dialog id="admin-settings-reset-dialog" className="admin-settings-dialog admin-settings-confirm" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}><section><div className="admin-settings-confirm-icon"><RotateCcw size={22}/></div><h2>Reset settings to defaults?</h2><p>This restores appearance, notification, language, and dashboard preference defaults.</p><footer><button type="button" onClick={() => (document.getElementById("admin-settings-reset-dialog") as HTMLDialogElement | null)?.close()}>Cancel</button><button type="button" className="is-primary" onClick={resetDefaults}>Reset Settings</button></footer></section></dialog>
  </main>;
}

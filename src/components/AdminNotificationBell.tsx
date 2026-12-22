"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { getAdminNotificationFeed, markAdminNotificationRead, markAllAdminNotificationsRead } from "../server/admin-notification-actions";

type AdminNotificationItem = {
  id: string;
  type: string;
  title: string;
  message: string;
  href: string;
  customerName: string | null;
  username: string | null;
  createdAt: string;
  readAt: string | null;
};

type AdminNotificationFeed = { unreadCount: number; notifications: AdminNotificationItem[] };

export default function AdminNotificationBell() {
  const [feed, setFeed] = useState<AdminNotificationFeed>({ unreadCount: 0, notifications: [] });
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let mounted = true;
    const refresh = async () => {
      const nextFeed = await getAdminNotificationFeed();
      if (mounted && nextFeed) setFeed(nextFeed);
    };
    void refresh();
    const interval = window.setInterval(() => void refresh(), 30_000);
    return () => {
      mounted = false;
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  async function markRead(id: string) {
    const succeeded = await markAdminNotificationRead(id);
    if (succeeded) {
      setFeed((current) => ({
        unreadCount: Math.max(0, current.unreadCount - 1),
        notifications: current.notifications.map((item) => item.id === id ? { ...item, readAt: new Date().toISOString() } : item),
      }));
    }
  }

  async function markAllRead() {
    const succeeded = await markAllAdminNotificationsRead();
    if (succeeded) {
      const readAt = new Date().toISOString();
      setFeed((current) => ({ unreadCount: 0, notifications: current.notifications.map((item) => ({ ...item, readAt })) }));
    }
  }

  return (
    <div className="admin-notification-menu" ref={rootRef}>
      <button type="button" className="admin-notification-button" aria-label={`Notifications${feed.unreadCount ? `, ${feed.unreadCount} unread` : ""}`} title="Notifications" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <Bell size={17} />
        {feed.unreadCount > 0 && <span className="admin-notification-count">{feed.unreadCount > 99 ? "99+" : feed.unreadCount}</span>}
      </button>
      {open && <div className="admin-notification-popover" role="dialog" aria-label="Notifications">
        <div className="admin-notification-popover-header"><strong>Notifications</strong><Link href="/dashboard/notifications" onClick={() => setOpen(false)}>View all</Link></div>
        {feed.notifications.length ? <ul>
          {feed.notifications.map((item) => <li key={item.id} className={item.readAt ? "" : "is-unread"}>
            <Link href={item.href} onClick={() => { if (!item.readAt) void markRead(item.id); setOpen(false); }}>
              <strong>{item.title}</strong>
              <span>{item.message}</span>
              <small>{item.customerName || item.username || "Customer"} · {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.createdAt))}</small>
            </Link>
          </li>)}
        </ul> : <p className="admin-notification-empty">No notifications yet.</p>}
        <div className="admin-notification-popover-footer">
          <Link href="/dashboard/notifications" onClick={() => setOpen(false)}>Open notification history</Link>
          {feed.unreadCount > 0 && <button type="button" onClick={() => void markAllRead()}><CheckCheck size={14} />Mark all read</button>}
        </div>
      </div>}
    </div>
  );
}

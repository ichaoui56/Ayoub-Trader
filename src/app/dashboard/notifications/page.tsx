import Link from "next/link";
import { Check, ExternalLink } from "lucide-react";
import { markAdminNotificationReadFromForm, markAllAdminNotificationsReadFromForm } from "../../../server/admin-notification-actions";
import { prisma } from "../../../server/prisma";

export default async function AdminNotificationsPage() {
  const [notifications, unreadCount] = await Promise.all([
    prisma.adminNotification.findMany({
      take: 100,
      orderBy: { createdAt: "desc" },
      include: { customer: { select: { firstName: true, lastName: true, username: true } } },
    }),
    prisma.adminNotification.count({ where: { readAt: null } }),
  ]);

  return <section className="admin-notifications-page">
    <header className="admin-notifications-heading">
      <div><p className="dash-eyebrow">CUSTOMER ACTIVITY</p><h1>Notifications</h1><p>Customer actions and account updates.</p></div>
      {unreadCount > 0 && <form action={markAllAdminNotificationsReadFromForm}><button type="submit"><Check size={15} />Mark all read</button></form>}
    </header>
    {notifications.length ? <div className="admin-notifications-list">
      {notifications.map((notification) => {
        const customerName = notification.customer
          ? `${notification.customer.firstName} ${notification.customer.lastName}`.trim()
          : "Deleted customer";
        return <article className={`admin-notification-row${notification.readAt ? " is-read" : " is-unread"}`} key={notification.id}>
          <div className="admin-notification-row-indicator" aria-hidden="true" />
          <div className="admin-notification-row-content">
            <div className="admin-notification-row-title"><h2>{notification.title}</h2><span>{notification.readAt ? "Read" : "Unread"}</span></div>
            <p>{notification.message}</p>
            <small>{customerName}{notification.customer?.username ? ` · @${notification.customer.username}` : ""} · {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(notification.createdAt)}</small>
          </div>
          <div className="admin-notification-row-actions">
            <Link href={notification.href ?? "/dashboard/users"}>View <ExternalLink size={14} /></Link>
            {!notification.readAt && <form action={markAdminNotificationReadFromForm}><input type="hidden" name="id" value={notification.id} /><button type="submit" aria-label={`Mark ${notification.title} as read`}><Check size={16} />Mark read</button></form>}
          </div>
        </article>;
      })}
    </div> : <div className="admin-notifications-empty"><p>No customer activity yet.</p><span>New profile updates and copy-trading submissions will appear here.</span></div>}
  </section>;
}

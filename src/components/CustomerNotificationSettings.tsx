"use client";

import { useEffect, useState } from "react";
import { Bell, BellRing, CheckCircle2, LoaderCircle } from "lucide-react";
import { getCustomerPushSubscriptionStatus, removeCustomerPushSubscription, saveCustomerPushSubscription, sendCustomerPushTest } from "../server/customer-app-actions";

function urlBase64ToUint8Array(value: string) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  return Uint8Array.from([...raw].map((character) => character.charCodeAt(0)));
}

export default function CustomerNotificationSettings() {
  const [status, setStatus] = useState<"idle" | "loading" | "enabled" | "disabled" | "unsupported">("idle");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      setStatus("unsupported");
      setMessage("Open Ayoub Trader from an installed iPhone Home Screen app or a supported browser to enable notifications.");
      return;
    }

    void navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).then(async (registration) => {
      const subscription = await registration.pushManager.getSubscription();
      if (Notification.permission === "denied") {
        setStatus("disabled");
        setMessage("Notifications are blocked. Enable them in iPhone Settings > Notifications > Ayoub Trader.");
        return;
      }

      if (subscription) {
        const json = subscription.toJSON();
        const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
        if (json.keys?.p256dh && json.keys?.auth && publicKey) {
          try {
            await saveCustomerPushSubscription({ endpoint: subscription.endpoint, keys: { p256dh: json.keys.p256dh, auth: json.keys.auth } }, navigator.userAgent);
          } catch {
            setStatus("disabled");
            setMessage("The browser subscription could not be saved. Disable and re-enable notifications.");
            return;
          }
        }
      }

      const serverStatus = await getCustomerPushSubscriptionStatus();
      setStatus(subscription && serverStatus.subscribed ? "enabled" : "disabled");
      if (!subscription) setMessage("Enable notifications to receive lock-screen updates.");
    }).catch(() => setStatus("disabled"));
  }, []);

  async function enableNotifications() {
    setStatus("loading");
    setMessage("");

    try {
      if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
        setStatus("unsupported");
        setMessage("Push notifications are not supported by this browser.");
        return;
      }

      const isStandalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
      if (isIOS && !isStandalone) {
        setStatus("unsupported");
        setMessage("On iPhone, install Ayoub Trader with Add to Home Screen, then enable notifications from the installed app.");
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus("disabled");
        setMessage(permission === "denied" ? "Notifications are blocked. Enable them in iPhone Settings > Notifications > Ayoub Trader." : "Notification permission was not granted.");
        return;
      }

      const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!publicKey) throw new Error("Push notifications are not configured on the server.");

      const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
      await navigator.serviceWorker.ready;
      const existingSubscription = await registration.pushManager.getSubscription();
      if (existingSubscription) {
        await removeCustomerPushSubscription(existingSubscription.endpoint);
        await existingSubscription.unsubscribe();
      }

      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });

      const json = subscription.toJSON();
      await saveCustomerPushSubscription({
        endpoint: subscription.endpoint,
        keys: { p256dh: json.keys?.p256dh || "", auth: json.keys?.auth || "" },
      }, navigator.userAgent);

      setStatus("enabled");
      setMessage("Notifications are active on this device.");
    } catch (error) {
      setStatus("disabled");
      setMessage(error instanceof Error ? error.message : "Notifications could not be enabled.");
    }
  }

  async function testNotifications() {
    setMessage("");
    setStatus("loading");
    const result = await sendCustomerPushTest();
    setStatus(result.success ? "enabled" : "disabled");
    setMessage(result.message);
  }

  async function disableNotifications() {
    setMessage("");
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await removeCustomerPushSubscription(subscription.endpoint);
        await subscription.unsubscribe();
      }
      setStatus("disabled");
      setMessage("Notifications are disabled on this device.");
    } catch {
      setStatus("disabled");
      setMessage("Notifications could not be disabled.");
    }
  }

  return (
    <section className="client-profile-notifications" aria-labelledby="profile-notifications-title">
      <div className="client-profile-notifications-heading">
        <span className="client-profile-notifications-icon">{status === "enabled" ? <BellRing size={20} /> : <Bell size={20} />}</span>
        <div><p className="client-eyebrow">SECURITY & UPDATES</p><h2 id="profile-notifications-title">Notifications</h2></div>
      </div>
      <p>Receive alerts for private room posts, room access, copy trading updates, coaching, plans, and account actions.</p>
      {message && <small className="client-profile-notifications-message">{message}</small>}
      {status === "unsupported" ? (
        <button type="button" className="client-profile-notifications-button" disabled>Not supported on this browser</button>
      ) : status === "enabled" ? (
        <>
          <button type="button" className="client-profile-notifications-button is-enabled" onClick={() => void testNotifications()}>
            <BellRing size={16} /> Send test notification
          </button>
          <button type="button" className="client-profile-notifications-button" onClick={() => void disableNotifications()}>
            <CheckCircle2 size={16} /> Disable notifications
          </button>
        </>
      ) : (
        <button type="button" className="client-profile-notifications-button" onClick={() => void enableNotifications()} disabled={status === "loading"}>
          {status === "loading" ? <LoaderCircle size={16} /> : <Bell size={16} />} Enable notifications
        </button>
      )}
    </section>
  );
}

"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AlertCircle, CheckCircle2, Clock3, ExternalLink, Eye, EyeOff, Gift, Headphones, KeyRound, MessageCircle, Server, Send, ShieldCheck, TrendingUp, User, UserRound, WalletCards, Workflow } from "lucide-react";
import { revealCustomerCopyTradingAccessKey, submitOurBrokerApplication, submitYourBrokerApplication } from "../server/copy-trading-actions";
import { useLocale } from "./LocaleProvider";

type CopyTradingData = {
  client: { id: string; name: string; username: string; email: string };
  settings: { minBalanceRequired: number; brokerUrl: string; whatsappUrl: string };
  account: {
    id: string; type: "OUR_BROKER" | "YOUR_BROKER"; status: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED" | "EXPIRED";
    proofImage: string | null; brokerName: string | null; accountLogin: string | null; serverName: string | null; accessKeySubmitted: boolean;
    submittedAt: string; reviewedAt: string | null; activatedAt: string | null; expiresAt: string | null; adminNote: string;
  } | null;
};

type ActionState = { ok: boolean; errors?: Record<string, string[]> };
type BrokerKey = "our" | "your";

const initialState: ActionState = { ok: false };

export default function CopyTradingCustomerPage({ data }: { data: CopyTradingData }) {
  const { locale, t } = useLocale();
  const [ourState, submitOur] = useActionState(async (_previous: ActionState, formData: FormData) => submitOurBrokerApplication(formData), initialState);
  const [yourState, submitYour] = useActionState(async (_previous: ActionState, formData: FormData) => submitYourBrokerApplication(formData), initialState);
  const [activeBroker, setActiveBroker] = useState<BrokerKey>("our");
  const [proofPreview, setProofPreview] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [proofBusy, setProofBusy] = useState(false);
  const [proofError, setProofError] = useState("");
  const [showSubmittedSuccess, setShowSubmittedSuccess] = useState(false);
  const [showFormAlert, setShowFormAlert] = useState(false);
  const [showOurAlert, setShowOurAlert] = useState(false);
  const [revealedAccessKey, setRevealedAccessKey] = useState("");
  const [revealingAccessKey, setRevealingAccessKey] = useState(false);
  const ourRef = useRef<HTMLElement>(null);
  const yourRef = useRef<HTMLElement>(null);

  const account = data.account;
  const hasSubmittedBrokerInfo = Boolean(
    account?.type === "YOUR_BROKER" &&
    (account.brokerName?.trim() || account.accountLogin?.trim() || account.serverName?.trim() || account.accessKeySubmitted)
  );
  const minBalance = data.settings.minBalanceRequired.toLocaleString(locale, { maximumFractionDigits: 2 });
  const [titleLead, ...titleRest] = t("Copy Trading").split(" ");

  const status = account?.status;
  const isActive = status === "APPROVED" && account?.expiresAt && new Date(account.expiresAt) > new Date();
  const statusLabel = isActive ? t("Active") : status === "PENDING" ? t("Under review") : status === "APPROVED" ? t("Approved") : status ? t(status.charAt(0) + status.slice(1).toLowerCase()) : t("Not submitted");
  const dateLocale = locale === "fr" ? "fr-FR" : locale === "ar" ? "ar" : "en-US";
  const whatsappMessage = locale === "ar"
    ? `مرحباً أيوب، سجلت عبر رابط الإحالة الرسمي لوسيطك لنسخ التداول. اسمي ${data.client.name} واسم المستخدم ${data.client.username}. يرجى مراجعة طلبي وتفعيل حساب نسخ التداول.`
    : `Hello Ayoub, I have registered through your official broker Copy Trading link. My name is ${data.client.name} and my username is ${data.client.username}. Please review and activate my Copy Trading account.`;
  const whatsappHref = data.settings.whatsappUrl
    ? `${data.settings.whatsappUrl}${data.settings.whatsappUrl.includes("?") ? "&" : "?"}text=${encodeURIComponent(whatsappMessage)}`
    : "";
  const yourBrokerConfirmationMessage = locale === "fr"
    ? `Bonjour Ayoub, je viens d'envoyer ma demande Copy Trading. Peux-tu confirmer sa réception ? ${data.client.name} · ${data.client.username} · ${account?.brokerName || "courtier non précisé"}.`
    : locale === "ar"
      ? `مرحباً أيوب، أرسلت طلب نسخ التداول. هل يمكنك تأكيد استلامه؟ ${data.client.name} · ${data.client.username} · ${account?.brokerName || "وسيط غير محدد"}.`
      : `Hello Ayoub, I submitted my Copy Trading application. Please confirm receipt. ${data.client.name} · ${data.client.username} · ${account?.brokerName || "broker not specified"}.`;
  const whatsappTarget = data.settings.whatsappUrl || "https://wa.me/";
  const yourBrokerConfirmationHref = `${whatsappTarget}${whatsappTarget.includes("?") ? "&" : "?"}text=${encodeURIComponent(yourBrokerConfirmationMessage)}`;
  const supportMessage = locale === "fr"
    ? isActive
      ? `Bonjour Ayoub, mon compte Copy Trading est actif et j'ai besoin d'aide. ${data.client.name} · ${data.client.username} · ${account?.brokerName || "courtier non précisé"}.`
      : `Bonjour Ayoub, j'ai besoin d'aide concernant ma demande Copy Trading. ${data.client.name} · ${data.client.username} · ${account?.brokerName || "courtier non précisé"}.`
    : locale === "ar"
      ? isActive
        ? `مرحباً أيوب، حساب نسخ التداول نشط وأحتاج إلى مساعدة. ${data.client.name} · ${data.client.username} · ${account?.brokerName || "وسيط غير محدد"}.`
        : `مرحباً أيوب، أحتاج إلى مساعدة بخصوص طلب نسخ التداول. ${data.client.name} · ${data.client.username} · ${account?.brokerName || "وسيط غير محدد"}.`
      : isActive
        ? `Hello Ayoub, my Copy Trading account is active and I need support. ${data.client.name} · ${data.client.username} · ${account?.brokerName || "broker not specified"}.`
        : `Hello Ayoub, I need help with my Copy Trading application. ${data.client.name} · ${data.client.username} · ${account?.brokerName || "broker not specified"}.`;
  const supportHref = `${whatsappTarget}${whatsappTarget.includes("?") ? "&" : "?"}text=${encodeURIComponent(supportMessage)}`;

  // Both cards always stay visible: the selector only updates its visual state, scrolls and focuses.
  useEffect(() => {
    if (yourState.errors?.brokerName?.length || yourState.errors?.accountLogin?.length || yourState.errors?.tradingServer?.length || yourState.errors?.accessKey?.length || yourState.errors?.confirmed?.length || yourState.errors?.form?.length) {
      setShowFormAlert(true);
      const timeout = window.setTimeout(() => setShowFormAlert(false), 3000);
      return () => window.clearTimeout(timeout);
    }
    if (!yourState.ok) return;
    setShowSubmittedSuccess(true);
    const timeout = window.setTimeout(() => setShowSubmittedSuccess(false), 3000);
    return () => window.clearTimeout(timeout);
  }, [yourState.ok, yourState.errors]);

  useEffect(() => {
    if (proofError || ourState.errors?.form?.length) {
      setShowOurAlert(true);
      const timeout = window.setTimeout(() => setShowOurAlert(false), 3000);
      return () => window.clearTimeout(timeout);
    }
  }, [proofError, ourState.errors]);

  async function revealOwnAccessKey(accountId: string) {
    if (revealedAccessKey) { setRevealedAccessKey(""); return; }
    setRevealingAccessKey(true);
    try {
      const result = await revealCustomerCopyTradingAccessKey(accountId);
      setRevealedAccessKey(result.accessKey);
    } finally {
      setRevealingAccessKey(false);
    }
  }

  async function uploadProof(file: File | undefined) {
    if (!file) return;
    setProofError("");
    setProofPreview(URL.createObjectURL(file));
    setProofBusy(true);
    try {
      const upload = new FormData();
      upload.set("file", file);
      const response = await fetch("/api/files", { method: "POST", body: upload });
      const result = await response.json();
      if (!response.ok) throw new Error(typeof result?.error === "string" ? result.error : "Screenshot upload failed.");
      setProofUrl(typeof result === "string" ? result : "");
    } catch (error) {
      setProofError(error instanceof Error ? error.message : "Screenshot upload failed.");
      setProofUrl("");
    } finally {
      setProofBusy(false);
    }
  }

  function selectBroker(key: BrokerKey) {
    setActiveBroker(key);
    const target = (key === "our" ? ourRef : yourRef).current;
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "nearest" });
    target.focus({ preventScroll: true });
  }

  return (
    <div className="copy-trading-page copy-trading-customer-refresh">
      <header className="copy-trading-hero copy-trading-hero-banner">
        <div className="copy-trading-hero-copy">
          <h1>{titleLead} <em>{titleRest.join(" ")}</em></h1>
          <p>{t("Follow professional traders and copy their strategies with confidence.")}</p>
        </div>
      </header>

      <div className="copy-trading-selector" role="group" aria-label={t("Broker options")}>
        <button type="button" className={`copy-trading-selector-option${activeBroker === "our" ? " is-active" : ""}`} aria-pressed={activeBroker === "our"} aria-controls="copy-trading-our-broker" onClick={() => selectBroker("our")}>
          <ShieldCheck size={20} />{t("Our Broker")}
        </button>
        <button type="button" className={`copy-trading-selector-option${activeBroker === "your" ? " is-active" : ""}`} aria-pressed={activeBroker === "your"} aria-controls="copy-trading-your-broker" onClick={() => selectBroker("your")}>
          <UserRound size={20} />{t("Your Broker")}
        </button>
      </div>

      <section className="copy-trading-brokers" aria-label={t("Broker options")}>
        <article id="copy-trading-our-broker" ref={ourRef} tabIndex={-1} className={`copy-trading-broker-card copy-trading-our-card${activeBroker === "our" ? " is-selected" : ""}`}>
          <div className="copy-trading-broker-content">
            {account?.type === "OUR_BROKER" ? (
              <div className={`copy-trading-our-active-status${isActive ? " is-active" : ""}`}>
                <p className="copy-trading-section-label"><span><ShieldCheck size={15} /></span>{t("OUR BROKER")}</p>
                <div className="copy-trading-our-active-icon" aria-hidden="true">{isActive ? <CheckCircle2 size={42} /> : <ShieldCheck size={42} />}</div>
                <p>{t("AYOUB TRADER BROKER")}</p>
                <h2>{isActive ? t("Copy Trading Account Active") : statusLabel}</h2>
                <small>{isActive ? t("You are an active Copy Trading customer using our broker. Your access is managed directly by Ayoub Trader.") : t("Your Our Broker Copy Trading account is submitted and awaiting manual review.")}</small>
                {account.expiresAt && <div className="copy-trading-our-active-expiry"><span>{t("Access expires")}</span><strong>{new Intl.DateTimeFormat(dateLocale, { month: "short", day: "numeric", year: "numeric" }).format(new Date(account.expiresAt))}</strong></div>}
              </div>
            ) : <>
            <p className="copy-trading-section-label"><span><ShieldCheck size={15} /></span>{t("OUR BROKER")}</p>
            <h2>{t("Get a 100% Broker Bonus!")}</h2>
            <p className="copy-trading-card-description">{t("Register through Ayoub's official broker referral link and benefit from a 100% bonus, subject to the broker's promotional conditions and eligibility requirements.")}</p>
            <ul className="copy-trading-feature-list">
              <li><span><Gift size={18} /></span><div><strong>{t("100% Bonus")}</strong><small>{t("On your first deposit.")}</small></div></li>
              <li><span><ShieldCheck size={18} /></span><div><strong>{t("Trusted Broker")}</strong><small>{t("Safe and regulated.")}</small></div></li>
              <li><span><Headphones size={18} /></span><div><strong>{t("Expert Support")}</strong><small>{t("24/7 assistance.")}</small></div></li>
            </ul>
            <div className="copy-trading-gift-visual" aria-hidden="true">
              <Image src="/100%25%20Emerald%20Bonus%20Gift%20Box.png" alt="" width={1536} height={1024} sizes="(max-width: 600px) 72vw, (max-width: 1050px) 50vw, 30vw" />
            </div>
            {!account && <details className="copy-trading-our-proof-details">
              <summary>{t("Already registered? Confirm your account")}</summary>
              <form action={submitOur} className="copy-trading-our-proof">
                <label><span>{t("Registration screenshot")}</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void uploadProof(event.currentTarget.files?.[0])} /></label>
                {proofPreview && <div className="copy-trading-proof-preview"><Image src={proofPreview} alt={t("Registration screenshot preview")} width={420} height={260} unoptimized /></div>}
                <input name="proofImage" type="hidden" value={proofUrl} />
                {proofBusy && <small>{t("Uploading screenshot...")}</small>}
                {showOurAlert && (proofError || ourState.errors?.form?.[0]) && <div className="copy-trading-form-alert" role="alert"><AlertCircle size={18} /><div><strong>{t("Check your registration details")}</strong><p>{t(proofError || ourState.errors?.form?.[0] || "")}</p></div></div>}
                <button type="submit" className="copy-trading-proof-button" disabled={proofBusy || !proofUrl}>{t("I Have Registered — Confirm My Account")}</button>
              </form>
            </details>}
            </>}
            {data.settings.brokerUrl
              ? <a className="copy-trading-primary-button copy-trading-broker-link-bottom" href={data.settings.brokerUrl} target="_blank" rel="noreferrer"><ExternalLink size={16} />{t("Register with Our Broker")}</a>
              : null}
          </div>
        </article>

        <article id="copy-trading-your-broker" ref={yourRef} tabIndex={-1} className={`copy-trading-broker-card copy-trading-your-card${activeBroker === "your" ? " is-selected" : ""}`}>
          <div className="copy-trading-broker-content">
            {showSubmittedSuccess ? <CopyTradingSubmittedSuccess statusLabel={statusLabel} /> : hasSubmittedBrokerInfo && account ? <>
              <CopyTradingSubmittedDetails account={account} statusLabel={statusLabel} revealedAccessKey={revealedAccessKey} revealingAccessKey={revealingAccessKey} onRevealAccessKey={() => void revealOwnAccessKey(account.id)} />
              {account.type === "YOUR_BROKER" && account.status === "PENDING" && <section className="copy-trading-your-broker-confirmation">
                <div className="copy-trading-your-broker-confirmation-copy"><span className="copy-trading-confirmation-eyebrow"><MessageCircle size={14} />{t("NEXT STEP")}</span><strong>{t("Confirm submission")}</strong><p>{t("Send us a WhatsApp message to confirm your broker submission.")}</p></div>
                <a href={yourBrokerConfirmationHref} target="_blank" rel="noreferrer"><MessageCircle size={17} />{t("WhatsApp")}<Send size={14} /></a>
              </section>}
              {account.type === "YOUR_BROKER" && account.status !== "PENDING" && <section className={`copy-trading-your-broker-confirmation${isActive ? " is-active-support" : ""}`}>
                <div className="copy-trading-your-broker-confirmation-copy"><span className="copy-trading-confirmation-eyebrow"><MessageCircle size={14} />{t("ACCOUNT SUPPORT")}</span><strong>{t("Need help with your Copy Trading account?")}</strong><p>{t("Message us on WhatsApp for support.")}</p></div>
                <a href={supportHref} target="_blank" rel="noreferrer"><MessageCircle size={17} />{t("WhatsApp")}<Send size={14} /></a>
              </section>}
              </> : <>
            <p className="copy-trading-section-label"><span><User size={15} /></span>{t("YOUR BROKER")}</p>
            <h2>{t("Use Your Existing Broker")}</h2>
            <p className="copy-trading-card-description">{t("Already have a trading account? Submit your account information and let Ayoub manage your Copy Trading setup.")}</p>
            <form action={submitYour} className="copy-trading-form">
              <div className="copy-trading-form-fields">
                <label className={yourState.errors?.brokerName ? "has-error" : ""}><span>{t("Broker Name")}</span><div className="copy-trading-field"><User size={17} /><input name="brokerName" type="text" placeholder={t("Enter your broker name.")} defaultValue="" /></div></label>
                <label className={yourState.errors?.accountLogin ? "has-error" : ""}><span>{t("Account Login")}</span><div className="copy-trading-field"><Workflow size={17} /><input name="accountLogin" type="text" placeholder={t("Enter your trading account login.")} defaultValue="" /></div></label>
                <label className={yourState.errors?.tradingServer ? "has-error" : ""}><span>{t("Trading Server")}</span><div className="copy-trading-field"><Server size={17} /><input name="tradingServer" type="text" placeholder={t("Enter your trading server.")} defaultValue="" /></div></label>
                <label className={yourState.errors?.accessKey ? "has-error" : ""}><span>{t("Access Key")}</span><div className="copy-trading-field"><KeyRound size={17} /><input name="accessKey" type="text" placeholder={t("Enter your Access Key.")} defaultValue="" /></div></label>
              </div>
              <label className="copy-trading-checkbox"><input name="confirmed" type="checkbox" value="on" /><span>{t("I confirm that the information provided is correct and authorize Ayoub to use my Access Key for Copy Trading setup.")}</span></label>
              {showFormAlert && <div className="copy-trading-form-alert" role="alert"><AlertCircle size={18} /><div><strong>{t("Please check your application")}</strong><p>{t(yourState.errors?.confirmed?.[0] || yourState.errors?.brokerName?.[0] || yourState.errors?.accountLogin?.[0] || yourState.errors?.tradingServer?.[0] || yourState.errors?.accessKey?.[0] || yourState.errors?.form?.[0] || "")}</p></div></div>}
              <div className="copy-trading-broker-visual" aria-hidden="true">
                <Image src="/Verified%20Trading%20Laptop%20Showcase.png" alt="" width={1536} height={1024} sizes="(max-width: 600px) 76vw, (max-width: 1050px) 48vw, 28vw" />
              </div>
              <button type="submit" className="copy-trading-submit"><Send size={17} />{t("Submit Copy Trading Request")}</button>
            </form>
            </>}
          </div>
        </article>
      </section>

      <section className="copy-trading-account-status" aria-label={t("Account status")}>
        <span className={`copy-trading-status-indicator${isActive ? " is-active" : ""}`}><CheckCircle2 size={18} /></span>
        <div className="copy-trading-status-copy"><strong>{statusLabel}</strong>{!isActive && <span>{account ? status === "PENDING" ? t("Your Copy Trading application is being reviewed.") : status === "REJECTED" && account.adminNote ? account.adminNote : t("Copy Trading account status") : t("No Copy Trading application has been submitted yet.")}</span>}</div>
        {isActive && account?.expiresAt && <span className="copy-trading-status-expiry">{t("Expires")} {new Intl.DateTimeFormat(dateLocale, { month: "numeric", day: "numeric", year: "numeric" }).format(new Date(account.expiresAt))}</span>}
        <span className="copy-trading-minimum"><WalletCards size={15} />{t("Minimum account balance:")} ${minBalance}</span>
        {account?.type === "OUR_BROKER" && whatsappHref && <a className="copy-trading-whatsapp" href={whatsappHref} target="_blank" rel="noreferrer">{t("Confirm via WhatsApp")}</a>}
        <span className="copy-trading-tagline"><TrendingUp size={20} />{t("Trade • Copy • Grow")}</span>
      </section>
    </div>
  );
}

function CopyTradingSubmittedDetails({ account, statusLabel, revealedAccessKey, revealingAccessKey, onRevealAccessKey }: { account: { id: string; brokerName: string | null; accountLogin: string | null; serverName: string | null; accessKeySubmitted: boolean; submittedAt: string; status: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED" | "EXPIRED"; expiresAt: string | null; adminNote: string }; statusLabel: string; revealedAccessKey: string; revealingAccessKey: boolean; onRevealAccessKey: () => void }) {
  const { locale, t } = useLocale();
  const dateLocale = locale === "fr" ? "fr-FR" : locale === "ar" ? "ar" : "en-US";
  const statusTone = account.status === "APPROVED" ? "active" : account.status === "REJECTED" || account.status === "SUSPENDED" || account.status === "EXPIRED" ? "danger" : "pending";
  const submittedDate = new Date(account.submittedAt).toLocaleDateString(dateLocale, { month: "short", day: "numeric", year: "numeric" });
  return (
    <div className="copy-trading-submitted-details">
      <div className={`copy-trading-submitted-status is-${statusTone}`}>
        <div className="copy-trading-submitted-status-icon">{account.status === "APPROVED" ? <CheckCircle2 size={21} /> : <Clock3 size={21} />}</div>
        <div><span>{t("APPLICATION STATUS")}</span><strong>{statusLabel}</strong></div>
        <time>{t("Submitted")} {submittedDate}</time>
      </div>
      {account.expiresAt && <div className="copy-trading-submitted-expiry"><span>{t("Copy Trading access expires")}</span><strong>{new Date(account.expiresAt).toLocaleDateString(dateLocale, { month: "short", day: "numeric", year: "numeric" })}</strong></div>}
      <div className="copy-trading-submitted-grid">
        <article><div><User size={16} /><span>{t("Broker Name")}</span></div><strong>{account.brokerName || t("Not provided")}</strong></article>
        <article><div><Workflow size={16} /><span>{t("Account Login")}</span></div><strong>{account.accountLogin || t("Not provided")}</strong></article>
        <article><div><Server size={16} /><span>{t("Trading Server")}</span></div><strong>{account.serverName || t("Not provided")}</strong></article>
        <article className="copy-trading-access-key-card">
          <div><KeyRound size={16} /><span>{t("Access Key")}</span></div>
          <div className="copy-trading-access-key-value"><strong>{revealedAccessKey || (account.accessKeySubmitted ? "••••••••••" : t("Not provided"))}</strong><button type="button" disabled={!account.accessKeySubmitted || revealingAccessKey} onClick={onRevealAccessKey}>{revealingAccessKey ? t("Loading...") : revealedAccessKey ? <><EyeOff size={14} />{t("Hide")}</> : <><Eye size={14} />{t("Show")}</>}</button></div>
        </article>
      </div>
      {account.status === "REJECTED" && account.adminNote && <div className="copy-trading-submitted-reason"><span>{t("Admin message")}</span><p>{account.adminNote}</p></div>}
    </div>
  );
}

function CopyTradingSubmittedSuccess({ statusLabel }: { statusLabel: string }) {
  const { t } = useLocale();
  return (
    <div className="copy-trading-submitted-success" role="status" aria-live="polite">
      <div className="copy-trading-success-mark" aria-hidden="true">
        <span className="copy-trading-success-ring" />
        <CheckCircle2 size={42} strokeWidth={2} />
      </div>
      <p>{t("REQUEST SUBMITTED")}</p>
      <h2>{t("Application received")}</h2>
      <span>{statusLabel}</span>
      <small>{t("Your copy trading request is being reviewed manually.")}</small>
    </div>
  );
}
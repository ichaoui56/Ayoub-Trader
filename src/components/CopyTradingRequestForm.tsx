"use client";

import { useActionState, useEffect, useState } from "react";
import { ArrowRight, LoaderCircle, Send } from "lucide-react";
import { submitCopyTradingRequest, type CopyTradingRequestState } from "../server/vip-actions";
import { useLocale } from "./LocaleProvider";

const initialState: CopyTradingRequestState = { success: false, message: "" };

export default function CopyTradingRequestForm() {
  const { t } = useLocale();
  const [state, action, pending] = useActionState(submitCopyTradingRequest, initialState);
  const [fields, setFields] = useState({
    brokerName: "",
    tradingPlatform: "",
    accountLogin: "",
    tradingServer: "",
    brokerPassword: "",
    registrationType: "",
    balanceConfirmed: false,
    riskConfirmed: false,
  });
  const platformError = state.field === "tradingPlatform" && !fields.tradingPlatform.trim() ? state.message : "";

  useEffect(() => {
    if (state.success) {
      setFields({ brokerName: "", tradingPlatform: "", accountLogin: "", tradingServer: "", brokerPassword: "", registrationType: "", balanceConfirmed: false, riskConfirmed: false });
    }
  }, [state.success]);

  return (
    <form action={action} className="client-copy-form" onReset={(event) => event.preventDefault()}>
      <div className="client-copy-fields">
        <label>{t("Broker name")}<input name="brokerName" maxLength={120} required value={fields.brokerName} onChange={(event) => setFields((current) => ({ ...current, brokerName: event.target.value }))} placeholder={t("Broker or platform")} /></label>
        <label>{t("Trading platform or broker")}<input name="tradingPlatform" maxLength={120} aria-required="true" value={fields.tradingPlatform} onChange={(event) => setFields((current) => ({ ...current, tradingPlatform: event.target.value }))} placeholder={t("Enter trading platform or broker")} aria-invalid={Boolean(platformError)} aria-describedby={platformError ? "copy-trading-platform-error" : undefined} className={platformError ? "is-invalid" : undefined} />{platformError && <span id="copy-trading-platform-error" className="client-copy-error" role="alert">{platformError}</span>}</label>
        <label>{t("Account login / account number")}<input name="accountLogin" maxLength={120} required value={fields.accountLogin} onChange={(event) => setFields((current) => ({ ...current, accountLogin: event.target.value }))} placeholder={t("Read-only account login")} /></label>
        <label>{t("Trading server")}<input name="tradingServer" maxLength={120} required value={fields.tradingServer} onChange={(event) => setFields((current) => ({ ...current, tradingServer: event.target.value }))} placeholder={t("Server name")} /></label>
        <label>{t("Investor / read-only password")}<input name="brokerPassword" type="password" maxLength={256} required value={fields.brokerPassword} onChange={(event) => setFields((current) => ({ ...current, brokerPassword: event.target.value }))} placeholder={t("Prefer broker investor password")} /></label>
        <label>{t("Broker registration type")}<select name="registrationType" required value={fields.registrationType} onChange={(event) => setFields((current) => ({ ...current, registrationType: event.target.value }))}><option value="" disabled>{t("Select registration type")}</option><option value="REFERRAL">{t("Registered through Ayoub's referral link")}</option><option value="EXISTING_BROKER">{t("Already have an account with another broker")}</option></select></label>
      </div>
      <div className="client-copy-consents">
        <label><input type="checkbox" name="balanceConfirmed" required checked={fields.balanceConfirmed} onChange={(event) => setFields((current) => ({ ...current, balanceConfirmed: event.target.checked }))} /> {t("I confirm that my trading account contains at least the required minimum balance and that the information provided is correct.")}</label>
        <label><input type="checkbox" name="riskConfirmed" required checked={fields.riskConfirmed} onChange={(event) => setFields((current) => ({ ...current, riskConfirmed: event.target.checked }))} /> {t("I understand that trading involves financial risk and that profits are not guaranteed.")}</label>
      </div>
      <p className="client-copy-security">{t("Provide an Investor/Read-only password where supported. Never provide a master password. Credentials are encrypted at rest and accessible only to authorized administrators.")}</p>
      <button className="client-copy-submit" type="submit" disabled={pending}>{pending ? <LoaderCircle className="copy-submit-spinner" size={16} aria-hidden="true" /> : <Send size={16} aria-hidden="true" />}<span>{pending ? t("Submitting…") : t("Submit copy-trading request")}</span>{!pending && <ArrowRight size={15} aria-hidden="true" />}</button>
      {state.message && !state.field && <p className={state.success ? "client-copy-success" : "client-copy-error"} role={state.success ? "status" : "alert"}>{state.success ? t("Your Copy Trading request has been submitted successfully. Please contact Ayoub on WhatsApp to confirm your application.") : state.message}</p>}
      {state.success && state.whatsappUrl && <a className="client-copy-submit" href={state.whatsappUrl} target="_blank" rel="noreferrer">{t("Confirm via WhatsApp")}</a>}
    </form>
  );
}

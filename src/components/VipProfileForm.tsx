"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, CheckCircle2, Eye, EyeOff, LoaderCircle, ShieldCheck, UserRound, X } from "lucide-react";
import { updateCustomerProfile, verifyCurrentCustomerPassword, type CustomerProfileActionState } from "../server/customer-account-actions";
import { useLocale } from "./LocaleProvider";

const initialState: CustomerProfileActionState = { success: false, message: "" };
const inputClass = "client-profile-input mt-2 min-h-11 w-full border px-4 text-sm outline-none";
const labelClass = "client-profile-label block text-xs font-semibold";

function ProfileToast({ state, t }: { state: CustomerProfileActionState; t: (phrase: string) => string }) {
  const [dismissed, setDismissed] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const exitTimeout = useRef<number | null>(null);

  useEffect(() => {
    setDismissed(false);
    setLeaving(false);
    if (!state.message) return;
    const timeout = window.setTimeout(dismiss, 4200);
    return () => {
      window.clearTimeout(timeout);
      if (exitTimeout.current !== null) window.clearTimeout(exitTimeout.current);
    };
  }, [state]);

  function dismiss() {
    setLeaving(true);
    if (exitTimeout.current !== null) window.clearTimeout(exitTimeout.current);
    exitTimeout.current = window.setTimeout(() => setDismissed(true), 180);
  }

  if (!state.message || dismissed || typeof document === "undefined") return null;

  return createPortal(<div className={`client-profile-toast ${state.success ? "is-success" : "is-error"}${leaving ? " is-leaving" : ""}`} role={state.success ? "status" : "alert"} aria-live={state.success ? "polite" : "assertive"}>
    <span className="client-profile-toast-icon">{state.success ? <CheckCircle2 size={19} /> : <AlertCircle size={19} />}</span>
    <p>{t(state.message)}</p>
    <button type="button" aria-label={t("Close")} onClick={dismiss}><X size={16} /></button>
  </div>, document.body);
}

export default function VipProfileForm({ name, phone }: { name: string; phone: string }) {
  const { t } = useLocale();
  const [currentPasswordVisible, setCurrentPasswordVisible] = useState(false);
  const [newPasswordVisible, setNewPasswordVisible] = useState(false);
  const [confirmPasswordVisible, setConfirmPasswordVisible] = useState(false);
  const [profileState, profileAction, profilePending] = useActionState(updateCustomerProfile, initialState);
  const [passwordState, passwordAction, passwordPending] = useActionState(updateCustomerProfile, initialState);
  const [currentPassword, setCurrentPassword] = useState("");
  const [currentPasswordValid, setCurrentPasswordValid] = useState<boolean | null>(null);
  const [verificationState, setVerificationState] = useState<CustomerProfileActionState | null>(null);
  const [verificationPending, setVerificationPending] = useState(false);
  const verificationRequestId = useRef(0);

  async function verifyPassword() {
    if (!currentPassword || verificationPending) return;
    const requestId = ++verificationRequestId.current;
    setVerificationPending(true);
    setVerificationState(null);
    try {
      const result = await verifyCurrentCustomerPassword(currentPassword);
      if (requestId !== verificationRequestId.current) return;
      setCurrentPasswordValid(result.success);
      setVerificationState(result);
    } catch {
      if (requestId === verificationRequestId.current) {
        setCurrentPasswordValid(false);
        setVerificationState({ success: false, message: "We could not verify your password. Try again." });
      }
    } finally {
      if (requestId === verificationRequestId.current) setVerificationPending(false);
    }
  }

  function updateCurrentPassword(value: string) {
    verificationRequestId.current += 1;
    setCurrentPassword(value);
    setCurrentPasswordValid(null);
    setVerificationState(null);
    setVerificationPending(false);
  }

  useEffect(() => {
    if (!passwordState.success) return;
    verificationRequestId.current += 1;
    setCurrentPassword("");
    setCurrentPasswordValid(null);
    setVerificationState(null);
    setVerificationPending(false);
  }, [passwordState]);

  return <div className="client-profile-form">
      <form action={profileAction} className="client-profile-settings-card client-profile-details-card">
        <input type="hidden" name="intent" value="profile" />
        <div className="client-profile-settings-heading"><span><UserRound size={18} /></span><div><strong>{t("Edit account details")}</strong><small>{t("Update your profile information")}</small></div></div>
        <div className="client-profile-settings-fields client-profile-details-fields">
          <label className={labelClass}>{t("Full name")}<input className={inputClass} name="name" defaultValue={name} maxLength={120} required /></label>
          <label className={labelClass}>{t("WhatsApp number")}<input className={inputClass} name="phone" type="tel" defaultValue={phone} maxLength={40} required /></label>
        </div>
        <button className="client-profile-submit min-h-11 px-5 text-xs font-bold transition disabled:opacity-50" type="submit" disabled={profilePending}>{profilePending ? t("Saving…") : t("Save profile")}</button>
      </form>
      <form action={passwordAction} className="client-profile-settings-card client-profile-security">
        <input type="hidden" name="intent" value="password" />
        <div className="client-profile-settings-heading"><span><ShieldCheck size={18} /></span><div><strong>{t("Security settings")}</strong><small>{t("Change your account password.")}</small></div></div>
        <div className="client-profile-settings-fields">
          <label className={`${labelClass} client-profile-current-password`}>{t("Current password")}<span className={`client-profile-password-verify-row${currentPasswordValid === true ? " is-valid" : currentPasswordValid === false ? " is-invalid" : ""}`}><span className="client-profile-password-input"><input className={`${inputClass}${currentPasswordValid === true ? " is-password-valid" : currentPasswordValid === false ? " is-password-invalid" : ""}`} name="currentPassword" type={currentPasswordVisible ? "text" : "password"} autoComplete="current-password" maxLength={128} required value={currentPassword} onChange={(event) => updateCurrentPassword(event.currentTarget.value)} /><button type="button" onClick={() => setCurrentPasswordVisible((visible) => !visible)} aria-label={currentPasswordVisible ? t("Hide password") : t("Show password")}>{currentPasswordVisible ? <EyeOff size={16} /> : <Eye size={16} />}</button></span><button className={`client-profile-verify-button${currentPasswordValid === false ? " is-invalid" : ""}`} type="button" onClick={() => void verifyPassword()} disabled={!currentPassword || verificationPending || currentPasswordValid !== null}>{verificationPending ? <LoaderCircle className="client-profile-verify-spinner" size={14} /> : currentPasswordValid === true ? <CheckCircle2 size={14} /> : currentPasswordValid === false ? <AlertCircle size={14} /> : <ShieldCheck size={14} />}{verificationPending ? t("Verifying…") : currentPasswordValid === true ? t("Verified") : currentPasswordValid === false ? t("Incorrect") : t("Verify")}</button></span></label>
          <label className={labelClass}>{t("New password")}<span className="client-profile-password-input"><input className={inputClass} name="newPassword" type={newPasswordVisible ? "text" : "password"} autoComplete="new-password" minLength={8} maxLength={128} pattern="(?=.*[A-Za-z])(?=.*[0-9]).{8,}" title={t("Use at least 8 characters, including a letter and a number.")} required /><button type="button" onClick={() => setNewPasswordVisible((visible) => !visible)} aria-label={newPasswordVisible ? t("Hide password") : t("Show password")}>{newPasswordVisible ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></label>
          <label className={`${labelClass} client-profile-confirm-password`}>{t("Confirm password")}<span className="client-profile-password-input"><input className={inputClass} name="confirmPassword" type={confirmPasswordVisible ? "text" : "password"} autoComplete="new-password" maxLength={128} required /><button type="button" onClick={() => setConfirmPasswordVisible((visible) => !visible)} aria-label={confirmPasswordVisible ? t("Hide password") : t("Show password")}>{confirmPasswordVisible ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></label>
        </div>
        <button className="client-profile-submit min-h-11 px-5 text-xs font-bold transition disabled:opacity-50" type="submit" disabled={passwordPending}>{passwordPending ? t("Saving…") : t("Update password")}</button>
      </form>
      <ProfileToast state={profileState} t={t} />
      <ProfileToast state={passwordState} t={t} />
      {verificationState && <ProfileToast state={verificationState} t={t} />}
  </div>;
}
"use client";

import { useActionState, useState } from "react";
import { Eye, EyeOff, ShieldCheck, UserRound } from "lucide-react";
import { updateCustomerProfile, type CustomerProfileActionState } from "../server/customer-account-actions";
import { useLocale } from "./LocaleProvider";

const initialState: CustomerProfileActionState = { success: false, message: "" };
const inputClass = "client-profile-input mt-2 min-h-11 w-full border px-4 text-sm outline-none";
const labelClass = "client-profile-label block text-xs font-semibold";

export default function VipProfileForm({ name, phone }: { name: string; phone: string }) {
  const { t } = useLocale();
  const [currentPasswordVisible, setCurrentPasswordVisible] = useState(false);
  const [newPasswordVisible, setNewPasswordVisible] = useState(false);
  const [confirmPasswordVisible, setConfirmPasswordVisible] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [state, action, pending] = useActionState(updateCustomerProfile, initialState);
  return <form action={action} className="client-profile-form">
    <div className="client-profile-settings-grid">
      <section className="client-profile-settings-card">
        <div className="client-profile-settings-heading"><span><UserRound size={18} /></span><div><strong>{t("Edit account details")}</strong><small>{t("Update your profile information")}</small></div></div>
        <div className="client-profile-settings-fields">
          <label className={labelClass}>{t("Full name")}<input className={inputClass} name="name" defaultValue={name} maxLength={120} required /></label>
          <label className={labelClass}>{t("WhatsApp number")}<input className={inputClass} name="phone" type="tel" defaultValue={phone} maxLength={40} required /></label>
        </div>
        <button className="client-profile-submit min-h-11 px-5 text-xs font-bold transition disabled:opacity-50" type="submit" disabled={pending}>{pending ? t("Saving…") : t("Save profile")}</button>
      </section>
      <section className="client-profile-settings-card client-profile-security">
        <div className="client-profile-settings-heading"><span><ShieldCheck size={18} /></span><div><strong>{t("Security")}</strong><small>{t("Leave new password empty to keep your current password.")}</small></div></div>
        <div className="client-profile-settings-fields">
          <label className={`${labelClass} client-profile-current-password`}>{t("Current password")}<span className="client-profile-password-input"><input className={inputClass} name="currentPassword" type={currentPasswordVisible ? "text" : "password"} autoComplete="current-password" required /><button type="button" onClick={() => setCurrentPasswordVisible((visible) => !visible)} aria-label={currentPasswordVisible ? t("Hide password") : t("Show password")}>{currentPasswordVisible ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></label>
          <label className={labelClass}>{t("New password")} <span className="client-profile-optional font-normal">({t("optional")})</span><span className="client-profile-password-input"><input className={inputClass} name="newPassword" type={newPasswordVisible ? "text" : "password"} autoComplete="new-password" minLength={10} maxLength={128} value={newPassword} onChange={(event) => setNewPassword(event.currentTarget.value)} /><button type="button" onClick={() => setNewPasswordVisible((visible) => !visible)} aria-label={newPasswordVisible ? t("Hide password") : t("Show password")}>{newPasswordVisible ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></label>
          <label className={labelClass}>{t("Confirm password")}<span className="client-profile-password-input"><input className={inputClass} name="confirmPassword" type={confirmPasswordVisible ? "text" : "password"} autoComplete="new-password" maxLength={128} required={Boolean(newPassword)} /><button type="button" onClick={() => setConfirmPasswordVisible((visible) => !visible)} aria-label={confirmPasswordVisible ? t("Hide password") : t("Show password")}>{confirmPasswordVisible ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></label>
        </div>
      </section>
    </div>
    {state.message && <p className={`border-l-2 px-4 py-3 text-sm ${state.success ? "border-[#087a2f] bg-[#087a2f]/5" : "border-red-700 bg-red-50 text-red-900"}`} role={state.success ? "status" : "alert"}>{t(state.message)}</p>}
  </form>;
}
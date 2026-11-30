import Link from "next/link";
import Logo from "./Logo";
import { useLocale } from "./LocaleProvider";


export function TradingHomeFooter() {
  const { t } = useLocale();
  return (
    <footer className="flex flex-wrap items-center justify-between gap-6 bg-[#07120b] px-5 py-8 text-white md:px-10">
      <Logo href="#top" className="brightness-0 invert" compact />
      <p className="max-w-2xl text-xs leading-5 text-white/50">{t("Educational services only. Trading carries significant risk and may not be suitable for every investor. No returns are promised.")}</p>
      <Link href="/dashboard/loginP" className="text-xs font-semibold text-white/65 hover:text-[#37d65b]">{t("Admin sign in")}</Link>
    </footer>
  );
}
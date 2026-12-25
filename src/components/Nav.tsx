"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, ChevronRight, Download, Globe2, House, LogIn, Share2, X } from "lucide-react";
import { MENU_LINKS, NAV_LINKS } from "../content";
import { useLocale } from "./LocaleProvider";
import Logo from "./Logo";

export default function Nav({ isCustomerLoggedIn }: { isCustomerLoggedIn: boolean }) {
  const pathname = usePathname();
  const { locale, setLocale, t } = useLocale();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const installDialog = useRef<HTMLDialogElement>(null);
  const homeHref = (href: string) => href.startsWith("/") || pathname === "/" ? href : `/${href}`;

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  useEffect(() => {
    if (!open) return;
    const root = panel.current!;
    const items = () => Array.from(root.querySelectorAll<HTMLElement>("a[href], button"));
    document.body.style.overflow = "hidden";
    items()[0]?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); setOpen(false); return; }
      if (e.key !== "Tab") return;
      const list = items();
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
      trigger.current?.focus();
    };
  }, [open]);

  return (
    <>
      <header className={`site-nav fixed inset-x-0 top-0 z-40 text-paper${scrolled ? " site-nav--scrolled" : pathname !== "/" ? " site-nav--interior" : ""}`}>
        <div className="site-nav__inner flex h-16 items-center justify-between gap-6">
          <div className="flex items-center gap-8">
            <Logo href={pathname === "/" ? "#top" : "/#top"} compact={scrolled} />
          </div>
          <nav aria-label={t("Primary navigation")} className="site-nav__actions">
            <ul className="site-nav__links">
              {NAV_LINKS.map((l) => (
                <li key={l.href}><Link href={homeHref(l.href)} className="hover:text-signal">{t(l.label)}</Link></li>
              ))}
            </ul>
            <Link href={isCustomerLoggedIn ? "/app" : "/vip/login"} className="site-nav__book hidden whitespace-nowrap uppercase tracking-wide sm:inline-flex">
              {isCustomerLoggedIn ? t("Access account") : t("Log in to platform")}
              <span aria-hidden="true">{isCustomerLoggedIn ? <ArrowRight size={15} /> : <LogIn size={15} />}</span>
            </Link>
            <button
              type="button"
              className="site-nav__install"
              aria-label={t("Install app")}
              aria-haspopup="dialog"
              title={t("Install app")}
              onClick={() => installDialog.current?.showModal()}
            >
              <Download size={16} aria-hidden="true" />
              <span>{t("Install app")}</span>
            </button>
            <Link href={isCustomerLoggedIn ? "/app" : "/vip/login"} className="site-nav__mobile-login" aria-label={isCustomerLoggedIn ? t("Open dashboard") : t("Log in to platform")} title={isCustomerLoggedIn ? t("Open dashboard") : t("Log in to platform")}>
              <LogIn size={16} aria-hidden="true" />
            </Link>
            <label className="site-mobile-language">
              <Globe2 size={15} aria-hidden="true" />
              <select value={locale} onChange={(event) => setLocale(event.target.value as "en" | "fr" | "ar")} aria-label={t("Choose language")}>
                <option value="en">EN</option>
                <option value="fr">FR</option>
                <option value="ar">AR</option>
              </select>
            </label>
            <div className="site-language-switch" role="group" aria-label={t("Choose language")}>
              {(["en", "fr", "ar"] as const).map((option) => (
                <button key={option} type="button" aria-pressed={locale === option} onClick={() => setLocale(option)}>
                  {option.toUpperCase()}
                </button>
              ))}
            </div>
            <button
              ref={trigger}
              type="button"
              aria-expanded={open}
              aria-controls="site-menu"
              aria-label={open ? t("Close menu") : t("Open menu")}
              onClick={() => setOpen((current) => !current)}
              className={`site-nav__menu${open ? " is-open" : ""}`}
            >
              <span className="site-nav__hamburger" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              <span className="site-nav__menu-label">{t("Menu")}</span>
              <span className="hidden md:inline 2xl:hidden">{t("Explore")}</span>
              <span className="hidden 2xl:inline">{t("Menu")}</span>
            </button>
          </nav>
        </div>
      </header>

      <dialog
        ref={installDialog}
        className="install-guide"
        aria-labelledby="install-guide-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) installDialog.current?.close();
        }}
      >
        <div className="install-guide__head">
          <div>
            <p className="install-guide__eyebrow">Ayoub Trader</p>
            <h2 id="install-guide-title">{t("Install Ayoub Trader")}</h2>
          </div>
          <button type="button" className="install-guide__close" aria-label={t("Close install instructions")} onClick={() => installDialog.current?.close()}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <p className="install-guide__intro">{t("Add this website to your Home Screen for quick access with the Ayoub Trader icon.")}</p>
        <div className="install-guide__animation" role="img" aria-label={t("Open the site, tap Share, then add it to Home Screen.")}>
          <div className="install-guide__animation-step install-guide__animation-step--one">
            <Globe2 size={18} aria-hidden="true" />
            <span>{t("Open site")}</span>
          </div>
          <ArrowRight className="install-guide__animation-arrow" size={14} aria-hidden="true" />
          <div className="install-guide__animation-step install-guide__animation-step--two">
            <Share2 size={18} aria-hidden="true" />
            <span>{t("Tap Share")}</span>
          </div>
          <ArrowRight className="install-guide__animation-arrow" size={14} aria-hidden="true" />
          <div className="install-guide__animation-step install-guide__animation-step--three">
            <House size={18} aria-hidden="true" />
            <span>{t("Add to Home Screen")}</span>
          </div>
        </div>
        <section className="install-guide__section">
          <h3>{t("iPhone or iPad")}</h3>
          <ol>
            <li>{t("Open this website in Safari.")}</li>
            <li>{t("Tap Share (the square with the upward arrow).")}</li>
            <li>{t("Scroll down and tap Add to Home Screen.")}</li>
            <li>{t("If shown, turn on Open as Web App, then tap Add.")}</li>
          </ol>
        </section>
        <section className="install-guide__section">
          <h3>{t("Android")}</h3>
          <ol>
            <li>{t("Open this website in Chrome.")}</li>
            <li>{t("Tap the three-dot menu, then Add to Home screen.")}</li>
            <li>{t("If Install app is offered, choose it and confirm.")}</li>
          </ol>
        </section>
        <section className="install-guide__section">
          <h3>{t("Computer")}</h3>
          <p>{t("In Chrome or Edge, use the install icon in the address bar if it appears. Otherwise, bookmark this page.")}</p>
        </section>
        <p className="install-guide__note">{t("This adds a website shortcut, not an App Store app. iPhone installation must be confirmed manually in Safari.")}</p>
        <p className="install-guide__fineprint">{t("Use the live website address. localhost only works on the computer running the site.")}</p>
      </dialog>

      {open && (
        <div ref={panel} id="site-menu" role="dialog" aria-modal="true" aria-label={t("Site menu")} className="site-mobile-menu fixed inset-0 z-50 text-paper">
          <div className="site-mobile-menu__header">
            <Logo href={pathname === "/" ? "#top" : "/#top"} />
            <button type="button" onClick={() => setOpen(false)} className="site-mobile-menu__close" aria-label={t("Close menu")}>
              {t("Close")}
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <nav className="site-mobile-menu__nav" aria-label={t("Primary navigation")}>
            <ul>
              {MENU_LINKS.map((l) => (
                <li key={l.href}>
                  <Link href={homeHref(l.href)} onClick={() => setOpen(false)} className="site-mobile-menu__link">
                    <span className="site-mobile-menu__label">{t(l.label)}</span>
                    <span className="site-mobile-menu__number" aria-hidden="true">{l.n}</span>
                    <ArrowUpRight className="site-mobile-menu__arrow" size={18} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="site-mobile-menu__secondary">
            <button
              type="button"
              className="site-mobile-menu__action"
              onClick={() => {
                setOpen(false);
                installDialog.current?.showModal();
              }}
            >
              <Download size={18} aria-hidden="true" />
              <span>{t("Download")}</span>
            </button>
            <Link href={isCustomerLoggedIn ? "/app" : "/vip/login"} onClick={() => setOpen(false)} className="site-mobile-menu__action">
              <LogIn size={18} aria-hidden="true" />
              <span>{isCustomerLoggedIn ? t("Open dashboard") : t("Login")}</span>
              <ChevronRight className="site-mobile-menu__action-arrow" size={18} aria-hidden="true" />
            </Link>
            <div className="site-mobile-menu__language">
              <div className="site-mobile-menu__language-label">
                <Globe2 size={18} aria-hidden="true" />
                <span>{t("Language")} · {locale.toUpperCase()}</span>
              </div>
              <div className="site-mobile-menu__locales" role="group" aria-label={t("Choose language")}>
                {(["en", "fr", "ar"] as const).map((option) => (
                  <button key={option} type="button" aria-pressed={locale === option} onClick={() => setLocale(option)}>
                    {option.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

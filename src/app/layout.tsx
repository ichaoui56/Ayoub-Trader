import type { Metadata, Viewport } from "next";
import "../index.css";
import "../trading-app.css";
import "../customer-dark-theme.css";
import "../admin-theme.css";
import { LocaleProvider } from "../components/LocaleProvider";
import BrokerSignupButton from "../components/BrokerSignupButton";
import { getBrokerReferralUrl } from "../lib/utils/broker-referral";

export const metadata: Metadata = {
  title: { default: "Ayoub Trader | Trading education and services", template: "%s | Ayoub Trader" },
  description: "Trading education, private community access, copy trading applications, and recurring one-to-one coaching from Ayoub Trader.",
  applicationName: "Ayoub Trader",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? process.env.SITE_URL ?? "http://localhost:3000"),
  icons: {
    icon: "/Ayoub-trader-icon.png",
    shortcut: "/Ayoub-trader-icon.png",
    apple: "/Ayoub-trader-icon.png",
  },
  appleWebApp: { capable: true, title: "Ayoub Trader" },
  openGraph: {
    type: "website",
    siteName: "Ayoub Trader",
    title: "Ayoub Trader | Trading education and services",
    description: "Trading education, private community access, copy trading applications, and recurring coaching.",
    images: [{ url: "/shared-link.png", alt: "Ayoub Trader" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Ayoub Trader | Trading education and services",
    description: "Trading education, private community access, copy trading applications, and recurring coaching.",
    images: ["/shared-link.png"],
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#07120b",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" data-admin-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try { const theme = localStorage.getItem("ayoub-trader-admin-theme"); document.documentElement.dataset.adminTheme = theme === "light" ? "light" : "dark"; } catch { document.documentElement.dataset.adminTheme = "dark"; }` }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <LocaleProvider initialLocale="en">
          {children}
          <BrokerSignupButton href={getBrokerReferralUrl()} />
        </LocaleProvider>
      </body>
    </html>
  );
}

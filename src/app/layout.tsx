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
  openGraph: {
    type: "website",
    siteName: "Ayoub Trader",
    title: "Ayoub Trader | Trading education and services",
    description: "Trading education, private community access, copy trading applications, and recurring coaching.",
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
          href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700;800&family=Cairo:wght@400;500;600;700;800&family=DM+Sans:wght@400;500;600;700&display=swap"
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

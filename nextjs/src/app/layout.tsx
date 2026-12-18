import type { Metadata } from "next";
import "./globals.css";
import { Analytics } from "@vercel/analytics/next";
import CookieConsent from "@/components/Cookies";
import { GoogleAnalytics } from "@next/third-parties/google";
import I18nProvider from "@/components/I18nProvider";
import { AppToaster } from "@/components/AppToaster";


export const metadata: Metadata = {
  title: process.env.NEXT_PUBLIC_PRODUCTNAME,
  description: "Échange sécurisé de documents pour les professionnels.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let theme = process.env.NEXT_PUBLIC_THEME
  if(!theme) {
    theme = "theme-sass3"
  }
  const gaID = process.env.NEXT_PUBLIC_GOOGLE_TAG;
  return (
    <html lang="en">
      <body className={theme}>
        <I18nProvider>
          {children}
          <AppToaster />
          <Analytics />
          <CookieConsent />
          {gaID && <GoogleAnalytics gaId={gaID} />}
        </I18nProvider>
      </body>
    </html>
  );
}

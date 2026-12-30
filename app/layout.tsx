import type { Metadata } from "next";
import {
  Fraunces,
  JetBrains_Mono,
  Plus_Jakarta_Sans,
  Space_Grotesk,
} from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { NetworkStatusBanner } from "@/components/layout/network-status-banner";
import { Toaster } from "@/components/ui/sonner";
import { getLocaleDirection, type SupportedLocale } from "@/lib/format";
import "./globals.css";

const defaultUrl = process.env.VERCEL_URL
  ? `https://${process.env.VERCEL_URL}`
  : "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(defaultUrl),
  title: {
    default: "FROG Coffee Club — Gauthier, Casablanca",
    template: "%s · FROG Coffee Club",
  },
  description:
    "Moroccan-founded specialty coffee, analog vinyl listening, workshops & lifestyle club in Gauthier, Casablanca.",
};

const fontSans = Plus_Jakarta_Sans({
  variable: "--font-sans",
  display: "swap",
  subsets: ["latin"],
});

const fontDisplay = Space_Grotesk({
  variable: "--font-display",
  display: "swap",
  subsets: ["latin"],
});

const fontSerif = Fraunces({
  variable: "--font-serif",
  display: "swap",
  subsets: ["latin"],
});

const fontMono = JetBrains_Mono({
  variable: "--font-mono",
  display: "swap",
  subsets: ["latin"],
});

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = (await getLocale()) as SupportedLocale;
  const messages = await getMessages();
  const dir = getLocaleDirection(locale);

  return (
    <html
      lang={locale}
      dir={dir}
      data-scroll-behavior="smooth"
      className={`${fontSans.variable} ${fontDisplay.variable} ${fontSerif.variable} ${fontMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <NetworkStatusBanner />
          {children}
          <Toaster />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}

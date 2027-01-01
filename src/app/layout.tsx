import type { Metadata } from "next";
import { Golos_Text, Sofia_Sans_Extra_Condensed } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import type { ReactNode } from "react";
import "./globals.css";

const golos = Golos_Text({ subsets: ["latin", "latin-ext", "cyrillic"], variable: "--font-golos" });
const sofia = Sofia_Sans_Extra_Condensed({
  subsets: ["latin", "latin-ext", "cyrillic"],
  variable: "--font-sofia",
});

export const metadata: Metadata = { title: { default: "ZavodAI", template: "%s | ZavodAI" } };

export default async function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={await getLocale()} className={`${golos.variable} ${sofia.variable}`}>
      <body className="font-sans text-[0.9375rem] leading-normal antialiased">
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}

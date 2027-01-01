import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import type { ReactNode } from "react";
import "./globals.css";

// Apple qurilmalarida tizimning öz shrifti (SF) ishlaydi, boshqalarida unga yaqin Inter yuklanadi.
const inter = Inter({
  subsets: ["latin", "latin-ext", "cyrillic"],
  variable: "--font-inter",
  preload: false,
});

export const metadata: Metadata = { title: { default: "ZavodAI", template: "%s | ZavodAI" } };

export default async function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={await getLocale()} className={inter.variable}>
      <body className="font-sans text-[0.9375rem] leading-normal antialiased">
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}

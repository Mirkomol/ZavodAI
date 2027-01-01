import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

/*
  Sahifa faqat öz serveri bilan gaplashadi: begona skript, rasm yoki sörov chiqmaydi.
  Next.js sahifa ichiga yozadigan skriptlar uchun 'unsafe-inline' kerak.
*/
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // Chap pastda "Chiqish" tugmasi bor, belgi uni yopib qöymasin.
  devIndicators: { position: "bottom-right" },
  // Ichidagi unzipper ixtiyoriy modullarni qidiradi, bandlga qöshilsa yiğilmaydi.
  serverExternalPackages: ["exceljs"],
  // Chizmalar 20 MB gacha, qolgani forma maydonlari uchun.
  experimental: { serverActions: { bodySizeLimit: "21mb" } },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default createNextIntlPlugin()(nextConfig);

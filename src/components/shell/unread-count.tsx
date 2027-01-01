"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

const POLL_MS = 30_000;

/**
 * Sahifani emas, faqat sonni yangilaydi: ochiq formadagi yozuv va versiya özgarib qolsa,
 * xodim boshqaning özgarishini bilmasdan bosib ketishi mumkin.
 */
export function UnreadCount({ initial }: { initial: number }) {
  const t = useTranslations("notifications");
  const pathname = usePathname();
  const [count, setCount] = useState(initial);

  // Sahifa almashganda ham darhol yangilanadi.
  useEffect(() => {
    const refresh = async () => {
      if (document.hidden) return;
      const response = await fetch("/api/notifications/unread").catch(() => null);
      if (response?.ok) setCount(((await response.json()) as { count: number }).count);
    };
    void refresh();
    const timer = setInterval(refresh, POLL_MS);
    return () => clearInterval(timer);
  }, [pathname, initial]);

  if (count === 0) return null;
  return (
    <span className="ml-auto rounded-sm bg-blueprint px-1.5 text-xs font-medium leading-5 text-white">
      <span aria-hidden>{count > 99 ? "99+" : count}</span>
      <span className="sr-only">{t("unread", { count })}</span>
    </span>
  );
}

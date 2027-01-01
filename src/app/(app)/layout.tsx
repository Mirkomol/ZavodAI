import type { ReactNode } from "react";
import { MobileNav } from "@/components/shell/mobile-nav";
import { Sidebar } from "@/components/shell/sidebar";
import { requireCtx } from "@/modules/identity/session";
import { countUnread } from "@/modules/notifications/service";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const ctx = await requireCtx();
  const unread = await countUnread(ctx);
  return (
    <div className="md:flex">
      <Sidebar actor={ctx.actor} unread={unread} />
      <MobileNav actor={ctx.actor} unread={unread} />
      <main className="mx-auto min-w-0 max-w-[88rem] flex-1 px-4 pb-24 pt-5 md:px-7 md:py-7">
        {children}
      </main>
    </div>
  );
}

import type { ReactNode } from "react";
import { Sidebar } from "@/components/shell/sidebar";
import { requireCtx } from "@/modules/identity/session";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const ctx = await requireCtx();
  return (
    <div className="md:flex">
      <Sidebar ctx={ctx} />
      <main className="min-w-0 flex-1 p-4 md:p-6 xl:p-8">{children}</main>
    </div>
  );
}

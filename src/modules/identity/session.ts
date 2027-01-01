import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/db/client";
import { getAuth } from "./auth";
import type { Ctx } from "./context";
import { users } from "./schema";

/**
 * Rol va faollik har sörovda bazadan öqiladi: administrator xodimni öchirsa
 * yoki rolini özgartirsa, eski sessiya darhol kuchini yöqotadi.
 */
export const getCtx = cache(async (): Promise<Ctx | null> => {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) return null;
  const db = getDb();
  const [user] = await db
    .select({ id: users.id, name: users.name, role: users.role, active: users.active })
    .from(users)
    .where(eq(users.id, session.user.id));
  if (!user?.active) return null;
  return { db, actor: { id: user.id, name: user.name, role: user.role } };
});

export async function requireCtx(): Promise<Ctx> {
  const ctx = await getCtx();
  if (!ctx) redirect("/login");
  return ctx;
}

import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import type { Database, Executor } from "@/db/client";
import type { Locale } from "@/i18n/locales";
import type { Actor, Ctx } from "@/modules/identity/context";
import { users } from "@/modules/identity/schema";
import { telegramCodes, telegramLinks } from "@/modules/notifications/schema";
import { settings } from "@/modules/settings/schema";

const CODE_TTL_MINUTES = 15;
const hash = (code: string) => createHash("sha256").update(code).digest("hex");

/** Saytda kirgan xodim uchun bir martalik kod. Yangisi olinsa, eskisi kuchini yöqotadi. */
export async function createLinkCode(ctx: Ctx, locale: Locale): Promise<string> {
  const code = randomBytes(16).toString("hex");
  const values = {
    codeHash: hash(code),
    locale,
    expiresAt: new Date(Date.now() + CODE_TTL_MINUTES * 60_000),
  };
  await ctx.db
    .insert(telegramCodes)
    .values({ userId: ctx.actor.id, ...values })
    .onConflictDoUpdate({ target: telegramCodes.userId, set: values });
  return code;
}

/** Bot /start <kod> ni olganda. Kod notöğri yoki eskirgan bölsa null. */
export async function redeemLinkCode(db: Database, code: string, chatId: string) {
  return db.transaction(async (tx) => {
    const [found] = await tx
      .delete(telegramCodes)
      .where(and(eq(telegramCodes.codeHash, hash(code)), gt(telegramCodes.expiresAt, new Date())))
      .returning({ userId: telegramCodes.userId, locale: telegramCodes.locale });
    if (!found) return null;
    // Bitta chat bitta xodimniki: telefon boshqa odamga ötsa, eski boğlanish uziladi.
    await tx.delete(telegramLinks).where(eq(telegramLinks.chatId, chatId));
    await tx
      .insert(telegramLinks)
      .values({ ...found, chatId })
      .onConflictDoUpdate({
        target: telegramLinks.userId,
        set: { chatId, locale: found.locale, linkedAt: new Date() },
      });
    return found;
  });
}

export interface LinkedUser {
  actor: Actor;
  locale: Locale;
}

/** Rol va faollik har xabarda bazadan öqiladi: bloklangan xodimga bot javob bermaydi. */
export async function findLinkedUser(db: Executor, chatId: string): Promise<LinkedUser | null> {
  const [row] = await db
    .select({
      id: users.id,
      name: users.name,
      role: users.role,
      active: users.active,
      locale: telegramLinks.locale,
    })
    .from(telegramLinks)
    .innerJoin(users, eq(users.id, telegramLinks.userId))
    .where(eq(telegramLinks.chatId, chatId));
  if (!row?.active) return null;
  return { actor: { id: row.id, name: row.name, role: row.role }, locale: row.locale };
}

export async function isLinked(ctx: Ctx): Promise<boolean> {
  const rows = await ctx.db
    .select({ chatId: telegramLinks.chatId })
    .from(telegramLinks)
    .where(eq(telegramLinks.userId, ctx.actor.id));
  return rows.length > 0;
}

export async function unlink(ctx: Ctx): Promise<void> {
  await ctx.db.delete(telegramLinks).where(eq(telegramLinks.userId, ctx.actor.id));
}

export async function unlinkChat(db: Executor, chatId: string): Promise<void> {
  await db.delete(telegramLinks).where(eq(telegramLinks.chatId, chatId));
}

export async function setChatLocale(db: Executor, chatId: string, locale: Locale): Promise<void> {
  await db.update(telegramLinks).set({ locale }).where(eq(telegramLinks.chatId, chatId));
}

/** Fon jarayoni ishga tushganda bot nomini yozadi, sayt shundan ulash havolasini tuzadi. */
export async function saveBotName(db: Executor, name: string | null): Promise<void> {
  await db
    .insert(settings)
    .values({ id: true, telegramBot: name })
    .onConflictDoUpdate({ target: settings.id, set: { telegramBot: name } });
}

export async function getBotName(db: Executor): Promise<string | null> {
  const [row] = await db.select({ name: settings.telegramBot }).from(settings);
  return row?.name ?? null;
}

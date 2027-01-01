import { eq, inArray, lte, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { users } from "@/modules/identity/schema";
import { retryDelayMinutes } from "@/modules/notifications/domain/kinds";
import { renderNotification } from "@/modules/notifications/render";
import { notifications, telegramLinks } from "@/modules/notifications/schema";
import { unlinkChat } from "./links";

export type SendResult = "sent" | "blocked" | "failed";
export type SendMessage = (chatId: string, text: string) => Promise<SendResult>;

const BATCH = 20;
/** Jarayon yuborish örtasida töxtasa, xabar shu vaqtdan keyin yana navbatga qaytadi. */
const CLAIM_MINUTES = 2;

/**
 * Navbatdagi xabarlarni yuboradi va yuborilgan sonini qaytaradi. Avval band qilinadi, keyin
 * yuboriladi: tarmoq kutilayotganda bazada tranzaksiya ochiq turmaydi.
 */
export async function dispatchTelegram(
  db: Database,
  send: SendMessage,
  appUrl: string,
): Promise<number> {
  const due = db
    .select({ id: notifications.id })
    .from(notifications)
    .where(lte(notifications.telegramNextAt, sql`now()`))
    .orderBy(notifications.createdAt)
    .limit(BATCH)
    .for("update", { skipLocked: true });
  const claimed = await db
    .update(notifications)
    .set({
      telegramAttempts: sql`${notifications.telegramAttempts} + 1`,
      telegramNextAt: sql`now() + make_interval(mins => ${CLAIM_MINUTES})`,
    })
    .where(inArray(notifications.id, due))
    .returning();

  let sent = 0;
  for (const row of claimed) {
    const [target] = await db
      .select({
        chatId: telegramLinks.chatId,
        locale: telegramLinks.locale,
        active: users.active,
      })
      .from(telegramLinks)
      .innerJoin(users, eq(users.id, telegramLinks.userId))
      .where(eq(telegramLinks.userId, row.userId));
    let result: SendResult = "blocked";
    if (target?.active) {
      const text = `${renderNotification(target.locale, row.kind, row.params)}\n${appUrl}${row.href}`;
      result = await send(target.chatId, text);
      if (result === "blocked") await unlinkChat(db, target.chatId);
    }
    const delay = result === "failed" ? retryDelayMinutes(row.telegramAttempts) : null;
    await db
      .update(notifications)
      .set({ telegramNextAt: delay === null ? null : new Date(Date.now() + delay * 60_000) })
      .where(eq(notifications.id, row.id));
    if (result === "sent") sent += 1;
  }
  return sent;
}

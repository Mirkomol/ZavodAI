import { eq, inArray, lte, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import type { ReportKind } from "@/modules/ai/schema";
import { type NotificationKind, retryDelayMinutes } from "@/modules/notifications/domain/kinds";
import { renderNotification } from "@/modules/notifications/render";
import { notifications, telegramLinks } from "@/modules/notifications/schema";
import { findLinkedUser, type LinkedUser, unlinkChat } from "./links";
import { composeReport } from "./report";

export type SendResult = "sent" | "blocked" | "failed";
export interface Outgoing {
  text: string;
  /** PNG. Bölsa matn rasm ostiga yoziladi. */
  photo?: Uint8Array;
}
export type SendMessage = (chatId: string, message: Outgoing) => Promise<SendResult>;

const BATCH = 20;
/** Jarayon yuborish örtasida töxtasa, xabar shu vaqtdan keyin yana navbatga qaytadi. */
const CLAIM_MINUTES = 2;

const REPORTS: Partial<Record<NotificationKind, ReportKind>> = {
  reportDaily: "daily",
  reportWeekly: "weekly",
};

interface DispatchOptions {
  appUrl: string;
  timeZone: string;
}

/** Hisobot dashboard rasmi bilan ketadi. Rasm chiqmasa ham xabarning özi yetib boradi. */
async function compose(
  db: Database,
  row: typeof notifications.$inferSelect,
  { actor, locale }: LinkedUser,
  { appUrl, timeZone }: DispatchOptions,
): Promise<Outgoing> {
  const kind = REPORTS[row.kind];
  if (kind) {
    try {
      return await composeReport({ db, actor }, { kind, locale, timeZone });
    } catch (error) {
      console.error("Hisobot rasmi chiqmadi:", error instanceof Error ? error.message : "nomalum");
    }
  }
  return { text: `${renderNotification(locale, row.kind, row.params)}\n${appUrl}${row.href}` };
}

/**
 * Navbatdagi xabarlarni yuboradi va yuborilgan sonini qaytaradi. Avval band qilinadi, keyin
 * yuboriladi: tarmoq kutilayotganda bazada tranzaksiya ochiq turmaydi.
 */
export async function dispatchTelegram(
  db: Database,
  send: SendMessage,
  options: DispatchOptions,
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
    const [link] = await db
      .select({ chatId: telegramLinks.chatId })
      .from(telegramLinks)
      .where(eq(telegramLinks.userId, row.userId));
    const user = link ? await findLinkedUser(db, link.chatId) : null;
    let result: SendResult = "blocked";
    if (link && user) {
      result = await send(link.chatId, await compose(db, row, user, options));
      if (result === "blocked") await unlinkChat(db, link.chatId);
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

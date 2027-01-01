import { and, count, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import { z } from "zod";
import type { Executor } from "@/db/client";
import type { Ctx } from "@/modules/identity/context";
import { type Permission, rolesWith } from "@/modules/identity/roles";
import { users } from "@/modules/identity/schema";
import type { NotificationKind, NotificationParams } from "./domain/kinds";
import { notifications, telegramLinks } from "./schema";

interface NewNotification {
  kind: NotificationKind;
  href: string;
  params: NotificationParams;
  dedupeKey?: string;
}

interface Recipients {
  /** Shu ruxsatlardan biri bor hamma faol xodim. */
  permissions?: Permission[];
  userIds?: string[];
  /** Amalni qilgan odamga özi haqida xabar kerak emas. */
  except?: string;
}

/**
 * Özgarish bilan bitta tranzaksiyada yoziladi: zayavka ötdi, xabar yöq holati bölmaydi.
 * Telegramga bu yerda yuborilmaydi, faqat navbatga qöyiladi (qarang: telegram/outbox.ts).
 */
export async function notify(
  db: Executor,
  recipients: Recipients,
  notification: NewNotification,
): Promise<void> {
  const roles = (recipients.permissions ?? []).flatMap(rolesWith);
  const people = await db
    .select({
      id: users.id,
      role: users.role,
      chatId: telegramLinks.chatId,
    })
    .from(users)
    .leftJoin(telegramLinks, eq(telegramLinks.userId, users.id))
    .where(
      and(eq(users.active, true), recipients.except ? ne(users.id, recipients.except) : undefined),
    );
  const targets = people.filter(
    (person) => roles.includes(person.role) || recipients.userIds?.includes(person.id),
  );
  if (targets.length === 0) return;
  await db
    .insert(notifications)
    .values(
      targets.map((person) => ({
        ...notification,
        userId: person.id,
        telegramNextAt: person.chatId ? new Date() : null,
      })),
    )
    .onConflictDoNothing();
}

/** Masala hal bölgach, hammaning eskirgan xabari öqilgan böladi va Telegram navbatidan chiqadi. */
export async function resolveNotifications(
  db: Executor,
  href: string,
  kinds: NotificationKind[],
): Promise<void> {
  await db
    .update(notifications)
    .set({ readAt: new Date(), telegramNextAt: null })
    .where(
      and(
        eq(notifications.href, href),
        inArray(notifications.kind, kinds),
        isNull(notifications.readAt),
      ),
    );
}

/** Avval öqilmaganlar, keyin öqilganlar; har guruhda yangisi tepada. */
export async function listNotifications(ctx: Ctx, limit = 50) {
  return ctx.db
    .select({
      id: notifications.id,
      kind: notifications.kind,
      href: notifications.href,
      params: notifications.params,
      createdAt: notifications.createdAt,
      readAt: notifications.readAt,
    })
    .from(notifications)
    .where(eq(notifications.userId, ctx.actor.id))
    .orderBy(
      desc(isNull(notifications.readAt)),
      desc(notifications.createdAt),
      desc(notifications.id),
    )
    .limit(limit);
}

export async function countUnread(ctx: Ctx): Promise<number> {
  const [row] = await ctx.db
    .select({ total: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, ctx.actor.id), isNull(notifications.readAt)));
  return row?.total ?? 0;
}

const own = (ctx: Ctx, id: string) =>
  and(eq(notifications.id, id), eq(notifications.userId, ctx.actor.id));

/** Xabarni öqilgan qiladi va olib boradigan sahifasini qaytaradi. */
export async function openNotification(ctx: Ctx, rawId: string): Promise<string | null> {
  const id = z.uuid().parse(rawId);
  const [row] = await ctx.db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(own(ctx, id))
    .returning({ href: notifications.href });
  return row?.href ?? null;
}

export async function markAllRead(ctx: Ctx): Promise<void> {
  await ctx.db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, ctx.actor.id), isNull(notifications.readAt)));
}

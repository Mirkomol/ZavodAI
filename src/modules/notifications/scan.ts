import { createHash } from "node:crypto";
import type { Executor } from "@/db/client";
import { todayIn } from "@/lib/dates";
import { deliveryHref, listOpenDeliveries } from "@/modules/deliveries/service";
import type { Ctx } from "@/modules/identity/context";
import { stagePermission, stageWait } from "@/modules/requisitions/domain/workflow";
import {
  listReplenishment,
  listRequisitions,
  requisitionHref,
} from "@/modules/requisitions/service";
import { getSettings } from "@/modules/settings/service";
import { lateReminderKey } from "./domain/kinds";
import { notify } from "./service";

/** Fon ishi nomidan faqat öqiydi, shuning uchun bazada bunday xodim kerak emas. */
const systemCtx = (db: Executor): Ctx => ({
  db,
  actor: { id: "system", name: "ZavodAI", role: "admin" },
});

/**
 * Muddat va tiqilishlarni tekshiradi. Istalgancha qayta chaqirish mumkin:
 * har bir voqea uchun kalit bor, ayni xabar ikkinchi marta chiqmaydi.
 */
export async function scanDeadlines(db: Executor, timeZone: string): Promise<void> {
  const ctx = systemCtx(db);
  const today = todayIn(timeZone);
  const { stuckDays } = await getSettings(ctx);

  for (const row of await listOpenDeliveries(ctx, timeZone)) {
    const { tone, daysLeft } = row.deadline;
    if (tone === "ok") continue;
    const href = deliveryHref(row.id);
    const params = { number: row.number, supplier: row.supplierName };
    if (tone === "late") {
      await notify(
        db,
        { permissions: ["deliveries.track", "requisitions.approveDirector", "orders.manage"] },
        {
          kind: "deliveryLate",
          href,
          params: { ...params, days: -daysLeft },
          dedupeKey: lateReminderKey(row.id, -daysLeft),
        },
      );
    } else {
      await notify(
        db,
        { permissions: ["deliveries.track"] },
        {
          kind: "deliveryWarn",
          href,
          params: { ...params, days: daysLeft },
          dedupeKey: `warn:${row.id}`,
        },
      );
    }
  }

  for (const row of await listRequisitions(ctx)) {
    const permission = stagePermission(row.stage);
    const entered = todayIn(timeZone, row.stageEnteredAt);
    const { days, stuck } = stageWait(row.stage, entered, today, stuckDays);
    if (!stuck || !permission) continue;
    await notify(
      db,
      { permissions: [permission, "requisitions.approveDirector"] },
      {
        kind: "requisitionStuck",
        href: requisitionHref(row.id),
        params: { number: row.number, stage: row.stage, days },
        dedupeKey: `stuck:${row.id}:${row.stageEnteredAt.toISOString()}`,
      },
    );
  }

  const low = await listReplenishment(ctx);
  if (low.length > 0) {
    const codes = low.map((row) => row.code).join();
    await notify(
      db,
      { permissions: ["requisitions.create"] },
      {
        kind: "stockLow",
        href: "/items?problems=1",
        params: { count: low.length },
        // Röyxatga yangi detal qöshilsa yangi xabar chiqadi, özgarmasa har kuni takrorlanmaydi.
        dedupeKey: `stock:${createHash("sha256").update(codes).digest("hex")}`,
      },
    );
  }
}

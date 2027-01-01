import { desc, eq } from "drizzle-orm";
import type { Executor } from "@/db/client";
import { todayIn } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { type Ctx, requirePermission, systemCtx } from "@/modules/identity/context";
import type { NotificationKind } from "@/modules/notifications/domain/kinds";
import { notify } from "@/modules/notifications/service";
import { collectFacts } from "./facts";
import { chargeUsage, writeReportNote } from "./notes";
import type { Model } from "./provider";
import { aiReports, type ReportKind } from "./schema";

export const ANALYST_HREF = "/analyst";

const NOTICE: Record<ReportKind, NotificationKind> = {
  daily: "reportDaily",
  weekly: "reportWeekly",
};

/**
 * Hisobotni yozadi. AI javob bermasa ham hisobot chiqadi: raqamlar tayyor, faqat izoh bölmaydi.
 * Modelga sörov tranzaksiyadan tashqarida: sekin javob bazani band qilib turmaydi.
 */
async function buildReport(ctx: Ctx, model: Model | null, kind: ReportKind, timeZone: string) {
  const { facts, links } = await collectFacts(ctx, timeZone, kind);
  let failure: AppError | null = null;
  const note = model
    ? await writeReportNote(model, facts).catch((error: unknown) => {
        if (!(error instanceof AppError)) throw error;
        failure = error;
        return null;
      })
    : null;
  return {
    values: { kind, day: facts.today, facts, links, note },
    failure: failure as AppError | null,
  };
}

/** Jadval böyicha. Bir kunga bitta hisobot: qayta ishga tushsa ikkinchi xabar ketmaydi. */
export async function publishReport(
  db: Executor,
  model: Model | null,
  kind: ReportKind,
  timeZone: string,
): Promise<void> {
  const ctx = systemCtx(db);
  // Bugungisi bor bölsa (qayta ishga tushish) tekin limitni qayta sarflamaymiz.
  const ready = (await getLatestReport(ctx, kind))?.day === todayIn(timeZone);
  const { values } = await buildReport(ctx, ready ? null : model, kind, timeZone);
  const { lateDeliveries, stuckRequisitions, ordersAtRisk } = values.facts.totals;
  await db.transaction(async (tx) => {
    await tx
      .insert(aiReports)
      .values(values)
      .onConflictDoNothing({ target: [aiReports.kind, aiReports.day] });
    await notify(
      tx,
      { permissions: ["requisitions.approveDirector"] },
      {
        kind: NOTICE[kind],
        href: `${ANALYST_HREF}?kind=${kind}`,
        params: { late: lateDeliveries, stuck: stuckRequisitions, risk: ordersAtRisk },
        dedupeKey: `report:${kind}:${values.day}`,
      },
    );
  });
}

/** Xodim sörovi bilan: bugungi hisobot yangi raqamlar bilan almashtiriladi. */
export async function refreshReport(
  ctx: Ctx,
  model: Model | null,
  kind: ReportKind,
  timeZone: string,
): Promise<void> {
  requirePermission(ctx, "analytics.view");
  if (model) await chargeUsage(ctx);
  const { values, failure } = await buildReport(ctx, model, kind, timeZone);
  const { facts, links, note } = values;
  if (failure) {
    // AI vaqtincha javob bermasa, bugungi tayyor xulosani bösh hisobot bilan almashtirmaymiz.
    const current = await getLatestReport(ctx, kind);
    if (current?.note && current.day === values.day) throw failure;
  }
  await ctx.db
    .insert(aiReports)
    .values(values)
    .onConflictDoUpdate({
      target: [aiReports.kind, aiReports.day],
      set: { facts, links, note, updatedAt: new Date() },
    });
  if (failure) throw failure;
}

export async function getLatestReport(ctx: Ctx, kind: ReportKind) {
  requirePermission(ctx, "analytics.view");
  const [row] = await ctx.db
    .select()
    .from(aiReports)
    .where(eq(aiReports.kind, kind))
    .orderBy(desc(aiReports.day))
    .limit(1);
  return row ?? null;
}

export type Report = NonNullable<Awaited<ReturnType<typeof getLatestReport>>>;

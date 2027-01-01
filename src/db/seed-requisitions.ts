import { eq, sql } from "drizzle-orm";
import { addDays, todayIn } from "@/lib/dates";
import {
  getDelivery,
  listOpenDeliveries,
  receiveDelivery,
  setDeliveryStage,
} from "@/modules/deliveries/service";
import type { Ctx } from "@/modules/identity/context";
import type { Role } from "@/modules/identity/roles";
import { listStock } from "@/modules/inventory/service";
import { WORK_STAGES, type WorkStage } from "@/modules/requisitions/domain/workflow";
import { drawings, requisitions } from "@/modules/requisitions/schema";
import {
  addLine,
  advance,
  createManual,
  getRequisition,
  saveLines,
} from "@/modules/requisitions/service";
import { listSuppliers } from "@/modules/suppliers/service";
import { DEMO_REQUISITIONS } from "./demo-data";

const OWNER: Record<WorkStage, Role> = {
  draft: "planner",
  director: "director",
  engineer: "engineer",
  procurement: "procurement",
  finance: "finance",
};

/** Zayavkalarni haqiqiy servislar orqali yuritadi: namuna ma'lumot ham hamma qoidadan ötadi. */
export async function seedRequisitions(as: (role: Role) => Ctx, timeZone: string) {
  const today = todayIn(timeZone);
  const itemByCode = new Map((await listStock(as("planner"))).map((row) => [row.code, row.id]));
  const leadTimes = new Map(
    (await listSuppliers(as("procurement"))).map((row) => [row.id, row.leadTimeDays]),
  );

  for (const demo of DEMO_REQUISITIONS) {
    const id = await createManual(as("planner"), { note: demo.note });
    const load = () => getRequisition(as("finance"), id);
    for (const [code, quantity] of demo.lines) {
      const { version } = await load();
      await addLine(as("planner"), { id, version, itemId: itemByCode.get(code) ?? "", quantity });
    }

    for (const stage of WORK_STAGES) {
      if (stage === demo.stopAt) break;
      if (stage === "engineer") await addDemoDrawings(as("engineer"), await load());
      if (stage === "procurement") {
        const { version, lines } = await load();
        await saveLines(as("procurement"), {
          id,
          version,
          lines: lines.map((line) => {
            const quote = demo.lines.find(([code]) => code === line.code);
            const supplierId = line.defaultSupplierId ?? "";
            return {
              lineId: line.id,
              quote: {
                supplierId,
                unitPrice: quote?.[2] ?? 0,
                currency: quote?.[3] ?? "USD",
                leadTimeDays: leadTimes.get(supplierId) ?? 15,
              },
            };
          }),
        });
      }
      const { version } = await load();
      const paidOn = stage === "finance" ? addDays(today, -(demo.paidDaysAgo ?? 0)) : undefined;
      await advance(as(OWNER[stage]), { id, version, paidOn }, timeZone);
    }

    if (demo.waitingDays) await backdate(as("admin"), id, demo.waitingDays);
    if (demo.transport) await moveDeliveries(as, id, demo.transport, demo.receivedShare, timeZone);
  }
}

async function addDemoDrawings(
  ctx: Ctx,
  requisition: { lines: { id: string; needsDrawing: boolean }[] },
) {
  // Namuna chizmaning fayli yöq, faqat yozuvi bor: diskka hech narsa yozilmaydi.
  for (const line of requisition.lines.filter((item) => item.needsDrawing)) {
    await ctx.db.insert(drawings).values({
      lineId: line.id,
      fileName: "namuna-chizma.pdf",
      size: 0,
      storageKey: crypto.randomUUID(),
      uploadedBy: ctx.actor.id,
    });
  }
}

const backdate = (ctx: Ctx, id: string, days: number) =>
  ctx.db
    .update(requisitions)
    .set({ stageEnteredAt: sql`now() - make_interval(days => ${days})` })
    .where(eq(requisitions.id, id));

async function moveDeliveries(
  as: (role: Role) => Ctx,
  requisitionId: string,
  stage: "transit" | "customs" | "arrived",
  receivedShare: number | undefined,
  timeZone: string,
) {
  const open = await listOpenDeliveries(as("warehouse"), timeZone);
  for (const { id, version } of open.filter((row) => row.requisitionId === requisitionId)) {
    await setDeliveryStage(as("procurement"), { id, version, stage, date: todayIn(timeZone) });
    if (!receivedShare) continue;
    const delivery = await getDelivery(as("warehouse"), id, timeZone);
    const lines = delivery.lines.map((line) => ({
      lineId: line.id,
      quantity: Math.floor(line.quantity * receivedShare),
    }));
    await receiveDelivery(as("warehouse"), { id, version: delivery.version, lines }, timeZone);
  }
}

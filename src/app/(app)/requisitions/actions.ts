"use server";

import { getLocale } from "next-intl/server";
import { toLocale } from "@/i18n/locales";
import { type ActionState, runAction, runAndOpen } from "@/lib/action";
import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { explainRequisition } from "@/modules/ai/notes";
import { getModel } from "@/modules/ai/provider";
import { reviewRequisition } from "@/modules/analytics/requisition-check";
import {
  addDrawing,
  addLine,
  addLineInput,
  advance,
  advanceInput,
  cancelInput,
  cancelRequisition,
  createFromOrder,
  createManual,
  createReplenishment,
  getRequisition,
  lineInput,
  MAX_DRAWING_BYTES,
  manualInput,
  removeLine,
  returnInput,
  returnToStage,
  saveLines,
  saveLinesInput,
} from "@/modules/requisitions/service";

const path = (id: string) => `/requisitions/${id}`;

export async function createFromOrderAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAndOpen((ctx) => createFromOrder(ctx, String(form.get("orderId"))), path);
}

export async function createReplenishmentAction(): Promise<ActionState> {
  return runAndOpen((ctx) => createReplenishment(ctx), path);
}

export async function createManualAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAndOpen((ctx) => createManual(ctx, manualInput.parse(Object.fromEntries(form))), path);
}

export async function addLineAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) => addLine(ctx, addLineInput.parse(Object.fromEntries(form))));
}

export async function removeLineAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) => removeLine(ctx, lineInput.parse(Object.fromEntries(form))));
}

/** Maydonlar `quantity.<qator>` körinishida keladi. Narxi bösh qator hozircha saqlanmaydi. */
export async function saveLinesAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) => {
    const lines = form.getAll("lineId").map((value) => {
      const lineId = String(value);
      const read = (name: string) => form.get(`${name}.${lineId}`) ?? undefined;
      const hasQuote = Boolean(read("supplierId") && read("unitPrice") && read("leadTimeDays"));
      return {
        lineId,
        quantity: read("quantity"),
        quote: hasQuote
          ? {
              supplierId: read("supplierId"),
              unitPrice: read("unitPrice"),
              currency: read("currency"),
              leadTimeDays: read("leadTimeDays"),
            }
          : undefined,
      };
    });
    return saveLines(
      ctx,
      saveLinesInput.parse({ id: form.get("id"), version: form.get("version"), lines }),
    );
  });
}

export async function addDrawingAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async (ctx) => {
    const file = form.get("file");
    if (!(file instanceof File) || file.size > MAX_DRAWING_BYTES) throw new AppError("badFile");
    const target = lineInput.parse({
      id: form.get("id"),
      version: form.get("version"),
      lineId: form.get("lineId"),
    });
    await addDrawing(ctx, target, { name: file.name, content: await file.bytes() });
  });
}

export async function advanceAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) =>
    advance(ctx, advanceInput.parse(Object.fromEntries(form)), env().APP_TIMEZONE),
  );
}

export async function returnAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) => returnToStage(ctx, returnInput.parse(Object.fromEntries(form))));
}

export async function cancelAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) => cancelRequisition(ctx, cancelInput.parse(Object.fromEntries(form))));
}

/** Topilgan xatolar bazadan qayta hisoblanadi: brauzerdan kelgan matn AI'ga yuborilmaydi. */
export async function explainAction(_: ActionState, form: FormData): Promise<ActionState> {
  const locale = toLocale(await getLocale());
  return runAction(async (ctx) => {
    const requisition = await getRequisition(ctx, String(form.get("id")));
    const findings = await reviewRequisition(ctx, requisition, env().APP_TIMEZONE);
    await explainRequisition(ctx, getModel(), requisition, findings, locale);
  });
}

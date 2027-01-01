"use server";

import { redirect } from "next/navigation";
import { type ActionState, runAction, runAndOpen } from "@/lib/action";
import { AppError } from "@/lib/errors";
import type { Side } from "@/modules/excel/domain/merge";
import {
  applyImport,
  createImport,
  discardImport,
  importHref,
  saveMapping,
} from "@/modules/excel/service";
import { MAX_WORKBOOK_BYTES } from "@/modules/excel/workbook";

export async function uploadAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAndOpen(async (ctx) => {
    const file = form.get("file");
    if (!(file instanceof File) || file.size > MAX_WORKBOOK_BYTES)
      throw new AppError("badWorkbook");
    const content = new Uint8Array(await file.arrayBuffer());
    return createImport(ctx, { name: file.name, content });
  }, importHref);
}

/** Ustunlar `column.<maydon>` körinishida keladi, bösh qiymat "ishlatilmaydi" degani. */
export async function saveMappingAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) => {
    const columns = Object.fromEntries(
      [...form].flatMap(([name, value]) =>
        name.startsWith("column.") && value !== ""
          ? [[name.slice("column.".length), Number(value)]]
          : [],
      ),
    );
    return saveMapping(ctx, {
      id: String(form.get("id")),
      kind: form.get("kind") as never,
      entityId: form.get("entityId")?.toString(),
      sheet: String(form.get("sheet")),
      headerRow: String(form.get("headerRow")),
      columns,
    });
  });
}

export async function applyImportAction(_: ActionState, form: FormData): Promise<ActionState> {
  const conflicts = new Map<string, Side>();
  for (const [name, value] of form) {
    if (name.startsWith("conflict|") && (value === "file" || value === "system")) {
      conflicts.set(name, value);
    }
  }
  return runAndOpen(
    (ctx) =>
      applyImport(ctx, {
        id: String(form.get("id")),
        fingerprint: String(form.get("fingerprint")),
        accepted: new Set(form.getAll("accept").map(String)),
        conflicts,
      }),
    (href) => href,
  );
}

export async function discardImportAction(_: ActionState, form: FormData): Promise<ActionState> {
  const state = await runAction((ctx) => discardImport(ctx, String(form.get("id"))));
  if (state.status === "ok") redirect("/excel");
  return state;
}

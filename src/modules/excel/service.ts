import { createHash } from "node:crypto";
import { and, desc, eq, isNotNull, lt, ne, notInArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Executor } from "@/db/client";
import type { Locale } from "@/i18n/locales";
import { AppError } from "@/lib/errors";
import { isSerializationFailure } from "@/lib/pg-errors";
import { recordAudit } from "@/modules/audit/service";
import type { Unit } from "@/modules/catalog/units";
import { type Ctx, requirePermission } from "@/modules/identity/context";
import { can } from "@/modules/identity/roles";
import { translatorFor } from "@/modules/notifications/render";
import {
  type ColumnMap,
  findHeaderRow,
  guessColumns,
  headerSignature,
  type Sheet,
} from "./domain/columns";
import {
  type ExcelKind,
  FOREIGN_FIELDS,
  FOREIGN_KINDS,
  type ForeignKind,
  IMPORT_PERMISSION,
} from "./domain/kinds";
import {
  acceptPlan,
  type Decisions,
  type FileRow,
  type ImportPlan,
  planImport,
} from "./domain/merge";
import { type CellValue, type Field, isBlank, type RowValues } from "./domain/values";
import { excelExports, excelImports, excelMappings, type ImportMapping } from "./schema";
import { openTarget, type Target } from "./targets";
import { type OutputColumn, readWorkbook, writeWorkbook } from "./workbook";

/* ------------------------------- Chiqarish ------------------------------- */

const WIDTHS: Record<string, number> = { name: 38, supplier: 28, category: 20 };

/** Ichki qiymatni xodim öqiydigan yozuvga aylantiradi: pcs → dona, true → ha. */
export function displayValue(
  locale: Locale,
  field: { key: string; kind?: Field["kind"] },
  value: CellValue,
): CellValue {
  const t = translatorFor(locale);
  if (value === null) return null;
  if (field.key === "unit") return t(`units.${value as Unit}`);
  if (field.kind === "flag") return t(value ? "common.yes" : "common.no");
  return value;
}

export async function exportWorkbook(
  ctx: Ctx,
  kind: Exclude<ExcelKind, "newRequisition">,
  entityId: string | null,
  locale: Locale,
) {
  const target = await openTarget(ctx, kind, entityId);
  const t = translatorFor(locale);
  const label = (key: string) => t(`excel.fields.${key}` as "excel.fields.code");
  const headers = Object.fromEntries(
    ["code", ...target.fields.map(({ key }) => key)].map((key) => [key, label(key)]),
  );
  const [saved] = await ctx.db
    .insert(excelExports)
    .values({
      kind,
      entityId,
      headers,
      rows: Object.fromEntries(target.current),
      createdBy: ctx.actor.id,
    })
    .returning({ id: excelExports.id });
  if (!saved) throw new AppError("unexpected");

  const column = (key: string, extra: Partial<OutputColumn> = {}): OutputColumn => ({
    label: label(key),
    width: WIDTHS[key] ?? 16,
    editable: false,
    ...extra,
  });
  const options = (field: Field) => {
    if (field.kind === "flag") return [t("common.yes"), t("common.no")];
    const values = [...new Set(field.choices?.values() ?? [])];
    return values.map((value) => String(displayValue(locale, field, value)));
  };
  const canChange = target.fields.some((field) => field.editable);
  const content = await writeWorkbook({
    exportId: saved.id,
    title: kind === "items" || kind === "stock" ? t(`excel.kinds.${kind}`) : target.title,
    allowAdd: target.allowAdd && canChange,
    columns: [
      column("code"),
      ...target.info.map(({ key }) => column(key)),
      ...target.fields.map((field) =>
        column(field.key, {
          editable: field.editable,
          options: options(field),
        }),
      ),
    ],
    rows: [...target.current].map(([code, values]) => [
      code,
      ...target.info.map(({ key, values: info }) =>
        displayValue(locale, { key }, info.get(code) ?? null),
      ),
      ...target.fields.map((field) => displayValue(locale, field, values[field.key] ?? null)),
    ]),
  });
  return { fileName: `${target.title}.xlsx`, content };
}

/* -------------------------------- Yuklash -------------------------------- */

/** Öz eksportimizning ustunlari nomi böyicha topiladi: tartibi özgargan bölsa ham ishlaydi. */
function findExportedColumns(sheets: Sheet[], headers: Record<string, string>) {
  for (const [sheet, { rows }] of sheets.entries()) {
    for (const [headerRow, row] of rows.slice(0, 10).entries()) {
      const columns: ColumnMap = {};
      for (const [key, label] of Object.entries(headers)) {
        const index = row.indexOf(label);
        if (index >= 0) columns[key] = index;
      }
      if ("code" in columns && Object.keys(columns).length > 1) {
        return { sheet, headerRow, columns } satisfies ImportMapping;
      }
    }
  }
  return null;
}

export interface UploadedWorkbook {
  name: string;
  content: Uint8Array;
}

/** Faylni qabul qiladi. Hech narsa özgarmaydi: avval moslash yoki körib chiqish kerak. */
export async function createImport(ctx: Ctx, file: UploadedWorkbook): Promise<string> {
  const fileName = file.name.replace(/[\p{Cc}/\\]/gu, "_").slice(-200) || "fayl.xlsx";
  const { exportId, sheets } = await readWorkbook(file.content);
  const validId = z.uuid().safeParse(exportId);
  const [source] = validId.success
    ? await ctx.db.select().from(excelExports).where(eq(excelExports.id, validId.data))
    : [];
  const mapping = source ? findExportedColumns(sheets, source.headers) : null;
  const known = source && mapping;
  if (!known && foreignKinds(ctx).length === 0) throw new AppError("forbidden");
  const [row] = await ctx.db
    .insert(excelImports)
    .values({
      fileName,
      sheets,
      createdBy: ctx.actor.id,
      ...(known
        ? {
            status: "review" as const,
            kind: source.kind,
            entityId: source.entityId,
            exportId: source.id,
            mapping,
          }
        : { status: "mapping" as const }),
    })
    .returning({ id: excelImports.id });
  if (!row) throw new AppError("unexpected");
  return row.id;
}

export const importHref = (id: string) => `/excel/${id}`;

/** Import faqat yuklagan xodimga körinadi: faylda narx yoki boshqa bölim ma'lumoti bölishi mumkin. */
async function loadImport(ctx: Ctx, id: string, lock = false) {
  const query = ctx.db
    .select()
    .from(excelImports)
    .where(and(eq(excelImports.id, z.uuid().parse(id)), eq(excelImports.createdBy, ctx.actor.id)));
  const [row] = lock ? await query.for("update") : await query;
  if (!row) throw new AppError("notFound");
  return row;
}

export async function getImport(ctx: Ctx, id: string) {
  const { sheets: _sheets, ...row } = await loadImport(ctx, id);
  return row;
}

export async function listImports(ctx: Ctx) {
  return ctx.db
    .select({
      id: excelImports.id,
      status: excelImports.status,
      fileName: excelImports.fileName,
      kind: excelImports.kind,
      createdAt: excelImports.createdAt,
    })
    .from(excelImports)
    .where(eq(excelImports.createdBy, ctx.actor.id))
    .orderBy(desc(excelImports.createdAt))
    .limit(20);
}

export async function discardImport(ctx: Ctx, id: string): Promise<void> {
  await ctx.db
    .delete(excelImports)
    .where(
      and(
        eq(excelImports.id, z.uuid().parse(id)),
        eq(excelImports.createdBy, ctx.actor.id),
        ne(excelImports.status, "applied"),
      ),
    );
}

/* ---------------------------- Ustun moslash ---------------------------- */

export const foreignKinds = (ctx: Ctx): ForeignKind[] =>
  FOREIGN_KINDS.filter((kind) => can(ctx.actor.role, IMPORT_PERMISSION[kind]));

export const mappingFields = (kind: ForeignKind) => [
  { key: "code", required: true },
  ...FOREIGN_FIELDS[kind],
];

export interface MappingChoice {
  sheet?: number;
  headerRow?: number;
  kind?: string;
}

/** Moslash oynasi uchun: varaqlar, sarlavha, namuna qatorlar va taxmin qilingan ustunlar. */
export async function describeMapping(ctx: Ctx, id: string, choice: MappingChoice) {
  const row = await loadImport(ctx, id);
  const kinds = foreignKinds(ctx);
  const kind = kinds.find((item) => item === choice.kind) ?? kinds[0];
  if (!kind) throw new AppError("forbidden");
  const sheetIndex = choice.sheet !== undefined && row.sheets[choice.sheet] ? choice.sheet : 0;
  const sheet = row.sheets[sheetIndex];
  if (!sheet) throw new AppError("badWorkbook");
  const headerRow =
    choice.headerRow !== undefined && sheet.rows[choice.headerRow]
      ? choice.headerRow
      : findHeaderRow(sheet);
  const headers = sheet.rows[headerRow] ?? [];
  const [saved] = await ctx.db
    .select({ columns: excelMappings.columns })
    .from(excelMappings)
    .where(
      and(eq(excelMappings.kind, kind), eq(excelMappings.signature, headerSignature(headers))),
    );
  const fields = mappingFields(kind);
  return {
    fileName: row.fileName,
    status: row.status,
    kinds,
    kind,
    sheets: row.sheets.map(({ name }) => name),
    sheet: sheetIndex,
    headerRow,
    headers,
    sample: sheet.rows.slice(headerRow + 1, headerRow + 6),
    fields,
    columns:
      saved?.columns ??
      guessColumns(
        headers,
        fields.map(({ key }) => key),
      ),
    remembered: Boolean(saved),
  };
}

export const mappingInput = z.object({
  id: z.uuid(),
  kind: z.enum(FOREIGN_KINDS),
  entityId: z
    .union([z.literal(""), z.uuid()])
    .nullish()
    .transform((value) => value || null),
  sheet: z.coerce.number().int().min(0),
  headerRow: z.coerce.number().int().min(0),
  columns: z.record(z.string(), z.number().int().min(0).max(100)),
});

export async function saveMapping(ctx: Ctx, raw: z.input<typeof mappingInput>): Promise<void> {
  const input = mappingInput.parse(raw);
  requirePermission(ctx, IMPORT_PERMISSION[input.kind]);
  const fields = mappingFields(input.kind);
  const columns = Object.fromEntries(
    Object.entries(input.columns).filter(([key]) => fields.some((field) => field.key === key)),
  );
  const missing = fields.some(({ key, required }) => required && !(key in columns));
  const used = Object.values(columns);
  if (missing || used.length < 2) throw new AppError("columnsMissing");
  if (new Set(used).size !== used.length) throw new AppError("columnsRepeated");
  if (input.kind === "bom" && !input.entityId) throw new AppError("invalidInput");

  await ctx.db.transaction(async (tx) => {
    const row = await loadImport({ ...ctx, db: tx }, input.id, true);
    if (row.status === "applied") throw new AppError("conflict");
    const headers = row.sheets[input.sheet]?.rows[input.headerRow];
    if (!headers) throw new AppError("invalidInput");
    await tx
      .update(excelImports)
      .set({
        status: "review",
        kind: input.kind,
        entityId: input.kind === "bom" ? input.entityId : null,
        exportId: null,
        mapping: { sheet: input.sheet, headerRow: input.headerRow, columns },
      })
      .where(eq(excelImports.id, row.id));
    await tx
      .insert(excelMappings)
      .values({ kind: input.kind, signature: headerSignature(headers), columns })
      .onConflictDoUpdate({
        target: [excelMappings.kind, excelMappings.signature],
        set: { columns },
      });
  });
}

/* ------------------------- Körib chiqish va qöllash ------------------------- */

type ImportRow = Awaited<ReturnType<typeof loadImport>>;

function fileRows(row: ImportRow): FileRow[] {
  const { mapping } = row;
  const sheet = mapping && row.sheets[mapping.sheet];
  if (!sheet) throw new AppError("badWorkbook");
  const { code: codeColumn, ...rest } = mapping.columns;
  return sheet.rows.slice(mapping.headerRow + 1).map((cells, index) => ({
    row: mapping.headerRow + index + 2,
    code: codeColumn === undefined ? null : (cells[codeColumn] ?? null),
    cells: Object.fromEntries(
      Object.entries(rest).map(([key, column]) => [key, cells[column] ?? null]),
    ),
  }));
}

/** Begona faylda jadval orasidagi izoh va imzo qatorlari: kodi ham, soni ham yöq. */
const isTableRow = (row: FileRow) =>
  !isBlank(row.code) || Object.values(row.cells).some((cell) => typeof cell === "number");

async function comparePlan(
  ctx: Ctx,
  row: ImportRow,
): Promise<{ target: Target; plan: ImportPlan }> {
  if (!row.kind || !row.mapping) throw new AppError("conflict");
  const target = await openTarget(ctx, row.kind, row.entityId);
  if (!target.fields.some((field) => field.editable)) throw new AppError("excelNotEditable");
  let base: Map<string, RowValues> | null = null;
  if (row.exportId) {
    const [source] = await ctx.db
      .select({ rows: excelExports.rows })
      .from(excelExports)
      .where(eq(excelExports.id, row.exportId));
    base = source ? new Map(Object.entries(source.rows)) : null;
  }
  const file = base ? fileRows(row) : fileRows(row).filter(isTableRow);
  const plan = planImport({ ...target, base, file });
  return { target, plan };
}

/** Xodim körgan röyxat bilan qöllanadigan röyxat bir xilligini tekshirish uchun. */
const fingerprint = (plan: ImportPlan) =>
  createHash("sha256").update(JSON.stringify(plan)).digest("hex");

export async function reviewImport(ctx: Ctx, id: string) {
  const row = await loadImport(ctx, id);
  const { target, plan } = await comparePlan(ctx, row);
  return {
    plan,
    fingerprint: fingerprint(plan),
    title: target.title,
    itemNames: target.itemNames,
    fields: target.fields,
  };
}

export type ImportReview = Awaited<ReturnType<typeof reviewImport>>;

export interface ApplyInput extends Decisions {
  id: string;
  fingerprint: string;
}

/**
 * Tanlangan özgarishlarni bitta tranzaksiyada yozadi: bitta qator ham ötmasa, hech biri yozilmaydi.
 * Röyxat ochilgandan keyin tizimda nimadir özgargan bölsa, qayta körib chiqish söraladi.
 */
export async function applyImport(ctx: Ctx, input: ApplyInput): Promise<string> {
  const afterCommit: (() => Promise<void>)[] = [];
  const write = ctx.db.transaction(
    async (tx) => {
      const txCtx: Ctx = { ...ctx, db: tx, afterCommit: (work) => afterCommit.push(work) };
      const row = await loadImport(txCtx, input.id, true);
      if (row.status !== "review") throw new AppError("conflict");
      const { target, plan } = await comparePlan(txCtx, row);
      if (fingerprint(plan) !== input.fingerprint) throw new AppError("conflict");
      const accepted = acceptPlan(plan, input);
      if (!accepted) throw new AppError("decisionMissing");
      const total = accepted.changes.size + accepted.added.size + accepted.removed.length;
      if (total === 0) throw new AppError("nothingSelected");

      const resultHref = await target.apply(txCtx, accepted, row.fileName);
      await tx
        .update(excelImports)
        .set({ status: "applied", resultHref })
        .where(eq(excelImports.id, row.id));
      await recordAudit(txCtx, {
        action: "excel.imported",
        entity: "excelImport",
        entityId: row.id,
        details: {
          kind: row.kind,
          file: row.fileName,
          changed: accepted.changes.size,
          added: accepted.added.size,
          removed: accepted.removed.length,
        },
      });
      return resultHref;
    },
    { isolationLevel: "repeatable read" },
  );
  const href = await write.catch((error: unknown) => {
    throw isSerializationFailure(error) ? new AppError("conflict") : error;
  });
  await Promise.all(afterCommit.map((work) => work()));
  return href;
}

const KEEP_IMPORT_DAYS = 30;
const KEEP_EXPORT_DAYS = 180;

/** Eski fayl nusxalari bazada yiğilib qolmasligi uchun fon jarayoni har kuni chaqiradi. */
export async function purgeExcel(db: Executor): Promise<void> {
  const before = (days: number) => sql`now() - make_interval(days => ${days})`;
  await db.delete(excelImports).where(lt(excelImports.createdAt, before(KEEP_IMPORT_DAYS)));
  // Körib chiqilayotgan import asosini yöqotsa, ziddiyatlar oddiy özgarish bölib körinib qoladi.
  const inUse = db
    .select({ id: excelImports.exportId })
    .from(excelImports)
    .where(isNotNull(excelImports.exportId));
  await db
    .delete(excelExports)
    .where(
      and(lt(excelExports.createdAt, before(KEEP_EXPORT_DAYS)), notInArray(excelExports.id, inUse)),
    );
}

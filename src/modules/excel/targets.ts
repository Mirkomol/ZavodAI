import { asc, eq } from "drizzle-orm";
import { LOCALES } from "@/i18n/locales";
import { AppError } from "@/lib/errors";
import { items } from "@/modules/catalog/schema";
import {
  createItem,
  getProduct,
  listItemOptions,
  removeBomLine,
  setBomLine,
  updateItem,
} from "@/modules/catalog/service";
import { UNITS, type Unit } from "@/modules/catalog/units";
import { type Ctx, requirePermission } from "@/modules/identity/context";
import { can } from "@/modules/identity/roles";
import { countStock, listStock } from "@/modules/inventory/service";
import { translatorFor } from "@/modules/notifications/render";
import { CURRENCIES, type Currency } from "@/modules/requisitions/currencies";
import { canEdit, stagePermission } from "@/modules/requisitions/domain/workflow";
import {
  addLine,
  createManual,
  getRequisition,
  removeLine,
  requisitionHref,
  saveLines,
} from "@/modules/requisitions/service";
import { suppliers } from "@/modules/suppliers/schema";
import type { ExcelKind } from "./domain/kinds";
import type { Accepted } from "./domain/merge";
import { type Field, normalizeText, type Problem, type RowValues } from "./domain/values";

/** Excel orqali yuritiladigan bitta jadval: nimani körsatadi, nimani özgartiradi, qanday yozadi. */
export interface Target {
  title: string;
  fields: Field[];
  /** Faqat ma'lumot uchun chiqadigan ustunlar: özgartirilsa ham e'tiborga olinmaydi. */
  info: { key: string; values: Map<string, string> }[];
  current: Map<string, RowValues>;
  allowAdd: boolean;
  allowRemove: boolean;
  requireKnownCode: boolean;
  resolveCode: (code: string) => string | null;
  itemNames: Map<string, string>;
  validate?: (values: RowValues) => Problem | null;
  /** Oddiy servislar orqali yozadi: ruxsat, qoida va audit saytdagidek ishlaydi. */
  apply: (ctx: Ctx, accepted: Accepted, source: string) => Promise<string>;
}

const mustGet = <V>(map: Map<string, V>, key: string): V => {
  const value = map.get(key);
  if (value === undefined) throw new AppError("conflict");
  return value;
};

const field = (key: string, kind: Field["kind"], extra: Partial<Field> = {}): Field => ({
  key,
  kind,
  required: false,
  nullable: false,
  editable: true,
  ...extra,
});

/** Detal öz kodi bilan ham, SAP kodi bilan ham topiladi. */
async function loadCatalog(ctx: Ctx) {
  const options = await listItemOptions(ctx);
  const sap = await ctx.db.select({ code: items.code, sapCode: items.sapCode }).from(items);
  const ids = new Map(options.map((row) => [row.code, row.id]));
  const bySap = new Map(
    sap.flatMap((row) => (row.sapCode ? [[row.sapCode.toUpperCase(), row.code] as const] : [])),
  );
  return {
    ids,
    itemNames: new Map(options.map((row) => [row.code, row.name])),
    units: new Map<string, string>(options.map((row) => [row.code, row.unit])),
    resolveCode: (code: string) => (ids.has(code) ? code : (bySap.get(code) ?? null)),
  };
}

/** Faol bölmagan ta'minotchi faqat hozir ishlatilayotgan bölsa taniladi: tegilmagan katak xato emas. */
async function loadSuppliers(ctx: Ctx, used: (string | null)[]) {
  const rows = await ctx.db
    .select({ id: suppliers.id, name: suppliers.name, active: suppliers.active })
    .from(suppliers)
    .orderBy(asc(suppliers.name));
  const inUse = new Set(used);
  return {
    ids: new Map(rows.map((row) => [row.name, row.id])),
    choices: new Map(
      rows
        .filter((row) => row.active || inUse.has(row.name))
        .map((row) => [normalizeText(row.name), row.name]),
    ),
  };
}

/** Birlik har ikki tilda va ichki kodi bilan öqiladi. */
const unitChoices = new Map(
  UNITS.flatMap((unit) => [
    [normalizeText(unit), unit] as const,
    ...LOCALES.map(
      (locale) => [normalizeText(translatorFor(locale)(`units.${unit}`)), unit] as const,
    ),
  ]),
);

async function itemsTarget(ctx: Ctx): Promise<Target> {
  requirePermission(ctx, "catalog.view");
  const editable = can(ctx.actor.role, "catalog.manage");
  const showSuppliers = can(ctx.actor.role, "suppliers.view");
  const catalog = await loadCatalog(ctx);
  const rows = await ctx.db
    .select({ item: items, supplier: suppliers.name })
    .from(items)
    .leftJoin(suppliers, eq(suppliers.id, items.defaultSupplierId))
    .orderBy(asc(items.code));
  const supplierList = await loadSuppliers(
    ctx,
    rows.map((row) => row.supplier),
  );
  const byCode = new Map(rows.map((row) => [row.item.code, row.item]));

  const toInput = (code: string, values: RowValues, before?: (typeof rows)[number]["item"]) => {
    const pick = <T>(key: string, fallback: T) => (key in values ? values[key] : fallback) as T;
    const supplier = pick<string | null | undefined>("supplier", undefined);
    return {
      code,
      name: pick("name", before?.name ?? ""),
      category: pick("category", before?.category ?? ""),
      unit: pick<Unit>("unit", before?.unit ?? "pcs"),
      minStock: pick<number | null>("minStock", before?.minStock ?? 0) ?? 0,
      needsDrawing: pick<boolean | null>("needsDrawing", before?.needsDrawing ?? false) ?? false,
      sapCode: pick<string | null>("sapCode", before?.sapCode ?? null),
      defaultSupplierId:
        supplier === undefined
          ? (before?.defaultSupplierId ?? null)
          : supplier && mustGet(supplierList.ids, supplier),
    };
  };

  return {
    ...catalog,
    title: "items",
    fields: [
      field("name", "text", { required: true, minLength: 2, maxLength: 200, editable }),
      field("category", "text", { required: true, minLength: 2, maxLength: 80, editable }),
      field("unit", "choice", { required: true, choices: unitChoices, editable }),
      field("minStock", "nonNegative", { editable }),
      ...(showSuppliers
        ? [field("supplier", "choice", { nullable: true, choices: supplierList.choices, editable })]
        : []),
      field("sapCode", "text", { nullable: true, maxLength: 40, editable }),
      field("needsDrawing", "flag", { editable }),
    ],
    info: [],
    current: new Map(
      rows.map(({ item, supplier }) => [
        item.code,
        {
          name: item.name,
          category: item.category,
          unit: item.unit,
          minStock: item.minStock,
          supplier,
          sapCode: item.sapCode,
          needsDrawing: item.needsDrawing,
        },
      ]),
    ),
    allowAdd: true,
    allowRemove: false,
    requireKnownCode: false,
    async apply(txCtx, accepted) {
      for (const [code, values] of accepted.changes) {
        const before = mustGet(byCode, code);
        const { id, version } = before;
        await updateItem(txCtx, { id, version, ...toInput(code, values, before) });
      }
      for (const [code, values] of accepted.added) await createItem(txCtx, toInput(code, values));
      return "/items";
    },
  };
}

async function stockTarget(ctx: Ctx): Promise<Target> {
  const catalog = await loadCatalog(ctx);
  const stock = await listStock(ctx);
  return {
    ...catalog,
    title: "stock",
    fields: [
      field("onHand", "nonNegative", {
        required: true,
        editable: can(ctx.actor.role, "stock.adjust"),
      }),
    ],
    info: [
      { key: "name", values: catalog.itemNames },
      { key: "category", values: new Map(stock.map((row) => [row.code, row.category])) },
      { key: "unit", values: catalog.units },
    ],
    current: new Map(stock.map((row) => [row.code, { onHand: row.onHand }])),
    allowAdd: false,
    allowRemove: false,
    requireKnownCode: true,
    async apply(txCtx, { changes }, source) {
      // Barqaror tartib: bir vaqtdagi importlar qatorlarni bir xil ketma-ketlikda qulflaydi.
      for (const [code, values] of [...changes].sort(([a], [b]) => a.localeCompare(b))) {
        await countStock(txCtx, {
          itemId: mustGet(catalog.ids, code),
          counted: Number(values.onHand),
          note: `Excel: ${source}`.slice(0, 300),
        });
      }
      return "/items";
    },
  };
}

async function bomTarget(ctx: Ctx, productId: string): Promise<Target> {
  const catalog = await loadCatalog(ctx);
  const product = await getProduct(ctx, productId);
  const editable = can(ctx.actor.role, "catalog.manage");
  const lineIds = new Map(product.lines.map((line) => [line.code, line.id]));
  return {
    ...catalog,
    title: product.code,
    fields: [field("quantity", "positive", { required: true, editable })],
    info: [
      { key: "name", values: catalog.itemNames },
      { key: "unit", values: catalog.units },
    ],
    current: new Map(product.lines.map((line) => [line.code, { quantity: line.quantity }])),
    allowAdd: true,
    allowRemove: true,
    requireKnownCode: true,
    async apply(txCtx, { changes, added, removed }) {
      for (const [code, values] of [...changes, ...added]) {
        const itemId = mustGet(catalog.ids, code);
        await setBomLine(txCtx, { productId, itemId, quantity: Number(values.quantity) });
      }
      for (const code of removed) {
        await removeBomLine(txCtx, { productId, lineId: mustGet(lineIds, code) });
      }
      return `/products/${productId}`;
    },
  };
}

const QUOTE_FIELDS = ["supplier", "unitPrice", "currency", "leadTimeDays"] as const;

async function requisitionTarget(ctx: Ctx, id: string): Promise<Target> {
  const requisition = await getRequisition(ctx, id);
  const catalog = await loadCatalog(ctx);
  const supplierList = await loadSuppliers(
    ctx,
    requisition.lines.map((line) => line.supplierName),
  );
  const permission = stagePermission(requisition.stage);
  const isOwner = permission !== null && can(ctx.actor.role, permission);
  const allowed = (name: Parameters<typeof canEdit>[1]) =>
    isOwner && canEdit(requisition.stage, name);
  const quote = { editable: allowed("quote") };
  const showPrices = can(ctx.actor.role, "prices.view");
  const lines = new Map(requisition.lines.map((line) => [line.code, line]));

  return {
    ...catalog,
    title: requisition.number,
    fields: [
      field("quantity", "positive", { required: true, editable: allowed("quantity") }),
      field("supplier", "choice", { choices: supplierList.choices, ...quote }),
      ...(showPrices
        ? [
            field("unitPrice", "money", quote),
            field("currency", "choice", {
              choices: new Map(CURRENCIES.map((code) => [normalizeText(code), code])),
              ...quote,
            }),
          ]
        : []),
      field("leadTimeDays", "days", quote),
    ],
    info: [
      { key: "name", values: catalog.itemNames },
      { key: "unit", values: catalog.units },
    ],
    current: new Map(
      requisition.lines.map((line) => [
        line.code,
        {
          quantity: line.quantity,
          supplier: line.supplierName,
          leadTimeDays: line.leadTimeDays,
          ...(showPrices ? { unitPrice: line.unitPrice, currency: line.currency } : {}),
        },
      ]),
    ),
    allowAdd: allowed("list"),
    allowRemove: allowed("list"),
    requireKnownCode: true,
    validate(values) {
      if (!quote.editable) return null;
      const filled = QUOTE_FIELDS.filter((key) => (values[key] ?? null) !== null).length;
      return filled === 0 || filled === QUOTE_FIELDS.length ? null : "quoteIncomplete";
    },
    async apply(txCtx, { changes, added, removed }) {
      let { version } = requisition;
      if (changes.size > 0) {
        await saveLines(txCtx, {
          id,
          version,
          lines: [...changes].map(([code, values]) => {
            const line = mustGet(lines, code);
            const quantity =
              "quantity" in values ? { quantity: Number(values.quantity) } : undefined;
            if (!QUOTE_FIELDS.some((key) => key in values)) return { lineId: line.id, ...quantity };
            const { supplier, unitPrice, currency, leadTimeDays } = {
              supplier: line.supplierName,
              unitPrice: line.unitPrice,
              currency: line.currency,
              leadTimeDays: line.leadTimeDays,
              ...values,
            };
            // Taklifning bir qismi belgilanmay qolsa, narx 0 bölib yozilib ketmasin.
            if (!supplier || unitPrice === null || !currency || leadTimeDays === null) {
              throw new AppError("quoteIncomplete");
            }
            return {
              lineId: line.id,
              ...quantity,
              quote: {
                supplierId: mustGet(supplierList.ids, String(supplier)),
                unitPrice: Number(unitPrice),
                currency: currency as Currency,
                leadTimeDays: Number(leadTimeDays),
              },
            };
          }),
        });
        version += 1;
      }
      for (const [code, values] of added) {
        const itemId = mustGet(catalog.ids, code);
        await addLine(txCtx, { id, version, itemId, quantity: Number(values.quantity) });
        version += 1;
      }
      for (const code of removed) {
        await removeLine(txCtx, { id, version, lineId: mustGet(lines, code).id });
        version += 1;
      }
      return requisitionHref(id);
    },
  };
}

async function newRequisitionTarget(ctx: Ctx): Promise<Target> {
  requirePermission(ctx, "requisitions.create");
  const catalog = await loadCatalog(ctx);
  return {
    ...catalog,
    title: "newRequisition",
    fields: [field("quantity", "positive", { required: true })],
    info: [],
    current: new Map(),
    allowAdd: true,
    allowRemove: false,
    requireKnownCode: true,
    async apply(txCtx, { added }, source) {
      const id = await createManual(txCtx, { note: source.slice(0, 500) });
      let { version } = await getRequisition(txCtx, id);
      for (const [code, values] of added) {
        const itemId = mustGet(catalog.ids, code);
        await addLine(txCtx, { id, version, itemId, quantity: Number(values.quantity) });
        version += 1;
      }
      return requisitionHref(id);
    },
  };
}

export async function openTarget(
  ctx: Ctx,
  kind: ExcelKind,
  entityId: string | null,
): Promise<Target> {
  switch (kind) {
    case "items":
      return itemsTarget(ctx);
    case "stock":
      return stockTarget(ctx);
    case "newRequisition":
      return newRequisitionTarget(ctx);
    default: {
      if (!entityId) throw new AppError("notFound");
      return kind === "bom" ? bomTarget(ctx, entityId) : requisitionTarget(ctx, entityId);
    }
  }
}

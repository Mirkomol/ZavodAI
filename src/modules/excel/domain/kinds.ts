import type { Permission } from "@/modules/identity/roles";

/**
 * items: katalog, stock: qoldiq (inventarizatsiya), bom: mahsulot tarkibi,
 * requisition: mavjud zayavka, newRequisition: begona fayldan yangi zayavka.
 */
export const EXCEL_KINDS = ["items", "stock", "bom", "requisition", "newRequisition"] as const;
export type ExcelKind = (typeof EXCEL_KINDS)[number];

/** Begona fayldan qabul qilinadigan turlar. Mavjud zayavka faqat öz eksporti orqali tahrirlanadi. */
export const FOREIGN_KINDS = ["newRequisition", "stock", "items", "bom"] as const;
export type ForeignKind = (typeof FOREIGN_KINDS)[number];

export const IMPORT_PERMISSION: Record<ForeignKind, Permission> = {
  newRequisition: "requisitions.create",
  stock: "stock.adjust",
  items: "catalog.manage",
  bom: "catalog.manage",
};

/** Ustun moslash oynasida söraladigan maydonlar, kod doim birinchi. */
export const FOREIGN_FIELDS: Record<ForeignKind, { key: string; required: boolean }[]> = {
  newRequisition: [{ key: "quantity", required: true }],
  stock: [{ key: "onHand", required: true }],
  bom: [{ key: "quantity", required: true }],
  items: [
    { key: "name", required: false },
    { key: "category", required: false },
    { key: "unit", required: false },
    { key: "minStock", required: false },
    { key: "supplier", required: false },
    { key: "sapCode", required: false },
    { key: "needsDrawing", required: false },
  ],
};

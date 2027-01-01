import { index, jsonb, pgEnum, pgTable, primaryKey, text, uuid } from "drizzle-orm/pg-core";
import { createdAt, id, updatedAt } from "@/db/columns";
import { users } from "@/modules/identity/schema";
import type { ColumnMap, Sheet } from "./domain/columns";
import { EXCEL_KINDS } from "./domain/kinds";
import type { RowValues } from "./domain/values";

export const excelKindEnum = pgEnum("excel_kind", EXCEL_KINDS);
export const importStatusEnum = pgEnum("excel_import_status", ["mapping", "review", "applied"]);

const author = () =>
  text("created_by")
    .notNull()
    .references(() => users.id);

/** Chiqarilgan paytdagi holat. Fayl qaytganda nima özgarganini shu bilan solishtiramiz. */
export const excelExports = pgTable("excel_exports", {
  id: id(),
  kind: excelKindEnum("kind").notNull(),
  entityId: uuid("entity_id"),
  /** Maydon → fayldagi ustun nomi. */
  headers: jsonb("headers").$type<Record<string, string>>().notNull(),
  rows: jsonb("rows").$type<Record<string, RowValues>>().notNull(),
  createdBy: author(),
  createdAt: createdAt(),
});

export interface ImportMapping {
  sheet: number;
  headerRow: number;
  columns: ColumnMap;
}

export const excelImports = pgTable(
  "excel_imports",
  {
    id: id(),
    status: importStatusEnum("status").notNull(),
    fileName: text("file_name").notNull(),
    sheets: jsonb("sheets").$type<Sheet[]>().notNull(),
    kind: excelKindEnum("kind"),
    entityId: uuid("entity_id"),
    exportId: uuid("export_id").references(() => excelExports.id, { onDelete: "set null" }),
    mapping: jsonb("mapping").$type<ImportMapping>(),
    resultHref: text("result_href"),
    createdBy: author(),
    createdAt: createdAt(),
  },
  (t) => [index("excel_imports_author_idx").on(t.createdBy, t.createdAt)],
);

/** Bir marta moslangan shakl eslab qolinadi: keyingi fayl özi tanib olinadi. */
export const excelMappings = pgTable(
  "excel_mappings",
  {
    kind: excelKindEnum("kind").notNull(),
    signature: text("signature").notNull(),
    columns: jsonb("columns").$type<ColumnMap>().notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.kind, t.signature] })],
);

import ExcelJS from "exceljs";
import { AppError } from "@/lib/errors";
import type { Sheet } from "./domain/columns";
import type { CellValue } from "./domain/values";

/*
  ExcelJS faqat shu faylda ishlatiladi. Kutubxona 2024-yildan beri yangilanmagan,
  almashtirish kerak bölsa qolgan kod özgarmaydi.
*/

export const MAX_WORKBOOK_BYTES = 10 * 1024 * 1024;
const MAX_UNPACKED_BYTES = 150 * 1024 * 1024;
const MAX_ROWS = 5000;
const MAX_COLUMNS = 60;
const MAX_SHEETS = 10;

const META_SHEET = "_zavod";
const LIST_SHEET = "_royxat";
/** Yangi qator qöshiladigan fayllarda röyxat kataklari shuncha ortiq qatorga ham ishlaydi. */
const SPARE_ROWS = 200;

export interface OutputColumn {
  label: string;
  width: number;
  editable: boolean;
  /** Katakda ochiladigan röyxat. */
  options?: string[];
}

export interface OutputSheet {
  exportId: string;
  title: string;
  columns: OutputColumn[];
  rows: CellValue[][];
  allowAdd: boolean;
}

const solid = (argb: string): ExcelJS.Fill => ({
  type: "pattern",
  pattern: "solid",
  fgColor: { argb },
});

export async function writeWorkbook(output: OutputSheet): Promise<Uint8Array<ArrayBuffer>> {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet(output.title.replace(/[\\/?*[\]:]/g, " ").slice(0, 31), {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  const lists = book.addWorksheet(LIST_SHEET, { state: "veryHidden" });
  const meta = book.addWorksheet(META_SHEET, { state: "veryHidden" });
  meta.getCell("A1").value = output.exportId;

  sheet.columns = output.columns.map(({ width }) => ({ width }));
  sheet.addRow(output.columns.map(({ label }) => label));
  for (const row of output.rows) sheet.addRow(row);
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: output.columns.length },
  };

  const lastRow = output.rows.length + 1 + (output.allowAdd ? SPARE_ROWS : 0);
  output.columns.forEach((column, index) => {
    const number = index + 1;
    const header = sheet.getCell(1, number);
    header.font = { bold: true, color: { argb: column.editable ? "FFFFFFFF" : "FF42515F" } };
    header.fill = solid(column.editable ? "FF2A46A0" : "FFD9DFE4");
    header.alignment = { wrapText: true, vertical: "middle" };
    if (column.options?.length) {
      column.options.forEach((option, row) => {
        lists.getCell(row + 1, number).value = option;
      });
    }
    const letter = lists.getColumn(number).letter;
    for (let row = 2; row <= lastRow; row++) {
      const cell = sheet.getCell(row, number);
      if (!column.editable && row <= output.rows.length + 1) cell.fill = solid("FFF4F6F8");
      if (column.options?.length && column.editable) {
        cell.dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: [`${LIST_SHEET}!$${letter}$1:$${letter}$${column.options.length}`],
        };
      }
    }
  });
  return new Uint8Array(await book.xlsx.writeBuffer());
}

/**
 * Arxiv ichidagi fayllar ochilganda qancha joy egallashini sarlavhalardan hisoblaydi.
 * Kichik fayl gigabaytlarga ochilib, serverni töxtatib qöymasligi uchun.
 */
function unpackedSize(content: Uint8Array): number {
  const view = new DataView(content.buffer, content.byteOffset, content.byteLength);
  let total = 0;
  for (let offset = 0; offset + 46 <= view.byteLength; offset++) {
    if (view.getUint32(offset, true) !== 0x02014b50) continue;
    total += view.getUint32(offset + 24, true);
    offset += 45;
  }
  return total;
}

function plainValue(value: ExcelJS.CellValue): CellValue {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if ("richText" in value)
    return (
      value.richText
        .map((part) => part.text)
        .join("")
        .trim() || null
    );
  if ("error" in value) return String(value.error);
  if ("text" in value) return plainValue(value.text as ExcelJS.CellValue);
  // Formula: Excel oxirgi marta hisoblagan natija olinadi.
  if ("result" in value) return plainValue(value.result as ExcelJS.CellValue);
  return null;
}

export interface ReadWorkbook {
  /** Tizimdan chiqarilgan fayl bölsa eksport raqami. */
  exportId: string | null;
  sheets: Sheet[];
}

export async function readWorkbook(content: Uint8Array): Promise<ReadWorkbook> {
  const isZip = content[0] === 0x50 && content[1] === 0x4b;
  if (!isZip || content.byteLength > MAX_WORKBOOK_BYTES) throw new AppError("badWorkbook");
  if (unpackedSize(content) > MAX_UNPACKED_BYTES) throw new AppError("badWorkbook");

  const book = new ExcelJS.Workbook();
  try {
    const copy = new Uint8Array(content);
    await book.xlsx.load(copy.buffer, {
      ignoreNodes: ["dataValidations", "conditionalFormatting"],
    });
  } catch {
    throw new AppError("badWorkbook");
  }

  const metaCell = book.getWorksheet(META_SHEET)?.getCell("A1").value;
  const sheets = book.worksheets
    .filter((sheet) => sheet.state === "visible")
    .slice(0, MAX_SHEETS)
    .map((sheet): Sheet => {
      const width = Math.min(sheet.columnCount, MAX_COLUMNS);
      if (sheet.actualRowCount > MAX_ROWS) throw new AppError("badWorkbook");
      const rows: CellValue[][] = [];
      sheet.eachRow({ includeEmpty: false }, (row, number) => {
        if (number > MAX_ROWS * 2) throw new AppError("badWorkbook");
        while (rows.length < number - 1) rows.push(Array(width).fill(null));
        rows.push(
          Array.from({ length: width }, (_, column) => {
            const cell = row.getCell(column + 1);
            // Birlashtirilgan katakda qiymat faqat birinchisida hisoblanadi.
            return cell.isMerged && cell.master !== cell ? null : plainValue(cell.value);
          }),
        );
      });
      return { name: sheet.name, rows };
    })
    .filter((sheet) => sheet.rows.length > 0);
  if (sheets.length === 0) throw new AppError("badWorkbook");
  return { exportId: typeof metaCell === "string" ? metaCell : null, sheets };
}

import ExcelJS from "exceljs";

type Cell = string | number | Date | null;

/** Zavoddagi ixtiyoriy shakldagi fayl. Haqiqiy fayllar repoga qöyilmaydi, hammasi kodda yaratiladi. */
export async function foreignWorkbook(rows: Cell[][], sheetName = "Лист1") {
  const book = new ExcelJS.Workbook();
  book.addWorksheet(sheetName).addRows(rows);
  return new Uint8Array(await book.xlsx.writeBuffer());
}

/** Xodim Excelda qilgan ishni takrorlaydi: katakni özgartirish, qator qöshish va öchirish. */
export async function editWorkbook(
  content: Uint8Array,
  edit: (sheet: {
    set: (code: string, header: string, value: Cell) => void;
    add: (values: Record<string, Cell>) => void;
    remove: (code: string) => void;
    raw: ExcelJS.Worksheet;
  }) => void,
) {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(new Uint8Array(content).buffer);
  const raw = book.worksheets[0];
  if (!raw) throw new Error("varaq yöq");
  const column = (header: string) => {
    for (let index = 1; index <= raw.columnCount; index++) {
      if (raw.getCell(1, index).value === header) return index;
    }
    throw new Error(`${header} ustuni yöq`);
  };
  const row = (code: string) => {
    for (let index = 2; index <= raw.rowCount; index++) {
      if (raw.getCell(index, 1).value === code) return index;
    }
    throw new Error(`${code} qatori yöq`);
  };
  edit({
    raw,
    set: (code, header, value) => {
      raw.getCell(row(code), column(header)).value = value;
    },
    add: (values) => {
      let free = 2;
      while (raw.getCell(free, 1).value) free++;
      for (const [header, value] of Object.entries(values)) {
        raw.getCell(free, column(header)).value = value;
      }
    },
    remove: (code) => raw.spliceRows(row(code), 1),
  });
  return new Uint8Array(await book.xlsx.writeBuffer());
}

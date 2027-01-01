import { type CellValue, normalizeText } from "./values";

export interface Sheet {
  name: string;
  /** Har qator bir xil uzunlikda, bösh kataklar null. */
  rows: CellValue[][];
}

/** Maydon → ustun tartib raqami (0 dan). */
export type ColumnMap = Record<string, number>;

const HEADER_SEARCH_ROWS = 25;

/**
 * Sarlavha qatori: eng köp turli matnli katak bor qator. Zavod fayllarida undan oldin
 * nom, sana va imzo qatorlari keladi.
 */
export function findHeaderRow(sheet: Sheet): number {
  let best = { index: 0, score: 0 };
  sheet.rows.slice(0, HEADER_SEARCH_ROWS).forEach((row, index) => {
    const texts = row.filter((cell) => typeof cell === "string" && Number.isNaN(Number(cell)));
    const score = new Set(texts).size;
    if (score > best.score) best = { index, score };
  });
  return best.index;
}

/** Ustun nomlarining tez uchraydigan yozilishlari, özbekcha, ruscha va SAP eksportidagi. */
const SYNONYMS: Record<string, string[]> = {
  code: [
    "kod",
    "detal kodi",
    "артикул",
    "код",
    "код детали",
    "material",
    "материал",
    "номер материала",
    "sap",
    "sap kodi",
    "код sap",
    "item",
    "part number",
  ],
  name: [
    "nomi",
    "nom",
    "detal",
    "detal nomi",
    "наименование",
    "название",
    "деталь",
    "description",
    "краткий текст материала",
    "material description",
  ],
  category: [
    "bolim",
    "guruh",
    "turi",
    "категория",
    "группа",
    "раздел",
    "группа материалов",
    "material group",
  ],
  unit: [
    "birlik",
    "olchov birligi",
    "ед",
    "ед изм",
    "единица",
    "единица измерения",
    "unit",
    "базисная еи",
    "base unit of measure",
  ],
  minStock: [
    "minimal qoldiq",
    "minimal",
    "мин остаток",
    "минимальный остаток",
    "точка заказа",
    "reorder point",
  ],
  sapCode: ["sap kodi", "код sap", "sap"],
  supplier: ["yetkazib beruvchi", "taminotchi", "поставщик", "supplier", "vendor"],
  needsDrawing: ["chizma kerak", "chizma", "konstruktor chizmasi kerak", "нужен чертеж", "чертеж"],
  quantity: [
    "miqdor",
    "miqdori",
    "soni",
    "son",
    "kerak",
    "количество",
    "кол во",
    "колво",
    "потребность",
    "qty",
    "quantity",
    "1 ta mahsulotga",
  ],
  onHand: [
    "qoldiq",
    "skladda",
    "haqiqiy qoldiq",
    "miqdor",
    "soni",
    "остаток",
    "на складе",
    "факт",
    "количество",
    "кол во",
    "свободно используемый",
    "свободно исп запас",
    "unrestricted",
    "qty",
  ],
};

/** Sarlavhalarga qarab ustunlarni taxmin qiladi. Xodim baribir tekshirib tasdiqlaydi. */
export function guessColumns(
  headers: CellValue[],
  fieldKeys: string[],
  known: Record<string, string> = {},
): ColumnMap {
  const names = headers.map((header) => (header === null ? "" : normalizeText(String(header))));
  const taken = new Set<number>();
  const result: ColumnMap = {};
  const claim = (key: string, matches: (name: string) => boolean) => {
    if (key in result) return;
    const index = names.findIndex((name, column) => name && !taken.has(column) && matches(name));
    if (index < 0) return;
    result[key] = index;
    taken.add(index);
  };
  for (const key of fieldKeys) {
    const label = known[key];
    if (label) claim(key, (name) => name === normalizeText(label));
  }
  for (const key of fieldKeys) claim(key, (name) => (SYNONYMS[key] ?? []).includes(name));
  for (const key of fieldKeys) {
    claim(key, (name) =>
      (SYNONYMS[key] ?? []).some((word) => word.length > 3 && name.startsWith(`${word} `)),
    );
  }
  return result;
}

/** Bir xil shakldagi faylni tanish uchun: sarlavhalar mazmuni, tartibi bilan. */
export const headerSignature = (headers: CellValue[]) =>
  headers.map((header) => (header === null ? "" : normalizeText(String(header)))).join("|");

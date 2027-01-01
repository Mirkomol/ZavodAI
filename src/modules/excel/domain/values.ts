import { roundQuantity } from "@/lib/quantity";

/** Excel katagidan öqilgan xom qiymat. Sana YYYY-MM-DD matniga aylantirilgan. */
export type CellValue = string | number | boolean | null;
export type RowValues = Record<string, CellValue>;

export type FieldKind = "text" | "positive" | "nonNegative" | "money" | "days" | "choice" | "flag";

export interface Field {
  key: string;
  kind: FieldKind;
  /** Yangi qator uchun majburiy. */
  required: boolean;
  /** Katak tozalansa, tizimda ham tozalanadimi. */
  nullable: boolean;
  /** Hozirgi xodim shu ustunni özgartira oladimi. */
  editable: boolean;
  /** `choice` uchun: normallashtirilgan yozuv → tizimdagi qiymat. */
  choices?: Map<string, string>;
  minLength?: number;
  maxLength?: number;
}

export const PROBLEMS = [
  "codeMissing",
  "badCode",
  "duplicate",
  "unknownCode",
  "notInList",
  "deletedInSystem",
  "empty",
  "badNumber",
  "ambiguousNumber",
  "outOfRange",
  "unknownChoice",
  "tooShort",
  "tooLong",
  "quoteIncomplete",
] as const;
export type Problem = (typeof PROBLEMS)[number];

type Parsed<T> = { value: T } | { problem: Problem };

/** Katta-kichik harf, apostrof turi va bösh joylar farqiga qaramay solishtirish uchun. */
export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/ö|o['‘’ʻʼ`]/g, "o")
    .replace(/ğ|g['‘’ʻʼ`]/g, "g")
    .replace(/ё/g, "е")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * "1 250,5" va "1250.5" öqiladi. "1,250" yoki "1.250" matni esa 1.25 ham, 1250 ham bölishi
 * mumkin: ming barobar xato qilgandan köra odamdan söragan yaxshi.
 */
export function parseNumber(raw: CellValue): Parsed<number> {
  if (typeof raw === "number") return { value: raw };
  if (typeof raw !== "string") return { problem: "badNumber" };
  const text = raw.replace(/[\s\u00a0\u202f']/g, "");
  if (/^-?\d{1,3}[.,]\d{3}$/.test(text) && !/^-?0[.,]/.test(text)) {
    return { problem: "ambiguousNumber" };
  }
  const separators = text.match(/[.,]/g) ?? [];
  const last = separators.at(-1);
  // Bir nechta ajratkich: oxirgisi kasr belgisi, qolganlari minglik. Hammasi bir xil bölsa minglik.
  const allThousands = separators.length > 1 && new Set(separators).size === 1;
  const plain = allThousands
    ? text.replace(/[.,]/g, "")
    : text.replace(last === "," ? /\./g : /,/g, "").replace(",", ".");
  return /^-?\d+(\.\d+)?$/.test(plain) ? { value: Number(plain) } : { problem: "badNumber" };
}

const LIMITS = {
  positive: { min: 0.001, max: 99_999_999 },
  nonNegative: { min: 0, max: 99_999_999 },
  money: { min: 0, max: 1e12 },
  days: { min: 1, max: 365 },
} as const;

const YES = new Set(["ha", "да", "yes", "true", "1", "x"]);
const NO = new Set(["yoq", "нет", "no", "false", "0"]);

export const isBlank = (raw: CellValue | undefined) =>
  raw === null || raw === undefined || (typeof raw === "string" && raw.trim() === "");

/** Bösh katak null beradi; u ruxsat etiladimi yoki yöqmi, solishtirish paytida hal bölinadi. */
export function parseField(field: Field, raw: CellValue): Parsed<CellValue> {
  if (isBlank(raw)) return { value: null };
  switch (field.kind) {
    case "text": {
      const text = String(raw).trim();
      if (text.length < (field.minLength ?? 1)) return { problem: "tooShort" };
      return text.length > (field.maxLength ?? 200) ? { problem: "tooLong" } : { value: text };
    }
    case "choice": {
      const text = String(raw).trim();
      const exact = [...(field.choices?.values() ?? [])].includes(text) ? text : undefined;
      const value = exact ?? field.choices?.get(normalizeText(text));
      return value === undefined ? { problem: "unknownChoice" } : { value };
    }
    case "flag": {
      const text = normalizeText(String(raw));
      if (YES.has(text)) return { value: true };
      return NO.has(text) ? { value: false } : { problem: "unknownChoice" };
    }
    default: {
      const parsed = parseNumber(raw);
      if ("problem" in parsed) return parsed;
      const { min, max } = LIMITS[field.kind];
      const value =
        field.kind === "money" ? Math.round(parsed.value * 100) / 100 : roundQuantity(parsed.value);
      const whole = field.kind !== "days" || Number.isInteger(value);
      return value >= min && value <= max && whole ? { value } : { problem: "outOfRange" };
    }
  }
}

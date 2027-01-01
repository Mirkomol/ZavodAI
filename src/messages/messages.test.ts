import { describe, expect, it } from "vitest";
import { ERROR_CODES } from "@/lib/errors";
import ru from "./ru.json";
import uz from "./uz.json";

function flatten(value: object, prefix = ""): [string, string][] {
  return Object.entries(value).flatMap(([key, item]) =>
    typeof item === "string"
      ? [[prefix + key, item] as [string, string]]
      : flatten(item, `${prefix}${key}.`),
  );
}

// Köplik tarmoqlari (`=0 {bugun}`, `other {# kun}`) özgaruvchi emas.
const VARIABLE = /(?<!(?:=\d+|one|few|many|other) )\{(\w+)\s*[,}]/g;
const placeholders = (text: string) => [...text.matchAll(VARIABLE)].map((m) => m[1]).sort();

describe("tarjimalar", () => {
  const uzEntries = new Map(flatten(uz));
  const ruEntries = new Map(flatten(ru));

  it("ikkala tilda bir xil kalitlar bor", () => {
    expect([...ruEntries.keys()].sort()).toEqual([...uzEntries.keys()].sort());
  });

  it("özgaruvchilar ikkala tilda mos", () => {
    for (const [key, text] of uzEntries) {
      expect([...new Set(placeholders(ruEntries.get(key) ?? ""))], key).toEqual([
        ...new Set(placeholders(text)),
      ]);
    }
  });

  it("har bir xato kodining matni bor", () => {
    expect(Object.keys(uz.errors).sort()).toEqual([...ERROR_CODES].sort());
  });

  it("özbekcha matnda apostrofli o ishlatilmaydi", () => {
    for (const [key, text] of uzEntries) expect(text, key).not.toMatch(/[oO]['‘’ʻ`]/);
  });
});

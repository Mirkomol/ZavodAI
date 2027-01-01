import { describe, expect, it } from "vitest";
import { type Field, normalizeText, parseField, parseNumber } from "./values";

describe("sonni öqish", () => {
  it.each([
    ["1250", 1250],
    ["1 250,5", 1250.5],
    ["1\u00a0250.75", 1250.75],
    ["1.250,5", 1250.5],
    ["1,250.5", 1250.5],
    ["1,250,000", 1_250_000],
    ["0,125", 0.125],
    ["12,5", 12.5],
    [-3, -3],
  ])("%s → %d", (raw, expected) => expect(parseNumber(raw)).toEqual({ value: expected }));

  it.each(["1,250", "1.250", "12.500"])(
    "%s ikki xil öqilishi mumkin, tizim taxmin qilmaydi",
    (raw) => expect(parseNumber(raw)).toEqual({ problem: "ambiguousNumber" }),
  );

  it.each(["5 dona", "#REF!", "abc", "1,2,3.4.5", true])("%s son emas", (raw) =>
    expect(parseNumber(raw)).toEqual({ problem: "badNumber" }),
  );
});

describe("katakni maydon turiga aylantirish", () => {
  const field = (kind: Field["kind"], extra: Partial<Field> = {}): Field => ({
    key: "x",
    kind,
    required: true,
    nullable: false,
    editable: true,
    ...extra,
  });

  it("röyxatdagi qiymat yozilishidan qati nazar topiladi", () => {
    const choices = new Map([[normalizeText("O'zbekiston Kabel"), "Özbekiston Kabel"]]);
    expect(parseField(field("choice", { choices }), "  ÖZBEKISTON  kabel ")).toEqual({
      value: "Özbekiston Kabel",
    });
    expect(parseField(field("choice", { choices }), "Boshqa")).toEqual({
      problem: "unknownChoice",
    });
  });

  it("chegaradan tashqari son qabul qilinmaydi", () => {
    expect(parseField(field("positive"), 0)).toEqual({ problem: "outOfRange" });
    expect(parseField(field("nonNegative"), 0)).toEqual({ value: 0 });
    expect(parseField(field("days"), 2.5)).toEqual({ problem: "outOfRange" });
  });

  it("ha va yöq ikki tilda öqiladi", () => {
    expect(parseField(field("flag"), "Ha")).toEqual({ value: true });
    expect(parseField(field("flag"), "yo'q")).toEqual({ value: false });
    expect(parseField(field("flag"), "нет")).toEqual({ value: false });
  });
});

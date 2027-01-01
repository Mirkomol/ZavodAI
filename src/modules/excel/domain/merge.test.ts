import { describe, expect, it } from "vitest";
import { acceptPlan, changeId, type FileRow, type MergeInput, planImport } from "./merge";
import type { Field, RowValues } from "./values";

const quantity: Field = {
  key: "quantity",
  kind: "positive",
  required: true,
  nullable: false,
  editable: true,
};
const note: Field = { key: "note", kind: "text", required: false, nullable: true, editable: true };

const rows = (values: Record<string, RowValues>): FileRow[] =>
  Object.entries(values).map(([code, cells], index) => ({ row: index + 2, code, cells }));
const state = (values: Record<string, RowValues>) => new Map(Object.entries(values));

const plan = (input: Partial<MergeInput>) =>
  planImport({
    fields: [quantity, note],
    base: null,
    current: new Map(),
    file: [],
    allowAdd: true,
    allowRemove: true,
    resolveCode: (code) => (code.startsWith("YOQ") ? null : code),
    requireKnownCode: true,
    ...input,
  });

describe("uch tomonlama solishtirish", () => {
  const cases: [string, number, number, number, "none" | "change" | "conflict"][] = [
    ["hech kim özgartirmagan", 5, 5, 5, "none"],
    ["faqat Excelda özgargan", 5, 7, 5, "change"],
    ["faqat tizimda özgargan", 5, 5, 9, "none"],
    ["ikkalasida bir xil özgargan", 5, 7, 7, "none"],
    ["ikkalasida har xil özgargan", 5, 7, 9, "conflict"],
  ];
  it.each(cases)("%s (%i, %i, %i)", (_, base, file, system, expected) => {
    const result = plan({
      base: state({ A1: { quantity: base } }),
      file: rows({ A1: { quantity: file } }),
      current: state({ A1: { quantity: system } }),
    });
    expect(result.changes).toHaveLength(expected === "change" ? 1 : 0);
    expect(result.conflicts).toHaveLength(expected === "conflict" ? 1 : 0);
    expect(result.unchanged).toBe(expected === "none" ? 1 : 0);
    if (expected === "conflict") {
      expect(result.conflicts[0]).toEqual({ code: "A1", field: "quantity", base, file, system });
    }
  });

  it("katak tozalansa: ixtiyoriy maydon böshaydi, majburiysi xato", () => {
    const both = state({ A1: { quantity: 5, note: "eski" } });
    const result = plan({
      base: both,
      current: both,
      file: rows({ A1: { quantity: null, note: null } }),
    });
    expect(result.changes).toEqual([{ code: "A1", field: "note", system: "eski", file: null }]);
    expect(result.problems).toEqual([{ row: 2, code: "A1", field: "quantity", problem: "empty" }]);
  });

  it("faylda yöq qator olib tashlashga taklif böladi, tizimda özgargani belgilanadi", () => {
    const result = plan({
      base: state({ A1: { quantity: 1 }, B1: { quantity: 2 }, C1: { quantity: 3 } }),
      current: state({ A1: { quantity: 1 }, B1: { quantity: 8 }, D1: { quantity: 4 } }),
      file: [],
    });
    // C tizimda allaqachon öchgan, D esa eksportdan keyin qöshilgan: ikkalasiga ham tegilmaydi.
    expect(result.removed).toEqual([
      { code: "A1", changedInSystem: false },
      { code: "B1", changedInSystem: true },
    ]);
  });

  it("ikkala tomonda alohida qöshilgan qator ham ziddiyat", () => {
    const result = plan({
      base: new Map(),
      current: state({ A1: { quantity: 4 } }),
      file: rows({ A1: { quantity: 6 } }),
    });
    expect(result.conflicts).toEqual([
      { code: "A1", field: "quantity", base: null, file: 6, system: 4 },
    ]);
  });
});

describe("begona fayl", () => {
  it("bösh katak va faylda yöq qator hech narsani öchirmaydi", () => {
    const result = plan({
      current: state({ A1: { quantity: 5, note: "bor" }, B1: { quantity: 1 } }),
      file: rows({ A1: { quantity: 5, note: null } }),
    });
    expect(result).toMatchObject({ changes: [], removed: [], problems: [], unchanged: 1 });
  });

  it("takror yozilgan detalning hech bir qatori olinmaydi", () => {
    const result = plan({
      file: [
        { row: 2, code: "a1", cells: { quantity: 5 } },
        { row: 3, code: " A1 ", cells: { quantity: 7 } },
        { row: 4, code: "B1", cells: { quantity: 1 } },
      ],
    });
    expect(result.added.map((row) => row.code)).toEqual(["B1"]);
    expect(result.problems.map(({ row, problem }) => [row, problem])).toEqual([
      [2, "duplicate"],
      [3, "duplicate"],
    ]);
  });

  it("nomalum kod, kodsiz qator va notöğri son sababi bilan chiqadi, bösh qator e'tiborsiz", () => {
    const result = plan({
      file: [
        { row: 2, code: "YOQ-1", cells: { quantity: 5 } },
        { row: 3, code: null, cells: { quantity: 5 } },
        { row: 4, code: null, cells: { quantity: null } },
        { row: 5, code: "B1", cells: { quantity: "besh" } },
      ],
    });
    expect(result.added).toEqual([]);
    expect(result.problems.map(({ row, problem }) => [row, problem])).toEqual([
      [2, "unknownCode"],
      [3, "codeMissing"],
      [5, "badNumber"],
    ]);
  });
});

describe("qaror", () => {
  const result = plan({
    base: state({ A1: { quantity: 1, note: "x" }, B1: { quantity: 2 } }),
    current: state({ A1: { quantity: 3, note: "x" }, B1: { quantity: 2 } }),
    file: rows({ A1: { quantity: 5, note: "y" }, C1: { quantity: 9 } }),
  });
  const conflict = changeId("conflict", "A1", "quantity");

  it("ziddiyat hal qilinmasa hech narsa qabul qilinmaydi", () => {
    expect(acceptPlan(result, { accepted: new Set(), conflicts: new Map() })).toBeNull();
  });

  it("faqat belgilangani bajariladi", () => {
    const accepted = acceptPlan(result, {
      accepted: new Set([changeId("change", "A1", "note"), changeId("remove", "B1")]),
      conflicts: new Map([[conflict, "system"]]),
    });
    expect(accepted).toEqual({
      changes: new Map([["A1", { note: "y" }]]),
      added: new Map(),
      removed: ["B1"],
    });
    const file = acceptPlan(result, {
      accepted: new Set([changeId("add", "C1")]),
      conflicts: new Map([[conflict, "file"]]),
    });
    expect(file?.changes.get("A1")).toEqual({ quantity: 5 });
    expect(file?.added.get("C1")).toMatchObject({ quantity: 9 });
  });
});

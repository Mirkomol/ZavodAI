import {
  type CellValue,
  type Field,
  isBlank,
  type Problem,
  parseField,
  type RowValues,
} from "./values";

export interface FileRow {
  /** Exceldagi qator raqami: xodim xatoni faylidan topa olishi uchun. */
  row: number;
  code: CellValue;
  cells: RowValues;
}

export interface FieldChange {
  code: string;
  field: string;
  system: CellValue;
  file: CellValue;
}

export interface FieldConflict extends FieldChange {
  /** Fayl chiqarilgan paytdagi qiymat. */
  base: CellValue;
}

export interface ImportPlan {
  changes: FieldChange[];
  conflicts: FieldConflict[];
  added: { code: string; values: RowValues }[];
  removed: { code: string; changedInSystem: boolean }[];
  problems: { row: number; code: string | null; field: string | null; problem: Problem }[];
  unchanged: number;
}

export interface MergeInput {
  fields: Field[];
  /** Fayl chiqarilgan paytdagi holat. Begona fayl uchun null: unda ziddiyatni aniqlab bölmaydi. */
  base: Map<string, RowValues> | null;
  current: Map<string, RowValues>;
  file: FileRow[];
  allowAdd: boolean;
  allowRemove: boolean;
  /** Yozuvni tizim kodiga aylantiradi (masalan SAP kodidan). Nomalum bölsa null. */
  resolveCode: (code: string) => string | null;
  /** Yangi qator faqat katalogda bor detalga ochiladimi. */
  requireKnownCode: boolean;
  /** Özgarishdan keyingi butun qatorni tekshiradi. */
  validate?: (values: RowValues) => Problem | null;
}

const same = (a: CellValue, b: CellValue) => a === b;

/**
 * Uch tomonlama solishtirish: chiqarilgan payt, Excel va hozirgi tizim.
 * Faqat Excelda özgargani taklif böladi, faqat tizimda özgargani joyida qoladi,
 * ikkalasida har xil özgargani ziddiyat: uni odam hal qiladi.
 */
export function planImport(input: MergeInput): ImportPlan {
  const { base, current, resolveCode } = input;
  const fields = input.fields.filter((field) => field.editable);
  const plan: ImportPlan = {
    changes: [],
    conflicts: [],
    added: [],
    removed: [],
    problems: [],
    unchanged: 0,
  };

  const rows = input.file
    .filter((row) => !isBlank(row.code) || Object.values(row.cells).some((cell) => !isBlank(cell)))
    .map((row) => {
      const written = isBlank(row.code) ? null : String(row.code).trim().toUpperCase();
      return { ...row, known: written && resolveCode(written), written };
    });
  const counts = new Map<string, number>();
  for (const row of rows) {
    const code = row.known ?? row.written;
    if (code) counts.set(code, (counts.get(code) ?? 0) + 1);
  }

  for (const { row, cells, known, written } of rows) {
    const code = known ?? written;
    const report = (problem: Problem, field: string | null = null) =>
      plan.problems.push({ row, code, field, problem });
    if (!code) {
      report("codeMissing");
      continue;
    }
    // Qaysi biri töğriligini tizim bilmaydi, shuning uchun takror qatorlarning hech biri olinmaydi.
    if ((counts.get(code) ?? 0) > 1) {
      report("duplicate");
      continue;
    }

    const system = current.get(code);
    const exported = base?.get(code);
    if (!system) {
      if (exported) report("deletedInSystem");
      else if (!input.allowAdd) report("notInList");
      else if (input.requireKnownCode && !known) report("unknownCode");
      else if (code.length < 2 || code.length > 40) report("badCode");
      else addRow(code, cells, report);
      continue;
    }

    const changes: FieldChange[] = [];
    const conflicts: FieldConflict[] = [];
    let broken = false;
    for (const field of fields) {
      if (!(field.key in cells)) continue;
      const parsed = parseField(field, cells[field.key] ?? null);
      if ("problem" in parsed) {
        report(parsed.problem, field.key);
        broken = true;
        continue;
      }
      const file = parsed.value;
      const now = system[field.key] ?? null;
      const before = exported?.[field.key] ?? null;
      if (file === null) {
        // Begona faylda bösh katak "nomalum" degani, öchirish emas.
        if (!base) continue;
        if (!field.nullable) {
          if (before !== null) {
            report("empty", field.key);
            broken = true;
          }
          continue;
        }
      }
      if (same(file, now)) continue;
      if (exported && same(file, before)) continue;
      const change = { code, field: field.key, system: now, file };
      if (base && !(exported && same(now, before))) conflicts.push({ ...change, base: before });
      else changes.push(change);
    }

    const touched = [...changes, ...conflicts];
    if (touched.length === 0) {
      if (!broken) plan.unchanged += 1;
      continue;
    }
    const merged = {
      ...system,
      ...Object.fromEntries(touched.map(({ field, file }) => [field, file])),
    };
    const problem = input.validate?.(merged);
    if (problem) {
      report(problem);
      continue;
    }
    plan.changes.push(...changes);
    plan.conflicts.push(...conflicts);
  }

  if (base && input.allowRemove) {
    for (const [code, exported] of base) {
      const system = current.get(code);
      if (!system || counts.has(code)) continue;
      const changedInSystem = fields.some(
        ({ key }) => !same(system[key] ?? null, exported[key] ?? null),
      );
      plan.removed.push({ code, changedInSystem });
    }
  }
  return plan;

  function addRow(
    code: string,
    cells: RowValues,
    report: (problem: Problem, field?: string | null) => void,
  ) {
    const values: RowValues = {};
    let valid = true;
    for (const field of fields) {
      const parsed = parseField(field, cells[field.key] ?? null);
      if ("problem" in parsed) {
        report(parsed.problem, field.key);
        valid = false;
      } else if (parsed.value === null && field.required) {
        report("empty", field.key);
        valid = false;
      } else {
        values[field.key] = parsed.value;
      }
    }
    if (valid) plan.added.push({ code, values });
  }
}

export type Side = "file" | "system";

export interface Decisions {
  /** Belgilangan özgarish, yangi va olib tashlanadigan qatorlar: `changeId` kalitlari. */
  accepted: ReadonlySet<string>;
  conflicts: ReadonlyMap<string, Side>;
}

export const changeId = (
  kind: "change" | "add" | "remove" | "conflict",
  code: string,
  field = "",
) => [kind, code, field].join("|");

export interface Accepted {
  changes: Map<string, RowValues>;
  added: Map<string, RowValues>;
  removed: string[];
}

/** Xodimning tanlovini bajariladigan özgarishga aylantiradi. Hal qilinmagan ziddiyat qolsa null. */
export function acceptPlan(plan: ImportPlan, decisions: Decisions): Accepted | null {
  const changes = new Map<string, RowValues>();
  const take = ({ code, field, file }: FieldChange) =>
    changes.set(code, { ...changes.get(code), [field]: file });
  for (const change of plan.changes) {
    if (decisions.accepted.has(changeId("change", change.code, change.field))) take(change);
  }
  for (const conflict of plan.conflicts) {
    const side = decisions.conflicts.get(changeId("conflict", conflict.code, conflict.field));
    if (!side) return null;
    if (side === "file") take(conflict);
  }
  return {
    changes,
    added: new Map(
      plan.added
        .filter(({ code }) => decisions.accepted.has(changeId("add", code)))
        .map(({ code, values }) => [code, values]),
    ),
    removed: plan.removed
      .filter(({ code }) => decisions.accepted.has(changeId("remove", code)))
      .map(({ code }) => code),
  };
}

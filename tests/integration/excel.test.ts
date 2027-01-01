import { eq, sql } from "drizzle-orm";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { auditLog } from "@/modules/audit/schema";
import { getItem, getProduct, setBomLine } from "@/modules/catalog/service";
import { changeId, type Side } from "@/modules/excel/domain/merge";
import { excelExports, excelImports } from "@/modules/excel/schema";
import {
  applyImport,
  createImport,
  describeMapping,
  discardImport,
  exportWorkbook,
  getImport,
  listImports,
  purgeExcel,
  reviewImport,
  saveMapping,
} from "@/modules/excel/service";
import type { Role } from "@/modules/identity/roles";
import { applyMovement, listStock } from "@/modules/inventory/service";
import { telegramLinks } from "@/modules/notifications/schema";
import {
  addLine,
  advance,
  createManual,
  getRequisition,
  saveLines,
} from "@/modules/requisitions/service";
import { createBot } from "@/modules/telegram/bot";
import { useTestDatabase } from "../helpers/database";
import { editWorkbook, foreignWorkbook } from "../helpers/excel";
import { fixtures, unique } from "../helpers/fixtures";

const TZ = "Asia/Tashkent";
const t = useTestDatabase();
const make = fixtures(t);

const codeOf = async (itemId: string) => (await getItem(t.as("planner"), itemId)).code;
const load = (id: string) => getRequisition(t.as("director"), id);
const upload = (role: Role, content: Uint8Array, name = "fayl.xlsx") =>
  createImport(t.as(role), { name, content });

/** Körib chiqish oynasidagi hamma belgini qöyib tasdiqlaydi. */
async function accept(role: Role, id: string, side: Side = "file", removals = true) {
  const { plan, fingerprint } = await reviewImport(t.as(role), id);
  return applyImport(t.as(role), {
    id,
    fingerprint,
    accepted: new Set([
      ...plan.changes.map(({ code, field }) => changeId("change", code, field)),
      ...plan.added.map(({ code }) => changeId("add", code)),
      ...(removals ? plan.removed.map(({ code }) => changeId("remove", code)) : []),
    ]),
    conflicts: new Map(
      plan.conflicts.map(({ code, field }) => [changeId("conflict", code, field), side]),
    ),
  });
}

async function draft(quantities: number[]) {
  const id = await createManual(t.as("planner"), { note: null });
  const codes: string[] = [];
  for (const quantity of quantities) {
    const itemId = await make.item();
    codes.push(await codeOf(itemId));
    await addLine(t.as("planner"), { id, version: (await load(id)).version, itemId, quantity });
  }
  return { id, codes: codes as [string, string, string] };
}
const step = async (role: Role, id: string) =>
  advance(t.as(role), { id, version: (await load(id)).version }, TZ);
const quantities = async (id: string) =>
  Object.fromEntries((await load(id)).lines.map((line) => [line.code, line.quantity]));

describe("öz eksportimiz", () => {
  it("özgarmagan fayl qaytsa, hech qanday farq chiqmaydi", async () => {
    await make.item({ onHand: 12.5, minStock: 3 });
    for (const [role, kind] of [
      ["planner", "items"],
      ["warehouse", "stock"],
    ] as const) {
      for (const locale of ["uz", "ru"] as const) {
        const { content } = await exportWorkbook(t.as(role), kind, null, locale);
        const { plan } = await reviewImport(t.as(role), await upload(role, content));
        expect(plan).toMatchObject({
          changes: [],
          conflicts: [],
          added: [],
          removed: [],
          problems: [],
        });
        expect(plan.unchanged).toBeGreaterThan(0);
      }
    }
  });

  it("qator qöshish, özgartirish va öchirish zayavkaga ötadi", async () => {
    const { id, codes } = await draft([2, 3, 4]);
    const added = await codeOf(await make.item());
    const { content } = await exportWorkbook(t.as("planner"), "requisition", id, "uz");
    const edited = await editWorkbook(content, (sheet) => {
      sheet.set(codes[0], "Miqdor", 20);
      sheet.add({ Kod: added, Miqdor: 7 });
      sheet.remove(codes[1]);
    });
    const importId = await upload("planner", edited);
    expect(await quantities(id)).toEqual({ [codes[0]]: 2, [codes[1]]: 3, [codes[2]]: 4 });
    expect(await accept("planner", importId)).toBe(`/requisitions/${id}`);
    expect(await quantities(id)).toEqual({ [codes[0]]: 20, [codes[2]]: 4, [added]: 7 });

    await expect(accept("planner", importId)).rejects.toMatchObject({ code: "conflict" });
    const [log] = await t.db.select().from(auditLog).where(eq(auditLog.entityId, importId));
    expect(log).toMatchObject({
      action: "excel.imported",
      actorId: "planner",
      details: { changed: 1, added: 1, removed: 1 },
    });
  });

  it.each([
    ["file", 20],
    ["system", 9],
  ] as const)("ziddiyatda odam %s tomonini tanlaydi", async (side, expected) => {
    const { id, codes } = await draft([2, 3]);
    const { content } = await exportWorkbook(t.as("planner"), "requisition", id, "ru");
    const { version, lines } = await load(id);
    const change = (code: string, quantity: number) => ({
      lineId: lines.find((line) => line.code === code)?.id ?? "",
      quantity,
    });
    await saveLines(t.as("planner"), {
      id,
      version,
      lines: [change(codes[0], 9), change(codes[1], 30)],
    });

    const edited = await editWorkbook(content, (sheet) => sheet.set(codes[0], "Количество", 20));
    const importId = await upload("planner", edited);
    const { plan, fingerprint } = await reviewImport(t.as("planner"), importId);
    expect(plan.conflicts).toEqual([
      { code: codes[0], field: "quantity", base: 2, file: 20, system: 9 },
    ]);
    // Ikkinchi qator faqat tizimda özgargan: eski fayl uni ortga qaytarmaydi.
    expect(plan.changes).toEqual([]);
    await expect(
      applyImport(t.as("planner"), {
        id: importId,
        fingerprint,
        accepted: new Set(),
        conflicts: new Map(),
      }),
    ).rejects.toMatchObject({ code: "decisionMissing" });

    if (side === "file") await accept("planner", importId, side);
    else {
      await expect(accept("planner", importId, side)).rejects.toMatchObject({
        code: "nothingSelected",
      });
    }
    expect(await quantities(id)).toEqual({ [codes[0]]: expected, [codes[1]]: 30 });
  });

  it("röyxat ochilgandan keyin tizim özgarsa, eski qaror qöllanmaydi", async () => {
    const { id, codes } = await draft([2, 3]);
    const { content } = await exportWorkbook(t.as("planner"), "requisition", id, "uz");
    const edited = await editWorkbook(content, (sheet) => sheet.set(codes[0], "Miqdor", 20));
    const importId = await upload("planner", edited);
    const { fingerprint } = await reviewImport(t.as("planner"), importId);
    const { version, lines } = await load(id);
    await saveLines(t.as("planner"), {
      id,
      version,
      lines: lines.map((line) => ({ lineId: line.id, quantity: 11 })),
    });
    await expect(
      applyImport(t.as("planner"), {
        id: importId,
        fingerprint,
        accepted: new Set([changeId("change", codes[0], "quantity")]),
        conflicts: new Map(),
      }),
    ).rejects.toMatchObject({ code: "conflict" });
    expect((await quantities(id))[codes[0]]).toBe(11);
  });

  it("bir xil import bir vaqtda ikki marta tasdiqlansa, bittasi ötadi", async () => {
    const { id, codes } = await draft([2]);
    const { content } = await exportWorkbook(t.as("planner"), "requisition", id, "uz");
    const edited = await editWorkbook(content, (sheet) => sheet.set(codes[0], "Miqdor", 5));
    const importId = await upload("planner", edited);
    const results = await Promise.allSettled([
      accept("planner", importId),
      accept("planner", importId),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.find((result) => result.status === "rejected")).toMatchObject({
      reason: { code: "conflict" },
    });
    expect((await quantities(id))[codes[0]]).toBe(5);
  });

  it("boshqa bosqichga ötgan zayavkani Excel orqali özgartirib bölmaydi", async () => {
    const { id, codes } = await draft([2]);
    const { content } = await exportWorkbook(t.as("planner"), "requisition", id, "uz");
    const edited = await editWorkbook(content, (sheet) => sheet.set(codes[0], "Miqdor", 50));
    const importId = await upload("planner", edited);
    await step("planner", id);
    await expect(reviewImport(t.as("planner"), importId)).rejects.toMatchObject({
      code: "excelNotEditable",
    });
    expect((await quantities(id))[codes[0]]).toBe(2);
  });

  it("snabjeniye taklifni Excelda töldiradi, yarim taklif qabul qilinmaydi", async () => {
    const { id, codes } = await draft([2, 3]);
    await step("planner", id);
    await step("director", id);
    await step("engineer", id);
    const supplierId = await make.supplier();
    const [supplier] = (
      await t.db.execute<{ name: string }>(sql`select name from suppliers where id = ${supplierId}`)
    ).rows;
    const { content } = await exportWorkbook(t.as("procurement"), "requisition", id, "uz");
    const edited = await editWorkbook(content, (sheet) => {
      sheet.set(codes[0], "Yetkazib beruvchi", supplier?.name ?? "");
      sheet.set(codes[0], "Birlik narxi", 1500.5);
      sheet.set(codes[0], "Valyuta", "usd");
      sheet.set(codes[0], "Muddat, kun", 15);
      sheet.set(codes[1], "Birlik narxi", 10);
    });
    const importId = await upload("procurement", edited);
    const { plan, fingerprint } = await reviewImport(t.as("procurement"), importId);
    expect(plan.problems).toEqual([
      { row: 3, code: codes[1], field: null, problem: "quoteIncomplete" },
    ]);

    // Narx belgilanmay qolsa 0 bölib yozilmaydi, butun import rad etiladi.
    await expect(
      applyImport(t.as("procurement"), {
        id: importId,
        fingerprint,
        accepted: new Set(
          ["supplier", "currency", "leadTimeDays"].map((key) => changeId("change", codes[0], key)),
        ),
        conflicts: new Map(),
      }),
    ).rejects.toMatchObject({ code: "quoteIncomplete" });
    expect((await load(id)).lines[0]).toMatchObject({ unitPrice: null, supplierId: null });

    await accept("procurement", importId);
    expect((await load(id)).lines[0]).toMatchObject({
      supplierId,
      unitPrice: 1500.5,
      currency: "USD",
      leadTimeDays: 15,
    });
  });

  it("narx ruxsati yöq xodimning faylida narx ustuni bölmaydi", async () => {
    const { id } = await draft([1]);
    const headers = async (role: Role) => {
      const { content } = await exportWorkbook(t.as(role), "requisition", id, "uz");
      const book = new ExcelJS.Workbook();
      await book.xlsx.load(content.buffer);
      return book.worksheets[0]?.getRow(1).values;
    };
    expect(await headers("finance")).toContain("Birlik narxi");
    expect(await headers("warehouse")).not.toContain("Birlik narxi");
  });

  it("sklad sanoği qoldiqni farq böyicha tuzatadi, orada kelgan yuk ziddiyat böladi", async () => {
    const itemId = await make.item({ onHand: 10 });
    const code = await codeOf(itemId);
    const { content } = await exportWorkbook(t.as("warehouse"), "stock", null, "uz");
    await applyMovement(t.as("warehouse"), { itemId, kind: "receipt", change: 5 });
    const edited = await editWorkbook(content, (sheet) => sheet.set(code, "Skladdagi miqdor", 8));
    const importId = await upload("warehouse", edited);
    const { plan } = await reviewImport(t.as("warehouse"), importId);
    expect(plan.conflicts).toEqual([{ code, field: "onHand", base: 10, file: 8, system: 15 }]);
    await accept("warehouse", importId);
    const stock = await listStock(t.as("warehouse"));
    expect(stock.find((row) => row.code === code)?.onHand).toBe(8);
  });

  it("formula bilan boshlangan nom Excelda formulaga aylanmaydi", async () => {
    const itemId = await make.item();
    await t.db.execute(sql`update items set name = '=1+1' where id = ${itemId}`);
    const code = await codeOf(itemId);
    const { content } = await exportWorkbook(t.as("planner"), "items", null, "uz");
    await editWorkbook(content, ({ raw }) => {
      let name: unknown;
      raw.eachRow((row) => {
        if (row.getCell(1).value === code) name = row.getCell(2).value;
      });
      expect(name).toBe("=1+1");
    });
  });
});

describe("begona fayl", () => {
  const legacy = (rows: (string | number | null)[][]) =>
    foreignWorkbook([
      ["Заявка на материалы", null, null, null],
      ["от 12.01.2027"],
      [],
      ["№", "Артикул", "Наименование", "Кол-во, шт"],
      ...rows,
      ["Итого", null, null, null],
    ]);

  it("ustunlar moslanadi, yangi zayavka ochiladi va shakl eslab qolinadi", async () => {
    const [first, second] = [await codeOf(await make.item()), await codeOf(await make.item())];
    const content = await legacy([
      [1, first.toLowerCase(), "Motor", "1 250,5"],
      [2, second, "Kabel", 4],
      [3, "YOQ-BUNDAY", "Nomalum", 1],
    ]);
    const importId = await upload("planner", content, "Zayavka yanvar.xlsx");
    const mapping = await describeMapping(t.as("planner"), importId, {});
    expect(mapping).toMatchObject({
      kind: "newRequisition",
      headerRow: 3,
      columns: { code: 1, quantity: 3 },
      remembered: false,
    });
    await saveMapping(t.as("planner"), { ...mapping, id: importId, columns: mapping.columns });

    const { plan } = await reviewImport(t.as("planner"), importId);
    expect(plan.added.map(({ code, values }) => [code, values.quantity])).toEqual([
      [first, 1250.5],
      [second, 4],
    ]);
    expect(plan.problems).toEqual([
      { row: 7, code: "YOQ-BUNDAY", field: null, problem: "unknownCode" },
    ]);
    const href = await accept("planner", importId);
    const id = href.split("/").at(-1) ?? "";
    expect(await quantities(id)).toEqual({ [first]: 1250.5, [second]: 4 });
    expect((await load(id)).note).toBe("Zayavka yanvar.xlsx");

    const next = await upload("planner", await legacy([[1, first, "Motor", 2]]));
    expect((await describeMapping(t.as("planner"), next, {})).remembered).toBe(true);
  });

  it("SAP eksporti SAP kodi orqali topiladi", async () => {
    const itemId = await make.item({ onHand: 1 });
    const sapCode = unique("1000");
    await t.db.execute(sql`update items set sap_code = ${sapCode} where id = ${itemId}`);
    const content = await foreignWorkbook([
      ["Материал", "Краткий текст материала", "Свободно используемый"],
      [sapCode, "Motor", 42],
    ]);
    const importId = await upload("warehouse", content);
    const mapping = await describeMapping(t.as("warehouse"), importId, { kind: "stock" });
    expect(mapping.columns).toEqual({ code: 0, onHand: 2 });
    await saveMapping(t.as("warehouse"), { ...mapping, id: importId });
    await accept("warehouse", importId);
    const stock = await listStock(t.as("warehouse"));
    expect(stock.find((row) => row.id === itemId)?.onHand).toBe(42);
  });

  it("BOM fayli faqat bor detallarni yangilaydi, yozilmaganini öchirmaydi", async () => {
    const [a, b] = [await make.item(), await make.item()];
    const { productId } = await make.order({ [a]: 2 });
    await setBomLine(t.as("planner"), { productId, itemId: b, quantity: 5 });
    const content = await foreignWorkbook([
      ["Kod", "Miqdori"],
      [await codeOf(a), 3],
    ]);
    const importId = await upload("engineer", content);
    const mapping = await describeMapping(t.as("engineer"), importId, { kind: "bom" });
    await expect(saveMapping(t.as("engineer"), { ...mapping, id: importId })).rejects.toMatchObject(
      { code: "invalidInput" },
    );
    await saveMapping(t.as("engineer"), { ...mapping, id: importId, entityId: productId });
    await accept("engineer", importId);
    const { lines } = await getProduct(t.as("engineer"), productId);
    expect(lines.map((line) => line.quantity).sort()).toEqual([3, 5]);
  });

  it("katalogga yangi detal qöshiladi, bitta xato bölsa hech biri yozilmaydi", async () => {
    const existing = await make.item();
    await t.db.execute(sql`update items set sap_code = 'BAND-1' where id = ${existing}`);
    const [good, bad] = [unique("YANGI"), unique("YANGI")];
    const file = (sap: string) =>
      foreignWorkbook([
        ["Kod", "Nomi", "Bölim", "Birlik", "SAP kodi"],
        [good, "Yangi detal", "Sinov", "шт", null],
        [bad, "Yana biri", "Sinov", "dona", sap],
      ]);
    const run = async (sap: string) => {
      const id = await upload("planner", await file(sap));
      const mapping = await describeMapping(t.as("planner"), id, { kind: "items" });
      await saveMapping(t.as("planner"), { ...mapping, id });
      return accept("planner", id);
    };
    const count = async () =>
      (await listStock(t.as("planner"))).filter((row) => [good, bad].includes(row.code)).length;
    await expect(run("BAND-1")).rejects.toMatchObject({ code: "duplicateCode" });
    expect(await count()).toBe(0);
    await run(unique("BOSH"));
    expect(await count()).toBe(2);
  });

  it("majburiy ustun tanlanmasa yoki bittasi ikki marta tanlansa rad etiladi", async () => {
    const importId = await upload("planner", await legacy([[1, "X", "Y", 1]]));
    const base = { id: importId, kind: "newRequisition", sheet: 0, headerRow: 3 } as const;
    await expect(
      saveMapping(t.as("planner"), { ...base, columns: { code: 1 } }),
    ).rejects.toMatchObject({ code: "columnsMissing" });
    await expect(
      saveMapping(t.as("planner"), { ...base, columns: { code: 1, quantity: 1 } }),
    ).rejects.toMatchObject({ code: "columnsRepeated" });
  });
});

describe("xavfsizlik", () => {
  it("Excel bölmagan, buzilgan va juda katta ochiladigan fayl rad etiladi", async () => {
    const good = await foreignWorkbook([["Kod", "Miqdor"]]);
    const bomb = new Uint8Array(good);
    const view = new DataView(bomb.buffer);
    for (let offset = 0; offset + 46 < bomb.length; offset++) {
      if (view.getUint32(offset, true) === 0x02014b50) {
        view.setUint32(offset + 24, 0xf0000000, true);
        break;
      }
    }
    for (const content of [
      new TextEncoder().encode("Kod;Miqdor"),
      good.slice(0, 200),
      new Uint8Array(),
      bomb,
    ]) {
      await expect(upload("planner", content)).rejects.toMatchObject({ code: "badWorkbook" });
    }
  });

  it("import faqat yuklagan xodimga körinadi", async () => {
    const importId = await upload(
      "planner",
      await foreignWorkbook([
        ["Kod", "Miqdor"],
        ["A1", 1],
      ]),
    );
    await expect(getImport(t.as("director"), importId)).rejects.toMatchObject({ code: "notFound" });
    await expect(describeMapping(t.as("warehouse"), importId, {})).rejects.toMatchObject({
      code: "notFound",
    });
    expect((await listImports(t.as("director"))).map((row) => row.id)).not.toContain(importId);
    await discardImport(t.as("director"), importId);
    await expect(getImport(t.as("planner"), importId)).resolves.toMatchObject({ id: importId });
    await discardImport(t.as("planner"), importId);
    await expect(getImport(t.as("planner"), importId)).rejects.toMatchObject({ code: "notFound" });
  });

  it("ruxsatsiz rol begona fayl yuklay olmaydi va boshqa tur tanlay olmaydi", async () => {
    const content = await foreignWorkbook([
      ["Kod", "Miqdor"],
      ["A1", 1],
    ]);
    await expect(upload("finance", content)).rejects.toMatchObject({ code: "forbidden" });
    const importId = await upload("warehouse", content);
    await expect(
      saveMapping(t.as("warehouse"), {
        id: importId,
        kind: "items",
        sheet: 0,
        headerRow: 0,
        columns: { code: 0, name: 1 },
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });

  it("ruxsati yöq xodim birovning eksportini qaytarib özgartira olmaydi", async () => {
    const itemId = await make.item({ onHand: 3 });
    const code = await codeOf(itemId);
    const { content } = await exportWorkbook(t.as("warehouse"), "stock", null, "uz");
    const edited = await editWorkbook(content, (sheet) => sheet.set(code, "Skladdagi miqdor", 99));
    const importId = await upload("planner", edited);
    await expect(reviewImport(t.as("planner"), importId)).rejects.toMatchObject({
      code: "excelNotEditable",
    });
  });

  it("eski fayllar tozalanadi, ishlatilayotgan asos qoladi", async () => {
    const { id, codes } = await draft([2]);
    const { content } = await exportWorkbook(t.as("planner"), "requisition", id, "uz");
    const edited = await editWorkbook(content, (sheet) => sheet.set(codes[0], "Miqdor", 5));
    const [fresh, old] = [await upload("planner", edited), await upload("planner", edited)];
    const { exportId } = await getImport(t.as("planner"), fresh);
    await t.db.update(excelExports).set({ createdAt: new Date("2020-01-01") });
    await t.db
      .update(excelImports)
      .set({ createdAt: new Date("2020-01-01") })
      .where(eq(excelImports.id, old));
    await purgeExcel(t.db);
    const left = await t.db.select({ id: excelImports.id }).from(excelImports);
    expect(left.map((row) => row.id)).toContain(fresh);
    expect(left.map((row) => row.id)).not.toContain(old);
    const bases = await t.db.select({ id: excelExports.id }).from(excelExports);
    expect(bases.map((row) => row.id)).toContain(exportId);
  });
});

describe("Telegram orqali", () => {
  it("yuborilgan fayl körib chiqishga tushadi, boshqa format rad etiladi", async () => {
    await t.db.insert(telegramLinks).values({ userId: "planner", chatId: "777", locale: "uz" });
    const { id, codes } = await draft([2]);
    const { content } = await exportWorkbook(t.as("planner"), "requisition", id, "uz");
    const edited = await editWorkbook(content, (sheet) => sheet.set(codes[0], "Miqdor", 6));
    const replies: string[] = [];
    const bot = createBot({
      token: "1:sinov",
      db: t.db,
      timeZone: TZ,
      appUrl: "http://zavod.test",
      downloadFile: async () => edited,
      botInfo: { id: 1, is_bot: true, first_name: "b", username: "b_bot" } as never,
    });
    bot.api.config.use(async (_previous, method, payload) => {
      if (method === "sendMessage") replies.push(String((payload as { text: string }).text));
      return { ok: true, result: true } as never;
    });
    const send = (file_name: string, file_size: number) =>
      bot.handleUpdate({
        update_id: replies.length + 1,
        message: {
          message_id: 1,
          date: 1,
          chat: { id: 777, type: "private", first_name: "P" },
          from: { id: 777, is_bot: false, first_name: "P" },
          document: { file_id: "f", file_unique_id: "u", file_name, file_size },
        },
      });
    await send("rasm.pdf", 100);
    await send("katta.xlsx", 50_000_000);
    await send("zayavka.xlsx", edited.byteLength);
    expect(replies[0]).toContain(".xlsx");
    expect(replies[1]).toBe(replies[0]);
    const importId = replies[2]?.match(/\/excel\/([\w-]+)$/)?.[1] ?? "";
    expect((await reviewImport(t.as("planner"), importId)).plan.changes).toHaveLength(1);
    expect((await quantities(id))[codes[0]]).toBe(2);
  });
});

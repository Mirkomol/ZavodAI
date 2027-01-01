import { describe, expect, it } from "vitest";
import { type CheckInput, checkRequisition } from "./requisition-check";

const line = (itemId: string, quantity: number, extra = {}) => ({
  itemId,
  quantity,
  unit: "pcs" as const,
  leadTimeDays: null,
  ...extra,
});
const check = (input: Partial<CheckInput>) =>
  checkRequisition({
    source: "order",
    today: "2027-01-01",
    orderDueDate: null,
    lines: [],
    needed: new Map(),
    spare: new Map(),
    duplicates: new Map(),
    history: new Map(),
    ...input,
  }).map(({ kind, itemId, expected }) => [kind, itemId, expected]);

describe("zayavka tekshiruvi", () => {
  it("unutilgan, kam va ortiqcha miqdor ajratiladi", () => {
    const needed = new Map([
      ["unutilgan", 4],
      ["yetarli", 0],
      ["kam", 10],
      ["ortiqcha", 10],
      ["qadoq", 10],
    ]);
    const lines = [line("kam", 8), line("ortiqcha", 12), line("qadoq", 11), line("keraksiz", 1)];
    expect(check({ needed, lines })).toEqual([
      ["forgotten", "unutilgan", 4],
      ["short", "kam", 10],
      ["excess", "ortiqcha", 10],
      ["excess", "keraksiz", 0],
    ]);
  });

  it("qölda ochilgan zayavkada detal sklad zaxirasidan yetsa aytiladi", () => {
    const spare = new Map([
      ["bor", 20],
      ["yetmaydi", 4],
    ]);
    const lines = [line("bor", 5), line("yetmaydi", 5)];
    expect(check({ source: "manual", spare, lines })).toEqual([["alreadyHave", "bor", 20]]);
  });

  it("odatdan uch barobar farq, kamida uchta avvalgi zayavka bölsa topiladi", () => {
    const history = new Map([
      ["kop", [10, 12, 11]],
      ["kam", [30, 30, 30, 30]],
      ["odatiy", [10, 12, 11]],
      ["tarixsiz", [1, 1]],
    ]);
    const lines = [line("kop", 110), line("kam", 10), line("odatiy", 20), line("tarixsiz", 50)];
    expect(check({ source: "manual", history, lines })).toEqual([
      ["unusual", "kop", 11],
      ["unusual", "kam", 30],
    ]);
    // Buyurtma zayavkasida miqdor lift soniga boğliq, tarix bilan solishtirilmaydi.
    expect(check({ history, lines: [line("kop", 110)], needed: new Map([["kop", 110]]) })).toEqual(
      [],
    );
  });

  it("dona kasr bölsa va detal buyurtma muddatidan keyin kelsa ogohlantiriladi", () => {
    const needed = new Map([
      ["a", 2.5],
      ["b", 1],
    ]);
    const lines = [
      line("a", 2.5),
      line("b", 1, { leadTimeDays: 30 }),
      line("c", 0.5, { unit: "m" }),
    ];
    expect(
      check({ needed: needed.set("c", 0.5), lines, orderDueDate: "2027-01-20" }).map(
        ([kind, id]) => [kind, id],
      ),
    ).toEqual([
      ["late", "b"],
      ["fractional", "a"],
    ]);
  });
});

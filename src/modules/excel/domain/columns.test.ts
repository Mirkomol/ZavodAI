import { describe, expect, it } from "vitest";
import { findHeaderRow, guessColumns, headerSignature } from "./columns";

describe("begona fayl ustunlari", () => {
  const sheet = {
    name: "Лист1",
    rows: [
      ["Заявка на материалы", null, null, null],
      ["от 12.01.2027", null, null, null],
      [null, null, null, null],
      ["№", "Артикул", "Наименование", "Кол-во, шт"],
      [1, "MTR-630", "Мотор", 2],
    ],
  };

  it("sarlavha nom va sana qatorlaridan keyin topiladi", () =>
    expect(findHeaderRow(sheet)).toBe(3));

  it("ustunlar ruscha nomidan taxmin qilinadi", () =>
    expect(guessColumns(sheet.rows[3] ?? [], ["code", "name", "quantity"])).toEqual({
      code: 1,
      name: 2,
      quantity: 3,
    }));

  it("bitta ustun ikki maydonga berilmaydi", () => {
    const guess = guessColumns(["SAP kodi", "Kod", "Nomi"], ["code", "sapCode", "name"], {
      code: "Kod",
      sapCode: "SAP kodi",
    });
    expect(guess).toEqual({ code: 1, sapCode: 0, name: 2 });
  });

  it("shakl bir xil bölsa imzo ham bir xil", () => {
    expect(headerSignature(["Kod", "Miqdori"])).toBe(headerSignature([" KOD ", "miqdori:"]));
    expect(headerSignature(["Kod", "Miqdor"])).not.toBe(headerSignature(["Miqdor", "Kod"]));
  });
});

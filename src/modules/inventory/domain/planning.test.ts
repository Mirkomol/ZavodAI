import { describe, expect, it } from "vitest";
import { freeStock, orderShortage, replenishment, stockStatus } from "./planning";

const position = (values: Partial<Parameters<typeof replenishment>[0]>) => ({
  onHand: 0,
  reserved: 0,
  incoming: 0,
  minStock: 0,
  ...values,
});

describe("orderShortage", () => {
  it("sklad bösh bölsa hammasi sotib olinadi", () => {
    expect(orderShortage(10, position({ reserved: 10 }))).toBe(10);
  });

  it("skladdagi qoldiq ayiriladi", () => {
    expect(orderShortage(10, position({ onHand: 4, reserved: 10 }))).toBe(6);
  });

  it("boshqa buyurtma uchun band qoldiq hisobga olinmaydi", () => {
    expect(orderShortage(10, position({ onHand: 8, reserved: 18 }))).toBe(10);
  });

  it("yöldagi miqdor qayta buyurtma qilinmaydi", () => {
    expect(orderShortage(10, position({ onHand: 2, incoming: 8, reserved: 10 }))).toBe(0);
  });

  it("boshqa buyurtmalarning yetishmovchiligi bu buyurtmaga yuklanmaydi", () => {
    expect(orderShortage(10, position({ reserved: 500 }))).toBe(10);
  });

  it("kasr miqdorlarda yaxlitlash xatosi yöq", () => {
    expect(orderShortage(0.3, position({ onHand: 0.1, reserved: 0.3 }))).toBe(0.2);
  });
});

describe("replenishment", () => {
  it("minimal qoldiqqacha töldiradi", () => {
    expect(replenishment(position({ onHand: 3, minStock: 10 }))).toBe(7);
  });

  it("buyurtmalar yetishmovchiligini ham qoplaydi", () => {
    expect(replenishment(position({ onHand: 3, reserved: 5, minStock: 10 }))).toBe(12);
  });

  it("yetarli bölsa nol", () => {
    expect(replenishment(position({ onHand: 3, incoming: 20, minStock: 10 }))).toBe(0);
  });
});

describe("stockStatus", () => {
  it("erkin qoldiq manfiy bölsa yetishmayapti", () => {
    expect(freeStock({ onHand: 2, reserved: 5 })).toBe(-3);
    expect(stockStatus(position({ onHand: 2, reserved: 5 }))).toBe("short");
  });

  it("minimal darajadan past bölsa kam, teng bölsa yetarli", () => {
    expect(stockStatus(position({ onHand: 9, minStock: 10 }))).toBe("low");
    expect(stockStatus(position({ onHand: 10, minStock: 10 }))).toBe("ok");
  });
});

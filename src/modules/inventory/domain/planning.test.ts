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
  const supply = (values: Partial<Parameters<typeof orderShortage>[1]>) => ({
    onHand: 0,
    incoming: 0,
    reservedAhead: 0,
    ...values,
  });

  it("sklad bösh bölsa hammasi sotib olinadi", () => {
    expect(orderShortage(10, supply({}))).toBe(10);
  });

  it("skladdagi va yöldagi miqdor ayiriladi", () => {
    expect(orderShortage(10, supply({ onHand: 4 }))).toBe(6);
    expect(orderShortage(10, supply({ onHand: 2, incoming: 8 }))).toBe(0);
  });

  it("muddati yaqinroq buyurtmaga ajratilgani hisobga olinmaydi", () => {
    expect(orderShortage(10, supply({ onHand: 12, reservedAhead: 8 }))).toBe(6);
  });

  it("boshqalarning yetishmovchiligi bu buyurtmaga yuklanmaydi", () => {
    expect(orderShortage(10, supply({ onHand: 5, reservedAhead: 500 }))).toBe(10);
  });

  it("navbatdagi buyurtmalar yiğindisi umumiy yetishmovchilikka teng", () => {
    const needs = [130, 50, 65];
    let ahead = 0;
    const total = needs.reduce((sum, need) => {
      const shortage = orderShortage(need, supply({ onHand: 230, reservedAhead: ahead }));
      ahead += need;
      return sum + shortage;
    }, 0);
    expect(total).toBe(245 - 230);
  });

  it("kasr miqdorlarda yaxlitlash xatosi yöq", () => {
    expect(orderShortage(0.3, supply({ onHand: 0.1 }))).toBe(0.2);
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

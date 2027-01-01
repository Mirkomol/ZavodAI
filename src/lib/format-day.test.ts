import { expect, it } from "vitest";
import { formatDay, formatMoment } from "./dates";

it("sana kun.oy.yil tartibida", () => expect(formatDay("2027-02-08")).toBe("08.02.2027"));

it("vaqt zavod mintaqasida chiqadi", () =>
  expect(formatMoment(new Date("2027-02-07T20:05:00Z"), "Asia/Tashkent")).toBe("08.02.2027 01:05"));

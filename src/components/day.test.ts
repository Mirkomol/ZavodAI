import { expect, it } from "vitest";
import { formatDay } from "./day";

it("sana kun.oy.yil tartibida", () => expect(formatDay("2027-02-08")).toBe("08.02.2027"));

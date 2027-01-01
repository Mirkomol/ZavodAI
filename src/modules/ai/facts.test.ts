import { expect, it } from "vitest";
import { orderFact } from "./facts";

const order = {
  number: "B-103",
  productName: "Lift",
  quantity: 1,
  dueDate: "2027-03-13",
  readyOn: "2027-02-15",
  shortageLines: 0,
  blockingItem: { code: "PLT-M1", name: "Boshqaruv platasi" },
} as Parameters<typeof orderFact>[0];

it("ulguradigan buyurtma haqida modelga muammo aytilmaydi", () => {
  const fact = orderFact({ ...order, risk: "none" });
  expect(fact).toMatchObject({ onTime: true });
  expect(fact).not.toHaveProperty("problem");
  expect(fact).not.toHaveProperty("blockingItem");
});

it("xavfdagi buyurtmada muammo va aybdor detal aytiladi", () => {
  expect(orderFact({ ...order, risk: "partsLate" })).toMatchObject({
    onTime: false,
    problem: "partsLate",
    blockingItem: "PLT-M1 Boshqaruv platasi",
  });
});

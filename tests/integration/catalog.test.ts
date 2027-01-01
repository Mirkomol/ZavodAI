import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { demoEmail, seedDemo } from "@/db/seed";
import { getItem, setBomLine, updateItem } from "@/modules/catalog/service";
import { users } from "@/modules/identity/schema";
import { stockLevels, stockMovements } from "@/modules/inventory/schema";
import { countStock, issueStock, listStock } from "@/modules/inventory/service";
import { closeOrder, createOrder, getOrder } from "@/modules/orders/service";
import { useTestDatabase } from "../helpers/database";
import { fixtures, unique } from "../helpers/fixtures";

const t = useTestDatabase();
const make = fixtures(t);

const stockOf = async (id: string) => (await listStock(t.as("planner"), { itemIds: [id] }))[0];

describe("katalog", () => {
  it("ikki kishi bir detalni özgartirsa, ikkinchisi ogohlantiriladi", async () => {
    const id = await make.item();
    const item = await getItem(t.as("planner"), id);
    const edit = { ...item, name: "Yangi nom" };
    await updateItem(t.as("planner"), edit);
    await expect(updateItem(t.as("engineer"), edit)).rejects.toMatchObject({ code: "conflict" });
  });

  it("qidiruvda % va _ oddiy belgi hisoblanadi", async () => {
    await make.item();
    expect(await listStock(t.as("planner"), { search: "%" })).toHaveLength(0);
  });
});

describe("buyurtma", () => {
  it("BOM miqdori buyurtma soniga köpayadi va band qoldiqqa tushadi", async () => {
    const item = await make.item({ onHand: 5 });
    const { id } = await make.order({ [item]: 4 }, 3);
    const order = await getOrder(t.as("planner"), id);
    expect(order.lines[0]).toMatchObject({ required: 12, onHand: 5, reserved: 12, shortage: 7 });
  });

  it("keyin BOM özgarsa, ochilgan buyurtma özgarmaydi", async () => {
    const item = await make.item();
    const { id, productId } = await make.order({ [item]: 2 });
    await setBomLine(t.as("engineer"), { productId, itemId: item, quantity: 99 });
    expect((await getOrder(t.as("planner"), id)).lines[0]?.required).toBe(2);
  });

  it("BOM bösh bölsa buyurtma ochilmaydi", async () => {
    const { productId } = await make.order({ [await make.item()]: 1 });
    const base = { productId, quantity: 1, customer: "Sinov", dueDate: "2030-01-01" };
    await expect(make.order({})).rejects.toMatchObject({ code: "emptyBom" });
    await expect(
      createOrder(t.as("finance"), { ...base, number: unique("B") }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });

  it("bekor qilinsa band qoldiq böshaydi", async () => {
    const item = await make.item({ onHand: 5 });
    const { id } = await make.order({ [item]: 5 });
    expect((await stockOf(item))?.reserved).toBe(5);
    await closeOrder(t.as("planner"), { id, status: "cancelled" });
    expect((await stockOf(item))?.reserved).toBe(0);
  });
});

describe("sklad", () => {
  it("buyurtmaga berilgan detal qoldiqdan va banddan ayiriladi", async () => {
    const item = await make.item({ onHand: 10 });
    const { id: orderId } = await make.order({ [item]: 6 });
    await issueStock(t.as("warehouse"), { orderId, itemId: item, quantity: 4 });
    expect(await stockOf(item)).toMatchObject({ onHand: 6, reserved: 2 });
  });

  it("kerakligidan ortiq va skladda borligidan köp berib bölmaydi", async () => {
    const item = await make.item({ onHand: 3 });
    const { id: orderId } = await make.order({ [item]: 5 });
    const issue = (quantity: number) =>
      issueStock(t.as("warehouse"), { orderId, itemId: item, quantity });
    await expect(issue(6)).rejects.toMatchObject({ code: "invalidInput" });
    await expect(issue(4)).rejects.toMatchObject({ code: "insufficientStock" });
    expect(await stockOf(item)).toMatchObject({ onHand: 3, reserved: 5 });
  });

  it("bir vaqtdagi ikki chiqim qoldiqni manfiy qilmaydi", async () => {
    const item = await make.item({ onHand: 5 });
    const [first, second] = [await make.order({ [item]: 5 }), await make.order({ [item]: 5 })];
    const results = await Promise.allSettled(
      [first, second].map(({ id }) =>
        issueStock(t.as("warehouse"), { orderId: id, itemId: item, quantity: 5 }),
      ),
    );
    expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect((await stockOf(item))?.onHand).toBe(0);
  });

  it("inventarizatsiya farqni yozadi, jurnal yiğindisi qoldiqqa teng", async () => {
    const item = await make.item({ onHand: 10 });
    await countStock(t.as("warehouse"), { itemId: item, counted: 7.5, note: "Yillik sanoq" });
    const movements = await t.db
      .select()
      .from(stockMovements)
      .where(eq(stockMovements.itemId, item));
    expect(movements.reduce((sum, movement) => sum + movement.change, 0)).toBe(7.5);
    expect((await stockOf(item))?.onHand).toBe(7.5);
    await expect(
      countStock(t.as("planner"), { itemId: item, counted: 1, note: "Ruxsatsiz" }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("namuna ma'lumot", () => {
  const empty = useTestDatabase({ withUsers: false });

  it("bösh bazaga yoziladi, ikkinchi marta hech narsa qilmaydi", async () => {
    const options = { password: "sinov-parol-123", timeZone: "Asia/Tashkent" };
    expect(await seedDemo(empty.db, options)).toBe(true);
    expect(await seedDemo(empty.db, options)).toBe(false);
    const [planner] = await empty.db
      .select()
      .from(users)
      .where(eq(users.email, demoEmail("planner")));
    expect(planner?.role).toBe("planner");
    expect((await empty.db.select().from(stockLevels)).length).toBeGreaterThan(20);
  });
});

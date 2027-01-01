import { addDays, todayIn } from "@/lib/dates";
import { bomLines, items, products } from "@/modules/catalog/schema";
import type { Ctx } from "@/modules/identity/context";
import { ROLES, type Role } from "@/modules/identity/roles";
import { users } from "@/modules/identity/schema";
import { insertUser } from "@/modules/identity/service";
import { applyMovement } from "@/modules/inventory/service";
import { scanDeadlines } from "@/modules/notifications/scan";
import { createOrder } from "@/modules/orders/service";
import { suppliers } from "@/modules/suppliers/schema";
import type { Database } from "./client";
import { DEMO_ITEMS, DEMO_ORDERS, DEMO_PRODUCTS, DEMO_SUPPLIERS } from "./demo-data";
import { seedRequisitions } from "./seed-requisitions";

const DEMO_NAMES: Record<Role, string> = {
  admin: "Aziz Karimov",
  director: "Bahodir Yusupov",
  planner: "Dilshod Rahimov",
  engineer: "Sardor Aliyev",
  procurement: "Nodira Tosheva",
  finance: "Malika Ergasheva",
  warehouse: "Jasur Qodirov",
};

export const demoEmail = (role: Role) => `${role}@zavod.test`;

function mustGet<K, V>(map: Map<K, V>, key: K): V {
  const value = map.get(key);
  if (value === undefined) throw new Error(`Namuna ma'lumotda topilmadi: ${String(key)}`);
  return value;
}

/** Faqat bösh bazani töldiradi, shuning uchun qayta ishga tushirish xavfsiz. */
export async function seedDemo(
  db: Database,
  { password, timeZone }: { password: string; timeZone: string },
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const existing = await tx.select({ id: users.id }).from(users).limit(1);
    if (existing.length > 0) return false;

    const userIds = new Map<Role, string>();
    for (const role of ROLES) {
      const input = { name: DEMO_NAMES[role], email: demoEmail(role), password, role };
      userIds.set(role, await insertUser(tx, input));
    }
    const as = (role: Role): Ctx => ({
      db: tx,
      actor: { id: mustGet(userIds, role), name: DEMO_NAMES[role], role },
    });

    const supplierRows = await tx
      .insert(suppliers)
      .values(DEMO_SUPPLIERS.map(({ key: _key, ...supplier }) => supplier))
      .returning({ id: suppliers.id, name: suppliers.name });
    const supplierByName = new Map(supplierRows.map((row) => [row.name, row.id]));
    const supplierByKey = new Map(
      DEMO_SUPPLIERS.map((supplier) => [supplier.key, mustGet(supplierByName, supplier.name)]),
    );

    const itemRows = await tx
      .insert(items)
      .values(
        DEMO_ITEMS.map(({ perLift: _perLift, onHand: _onHand, supplier, ...item }) => ({
          ...item,
          defaultSupplierId: mustGet(supplierByKey, supplier),
        })),
      )
      .returning({ id: items.id, code: items.code });
    const itemByCode = new Map(itemRows.map((row) => [row.code, row.id]));
    for (const item of DEMO_ITEMS) {
      if (item.onHand === 0) continue;
      await applyMovement(as("warehouse"), {
        itemId: mustGet(itemByCode, item.code),
        kind: "adjustment",
        change: item.onHand,
        note: "Boshlanğich qoldiq",
      });
    }

    const productRows = await tx
      .insert(products)
      .values([...DEMO_PRODUCTS])
      .returning({ id: products.id, code: products.code });
    const productByCode = new Map(productRows.map((row) => [row.code, row.id]));
    const productIds = DEMO_PRODUCTS.map((product) => mustGet(productByCode, product.code));
    await tx.insert(bomLines).values(
      DEMO_ITEMS.flatMap((item) =>
        item.perLift.flatMap((quantity, index) => {
          const productId = productIds[index];
          return quantity > 0 && productId
            ? [{ productId, itemId: mustGet(itemByCode, item.code), quantity }]
            : [];
        }),
      ),
    );

    const today = todayIn(timeZone);
    for (const { product, dueInDays, ...order } of DEMO_ORDERS) {
      await createOrder(as("planner"), {
        ...order,
        productId: productIds[product] ?? "",
        dueDate: addDays(today, dueInDays),
      });
    }
    await seedRequisitions(as, timeZone);
    await scanDeadlines(tx, timeZone);
    return true;
  });
}

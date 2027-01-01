import { createItem, createProduct, setBomLine } from "@/modules/catalog/service";
import { applyMovement } from "@/modules/inventory/service";
import { createOrder } from "@/modules/orders/service";
import { createSupplier } from "@/modules/suppliers/service";
import type { TestDatabase } from "./database";

let sequence = 0;
/** Har chaqiruvda takrorlanmas kod: testlar bir-birining yozuvlariga tegmaydi. */
export const unique = (prefix: string) => `${prefix}-${++sequence}`;

export function fixtures(t: TestDatabase) {
  return {
    async item(options: { onHand?: number; minStock?: number; needsDrawing?: boolean } = {}) {
      const code = unique("DET");
      const id = await createItem(t.as("planner"), {
        code,
        name: `Detal ${code}`,
        category: "Sinov",
        unit: "pcs",
        minStock: options.minStock ?? 0,
        needsDrawing: options.needsDrawing ?? false,
        defaultSupplierId: null,
        sapCode: null,
      });
      if (options.onHand) {
        await applyMovement(t.as("warehouse"), {
          itemId: id,
          kind: "adjustment",
          change: options.onHand,
        });
      }
      return id;
    },
    async order(bom: Record<string, number>, quantity = 1) {
      const productId = await createProduct(t.as("planner"), {
        code: unique("MAH"),
        name: "Sinov mahsuloti",
      });
      for (const [itemId, perUnit] of Object.entries(bom)) {
        await setBomLine(t.as("planner"), { productId, itemId, quantity: perUnit });
      }
      const id = await createOrder(t.as("planner"), {
        number: unique("B"),
        productId,
        quantity,
        customer: "Sinov",
        dueDate: "2030-01-01",
      });
      return { id, productId };
    },
    supplier(country: "UZ" | "CN" = "UZ", leadTimeDays = 15) {
      return createSupplier(t.as("procurement"), {
        name: unique("Yetkazuvchi"),
        country,
        contact: null,
        leadTimeDays,
      });
    },
  };
}

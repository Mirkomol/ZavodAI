import type { Executor } from "@/db/client";
import { AppError } from "@/lib/errors";
import { can, type Permission, type Role } from "./roles";

export interface Actor {
  id: string;
  name: string;
  role: Role;
}

/** Har servis shu kontekst bilan chaqiriladi: sayt, Telegram, Excel va AI uchun bir xil. */
export interface Ctx {
  db: Executor;
  actor: Actor;
  /**
   * Tashqi tranzaksiya ichida ishlaganda beriladi: fayl öchirish kabi qaytarib bölmaydigan ish
   * faqat hammasi saqlangandan keyin bajariladi.
   */
  afterCommit?: (work: () => Promise<void>) => void;
}

/** Fon ishi nomidan faqat öqiydi, shuning uchun bazada bunday xodim kerak emas. */
export const systemCtx = (db: Executor): Ctx => ({
  db,
  actor: { id: "system", name: "ZavodAI", role: "admin" },
});

export function requirePermission(ctx: Ctx, permission: Permission): void {
  if (!can(ctx.actor.role, permission)) {
    throw new AppError("forbidden", `${ctx.actor.role} uchun ${permission} ruxsati yöq`);
  }
}

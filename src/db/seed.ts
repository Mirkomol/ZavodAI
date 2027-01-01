import { ROLES, type Role } from "@/modules/identity/roles";
import { users } from "@/modules/identity/schema";
import { insertUser } from "@/modules/identity/service";
import type { Database } from "./client";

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

/** Faqat bösh bazani töldiradi, shuning uchun qayta ishga tushirish xavfsiz. */
export async function seedDemo(db: Database, password: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const existing = await tx.select({ id: users.id }).from(users).limit(1);
    if (existing.length > 0) return false;
    for (const role of ROLES) {
      await insertUser(tx, { name: DEMO_NAMES[role], email: demoEmail(role), password, role });
    }
    return true;
  });
}

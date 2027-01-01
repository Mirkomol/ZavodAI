import { Client } from "pg";
import { afterAll, beforeAll, inject } from "vitest";
import { createDatabase, type Database } from "@/db/client";
import type { Ctx } from "@/modules/identity/context";
import { ROLES, type Role } from "@/modules/identity/roles";
import { users } from "@/modules/identity/schema";
import { TEMPLATE_DB } from "./global-setup";

export interface TestDatabase {
  db: Database;
  as: (role: Role) => Ctx;
}

/** Test fayliga alohida baza va har rol uchun bittadan xodim beradi. */
export function useTestDatabase({ withUsers = true } = {}): TestDatabase {
  const handle = {} as TestDatabase;
  let close: () => Promise<void>;

  beforeAll(async () => {
    const adminUrl = inject("adminUrl");
    const name = `test_${crypto.randomUUID().replaceAll("-", "")}`;
    const admin = new Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`create database ${name} template ${TEMPLATE_DB}`);
    await admin.end();

    const url = new URL(adminUrl);
    url.pathname = `/${name}`;
    const { db, pool } = createDatabase(url.toString());
    if (withUsers) {
      await db
        .insert(users)
        .values(ROLES.map((role) => ({ id: role, name: role, email: `${role}@zavod.test`, role })));
    }
    handle.db = db;
    handle.as = (role) => ({ db, actor: { id: role, name: role, role } });
    close = () => pool.end();
  });

  afterAll(() => close?.());
  return handle;
}

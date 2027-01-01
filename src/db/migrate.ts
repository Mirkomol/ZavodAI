import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDatabase } from "./client";

export async function runMigrations(url: string): Promise<void> {
  const { db, pool } = createDatabase(url);
  try {
    await migrate(db, { migrationsFolder: "drizzle" });
  } finally {
    await pool.end();
  }
}

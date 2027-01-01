import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/lib/env";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
/** Servislar oddiy ulanishda ham, tranzaksiya ichida ham ishlaydi. */
export type Executor = Database | Transaction;

export function createDatabase(url: string): { db: Database; pool: Pool } {
  const pool = new Pool({ connectionString: url, max: 10 });
  return { db: drizzle(pool, { schema }), pool };
}

// Next.js dev rejimida modul qayta yuklanganda ulanishlar köpayib ketmasligi uchun.
const globalRef = globalThis as unknown as { zavodDb?: Database };

export function getDb(): Database {
  globalRef.zavodDb ??= createDatabase(env().DATABASE_URL).db;
  return globalRef.zavodDb;
}

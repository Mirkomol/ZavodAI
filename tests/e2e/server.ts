import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PostgreSqlContainer } from "@testcontainers/postgresql";
import { createDatabase } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import { seedDemo } from "@/db/seed";
import { PASSWORD } from "./users";

/** Vaqtinchalik baza, namuna ma'lumot va Docker rasmidagi bilan bir xil server. */
const { PORT = "3210" } = process.env;
const timeZone = "Asia/Tashkent";
const standalone = ".next/standalone";

const container = await new PostgreSqlContainer("postgres:18-alpine")
  .withCommand(["postgres", "-c", "fsync=off"])
  .start();
const DATABASE_URL = container.getConnectionUri();
await runMigrations(DATABASE_URL);
const { db, pool } = createDatabase(DATABASE_URL);
await seedDemo(db, { password: PASSWORD, timeZone });
await pool.end();

await cp(".next/static", path.join(standalone, ".next/static"), { recursive: true });
const storage = await mkdtemp(path.join(tmpdir(), "zavod-e2e-"));
const server = spawn("node", [path.join(standalone, "server.js")], {
  stdio: "inherit",
  env: {
    PATH: process.env.PATH,
    NODE_ENV: "production",
    PORT,
    HOSTNAME: "127.0.0.1",
    DATABASE_URL,
    APP_URL: `http://localhost:${PORT}`,
    APP_TIMEZONE: timeZone,
    AUTH_SECRET: randomBytes(32).toString("hex"),
    STORAGE_DIR: storage,
  },
});

async function stop() {
  server.kill("SIGTERM");
  await Promise.all([container.stop(), rm(storage, { recursive: true, force: true })]);
  process.exit();
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
server.on("exit", stop);

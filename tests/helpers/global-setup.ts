import { PostgreSqlContainer } from "@testcontainers/postgresql";
import type { TestProject } from "vitest/node";
import { runMigrations } from "@/db/migrate";

export const TEMPLATE_DB = "zavod_template";

declare module "vitest" {
  interface ProvidedContext {
    adminUrl: string;
  }
}

/** Bitta konteyner, bitta migratsiya. Har test fayli shablondan öz bazasini oladi. */
export default async function setup(project: TestProject) {
  const container = await new PostgreSqlContainer("postgres:18-alpine")
    .withDatabase(TEMPLATE_DB)
    .withCommand(["postgres", "-c", "fsync=off", "-c", "max_connections=200"])
    .start();
  await runMigrations(container.getConnectionUri());
  const adminUrl = new URL(container.getConnectionUri());
  adminUrl.pathname = "/postgres";
  project.provide("adminUrl", adminUrl.toString());
  return async () => {
    await container.stop();
  };
}

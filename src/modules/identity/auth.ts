import { APIError, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { eq } from "drizzle-orm";
import { type Database, getDb } from "@/db/client";
import { env } from "@/lib/env";
import * as schema from "./schema";

export const MIN_PASSWORD_LENGTH = 10;

export function createAuth(db: Database) {
  return betterAuth({
    baseURL: env().APP_URL,
    secret: env().AUTH_SECRET,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: schema.users,
        session: schema.sessions,
        account: schema.accounts,
        verification: schema.verifications,
      },
    }),
    // Özi röyxatdan ötish yöq: xodimni faqat administrator qöshadi.
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
    },
    user: {
      additionalFields: {
        role: { type: "string", required: true, input: false },
        active: { type: "boolean", required: false, defaultValue: true, input: false },
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 7 },
    databaseHooks: {
      session: {
        create: {
          // Öchirilgan xodim paröli töğri bölsa ham kira olmaydi.
          before: async (session) => {
            const [user] = await db
              .select({ active: schema.users.active })
              .from(schema.users)
              .where(eq(schema.users.id, session.userId));
            if (!user?.active) throw new APIError("FORBIDDEN", { code: "ACCOUNT_DISABLED" });
          },
        },
      },
    },
    telemetry: { enabled: false },
    plugins: [nextCookies()],
  });
}

const globalRef = globalThis as unknown as { zavodAuth?: ReturnType<typeof createAuth> };

export function getAuth() {
  globalRef.zavodAuth ??= createAuth(getDb());
  return globalRef.zavodAuth;
}

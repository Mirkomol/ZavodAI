import { APIError, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { eq } from "drizzle-orm";
import { type Database, getDb } from "@/db/client";
import { env } from "@/lib/env";
import { LoginThrottle } from "./domain/login-throttle";
import * as schema from "./schema";

export const MIN_PASSWORD_LENGTH = 10;

const SIGN_IN = "/sign-in/email";

export function createAuth(db: Database) {
  const throttle = new LoginThrottle();
  const accountOf = (body: { email?: unknown } | undefined) =>
    String(body?.email ?? "")
      .trim()
      .toLowerCase();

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
    // Ism va parol faqat auditga yoziladigan servislar orqali özgaradi.
    disabledPaths: ["/update-user", "/change-password", "/change-email"],
    hooks: {
      before: createAuthMiddleware(async ({ path, body }) => {
        if (path === SIGN_IN && throttle.isBlocked(accountOf(body))) {
          throw new APIError("TOO_MANY_REQUESTS");
        }
      }),
      after: createAuthMiddleware(async ({ path, body, context }) => {
        if (path !== SIGN_IN) return;
        if (!(context.returned instanceof APIError)) throttle.clear(accountOf(body));
        else if (context.returned.status === "UNAUTHORIZED") throttle.fail(accountOf(body));
      }),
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

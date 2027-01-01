import { hashPassword, verifyPassword } from "better-auth/crypto";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { isUniqueViolation } from "@/lib/pg-errors";
import { recordAudit } from "@/modules/audit/service";
import { type Ctx, requirePermission } from "./context";
import { ROLES } from "./roles";
import { accounts, sessions, users } from "./schema";

const passwordInput = z.string().min(10).max(128);

export const createUserInput = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().trim().toLowerCase(),
  password: passwordInput,
  role: z.enum(ROLES),
});

export async function listUsers(ctx: Ctx) {
  requirePermission(ctx, "users.manage");
  return ctx.db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      active: users.active,
    })
    .from(users)
    .orderBy(asc(users.name));
}

/** Ruxsat tekshirmaydi: faqat seed va createUser ishlatadi. */
export async function insertUser(db: Ctx["db"], input: z.infer<typeof createUserInput>) {
  const id = crypto.randomUUID();
  await db.insert(users).values({
    id,
    name: input.name,
    email: input.email,
    role: input.role,
    emailVerified: true,
  });
  await db.insert(accounts).values({
    id: crypto.randomUUID(),
    accountId: id,
    providerId: "credential",
    userId: id,
    password: await hashPassword(input.password),
  });
  return id;
}

export async function createUser(ctx: Ctx, raw: z.input<typeof createUserInput>) {
  requirePermission(ctx, "users.manage");
  const input = createUserInput.parse(raw);
  try {
    return await ctx.db.transaction(async (tx) => {
      const id = await insertUser(tx, input);
      await recordAudit(
        { ...ctx, db: tx },
        { action: "user.created", entity: "user", entityId: id, details: { role: input.role } },
      );
      return id;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError("duplicateCode");
    throw error;
  }
}

const credentialOf = (userId: string) =>
  and(eq(accounts.userId, userId), eq(accounts.providerId, "credential"));

async function setPassword(db: Ctx["db"], userId: string, password: string): Promise<void> {
  await db
    .update(accounts)
    .set({ password: await hashPassword(password) })
    .where(credentialOf(userId));
}

export const changePasswordInput = z.object({ current: z.string(), next: passwordInput });

/** Xodim öz parolini almashtiradi. Hamma qurilmada qayta kirish söraladi. */
export async function changePassword(
  ctx: Ctx,
  raw: z.input<typeof changePasswordInput>,
): Promise<void> {
  const input = changePasswordInput.parse(raw);
  const userId = ctx.actor.id;
  await ctx.db.transaction(async (tx) => {
    const [account] = await tx
      .select({ hash: accounts.password })
      .from(accounts)
      .where(credentialOf(userId))
      .for("update");
    const matches =
      account?.hash && (await verifyPassword({ hash: account.hash, password: input.current }));
    if (!matches) throw new AppError("wrongPassword");
    await setPassword(tx, userId, input.next);
    await tx.delete(sessions).where(eq(sessions.userId, userId));
    await recordAudit(
      { ...ctx, db: tx },
      { action: "user.passwordChanged", entity: "user", entityId: userId },
    );
  });
}

export const updateUserInput = z.object({
  id: z.string().min(1),
  role: z.enum(ROLES),
  active: z.boolean(),
  /** Xodim parolini unutganda. Bösh bölsa eskisi qoladi. */
  password: passwordInput.optional(),
});

export async function updateUser(ctx: Ctx, raw: z.input<typeof updateUserInput>) {
  requirePermission(ctx, "users.manage");
  const input = updateUserInput.parse(raw);
  // Administrator özini bloklab, tizimni boshqaruvsiz qoldirmasligi kerak.
  if (input.id === ctx.actor.id) throw new AppError("forbidden");

  await ctx.db.transaction(async (tx) => {
    const [updated] = await tx
      .update(users)
      .set({ role: input.role, active: input.active })
      .where(eq(users.id, input.id))
      .returning({ id: users.id });
    if (!updated) throw new AppError("notFound");
    if (input.password) await setPassword(tx, input.id, input.password);
    if (!input.active || input.password) {
      await tx.delete(sessions).where(eq(sessions.userId, input.id));
    }
    await recordAudit(
      { ...ctx, db: tx },
      {
        action: "user.updated",
        entity: "user",
        entityId: input.id,
        details: {
          role: input.role,
          active: input.active,
          ...(input.password ? { passwordReset: true } : {}),
        },
      },
    );
  });
}

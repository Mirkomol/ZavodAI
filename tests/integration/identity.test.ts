import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { auditLog } from "@/modules/audit/schema";
import { listAudit } from "@/modules/audit/service";
import { createAuth } from "@/modules/identity/auth";
import { ROLES } from "@/modules/identity/roles";
import { sessions, users } from "@/modules/identity/schema";
import { changePassword, createUser, listUsers, updateUser } from "@/modules/identity/service";
import { useTestDatabase } from "../helpers/database";

const t = useTestDatabase();
const password = "sinov-parol-123";

beforeAll(() => {
  vi.stubEnv("DATABASE_URL", "postgres://unused");
  vi.stubEnv("AUTH_SECRET", "test-secret-test-secret-test-secret");
});

const newUser = (email: string) => ({
  name: "Yangi Xodim",
  email,
  password,
  role: "planner" as const,
});

describe("xodimlar", () => {
  it("faqat administrator xodimlarni boshqaradi", async () => {
    for (const role of ROLES.filter((r) => r !== "admin")) {
      await expect(listUsers(t.as(role))).rejects.toMatchObject({ code: "forbidden" });
      await expect(createUser(t.as(role), newUser("x@zavod.test"))).rejects.toMatchObject({
        code: "forbidden",
      });
    }
  });

  it("qöshilgan xodim kira oladi va amal jurnalga tushadi", async () => {
    const id = await createUser(t.as("admin"), newUser("Kirish@Zavod.test"));
    const { user } = await createAuth(t.db).api.signInEmail({
      body: { email: "kirish@zavod.test", password },
    });
    expect(user.id).toBe(id);
    expect((await listAudit(t.as("director")))[0]).toMatchObject({
      action: "user.created",
      entityId: id,
      actorName: "admin",
    });
  });

  it("bir xil email ikkinchi marta qabul qilinmaydi va yarim yozuv qolmaydi", async () => {
    await createUser(t.as("admin"), newUser("takror@zavod.test"));
    await expect(createUser(t.as("admin"), newUser("takror@zavod.test"))).rejects.toMatchObject({
      code: "duplicateCode",
    });
    expect(
      await t.db.select().from(users).where(eq(users.email, "takror@zavod.test")),
    ).toHaveLength(1);
  });

  it("öchirilgan xodimning sessiyasi bekor böladi va qayta kira olmaydi", async () => {
    const id = await createUser(t.as("admin"), newUser("ketgan@zavod.test"));
    const auth = createAuth(t.db);
    const body = { email: "ketgan@zavod.test", password };
    await auth.api.signInEmail({ body });
    await updateUser(t.as("admin"), { id, role: "planner", active: false });
    expect(await t.db.select().from(sessions).where(eq(sessions.userId, id))).toHaveLength(0);
    await expect(auth.api.signInEmail({ body })).rejects.toMatchObject({
      body: { code: "ACCOUNT_DISABLED" },
    });
  });

  it("parol topishga urinish hisobni vaqtincha yopadi, boshqalar kiraveradi", async () => {
    await createUser(t.as("admin"), newUser("nishon@zavod.test"));
    await createUser(t.as("admin"), newUser("qoshni@zavod.test"));
    const auth = createAuth(t.db);
    const signIn = (email: string, attempt: string) =>
      auth.api.signInEmail({ body: { email, password: attempt } });
    for (let i = 0; i < 10; i++) {
      await expect(signIn("nishon@zavod.test", `taxmin-${i}-xxxx`)).rejects.toMatchObject({
        status: "UNAUTHORIZED",
      });
    }
    await expect(signIn(" Nishon@zavod.test", password)).rejects.toMatchObject({
      status: "TOO_MANY_REQUESTS",
    });
    await expect(signIn("qoshni@zavod.test", password)).resolves.toBeDefined();
  });

  it("parolni xodimning özi va administrator almashtiradi, eski sessiya yopiladi", async () => {
    const id = await createUser(t.as("admin"), newUser("parol@zavod.test"));
    const ctx = { db: t.db, actor: { id, name: "Yangi Xodim", role: "planner" as const } };
    const auth = createAuth(t.db);
    const signIn = (attempt: string) =>
      auth.api.signInEmail({ body: { email: "parol@zavod.test", password: attempt } });
    await signIn(password);

    await expect(
      changePassword(ctx, { current: "boshqa-parol", next: "yangi-parol-1" }),
    ).rejects.toMatchObject({ code: "wrongPassword" });
    await changePassword(ctx, { current: password, next: "yangi-parol-1" });
    expect(await t.db.select().from(sessions).where(eq(sessions.userId, id))).toHaveLength(0);
    await expect(signIn(password)).rejects.toThrow();
    await signIn("yangi-parol-1");

    await updateUser(t.as("admin"), {
      id,
      role: "planner",
      active: true,
      password: "yangi-parol-2",
    });
    expect(await t.db.select().from(sessions).where(eq(sessions.userId, id))).toHaveLength(0);
    await signIn("yangi-parol-2");
    const log = JSON.stringify(await listAudit(t.as("director")));
    expect(log).toContain("user.passwordChanged");
    expect(log).not.toContain("yangi-parol");
  });

  it("özini röyxatdan ötkazish yopiq", async () => {
    await expect(
      createAuth(t.db).api.signUpEmail({
        body: { name: "Begona", email: "begona@zavod.test", password } as never,
      }),
    ).rejects.toThrow();
  });

  it("administrator özini bloklay olmaydi", async () => {
    await expect(
      updateUser(t.as("admin"), { id: "admin", role: "planner", active: false }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("audit jurnali", () => {
  it("yozuvni özgartirib ham, öchirib ham bölmaydi", async () => {
    await createUser(t.as("admin"), newUser("jurnal@zavod.test"));
    await expect(t.db.update(auditLog).set({ action: "soxta" })).rejects.toThrow();
    await expect(t.db.delete(auditLog)).rejects.toThrow();
  });
});

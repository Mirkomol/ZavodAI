import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { auditLog } from "@/modules/audit/schema";
import { listAudit } from "@/modules/audit/service";
import { createAuth } from "@/modules/identity/auth";
import { ROLES } from "@/modules/identity/roles";
import { sessions, users } from "@/modules/identity/schema";
import { createUser, listUsers, updateUser } from "@/modules/identity/service";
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

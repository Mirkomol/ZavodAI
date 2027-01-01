import { desc, eq } from "drizzle-orm";
import { type Ctx, requirePermission } from "@/modules/identity/context";
import { users } from "@/modules/identity/schema";
import { auditLog } from "./schema";

export interface AuditEntry {
  action: string;
  entity: string;
  entityId: string;
  details?: Record<string, unknown>;
}

/** Özgarish bilan bitta tranzaksiyada chaqiriladi: özgarish bor, jurnal yöq holati bölmaydi. */
export async function recordAudit(ctx: Ctx, entry: AuditEntry): Promise<void> {
  await ctx.db.insert(auditLog).values({ ...entry, actorId: ctx.actor.id });
}

export async function listAudit(ctx: Ctx, limit = 100) {
  requirePermission(ctx, "audit.view");
  return ctx.db
    .select({
      id: auditLog.id,
      at: auditLog.at,
      action: auditLog.action,
      entity: auditLog.entity,
      entityId: auditLog.entityId,
      details: auditLog.details,
      actorName: users.name,
    })
    .from(auditLog)
    .innerJoin(users, eq(users.id, auditLog.actorId))
    .orderBy(desc(auditLog.id))
    .limit(limit);
}

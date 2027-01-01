import { z } from "zod";
import { recordAudit } from "@/modules/audit/service";
import { type Ctx, requirePermission } from "@/modules/identity/context";
import { settings } from "./schema";

export interface Settings {
  warnDays: number;
  stuckDays: number;
}

const DEFAULTS: Settings = { warnDays: 3, stuckDays: 3 };

export async function getSettings(ctx: Pick<Ctx, "db">): Promise<Settings> {
  const [row] = await ctx.db
    .select({ warnDays: settings.warnDays, stuckDays: settings.stuckDays })
    .from(settings);
  return row ?? DEFAULTS;
}

export const settingsInput = z.object({
  warnDays: z.coerce.number().int().min(0).max(60),
  stuckDays: z.coerce.number().int().min(1).max(60),
});

export async function updateSettings(ctx: Ctx, raw: z.input<typeof settingsInput>) {
  requirePermission(ctx, "settings.manage");
  const input = settingsInput.parse(raw);
  await ctx.db.transaction(async (tx) => {
    await tx
      .insert(settings)
      .values({ id: true, ...input })
      .onConflictDoUpdate({ target: settings.id, set: input });
    await recordAudit(
      { ...ctx, db: tx },
      { action: "settings.updated", entity: "settings", entityId: "1", details: input },
    );
  });
}

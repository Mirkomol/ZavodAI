import { getTranslations } from "next-intl/server";
import { AiOrb } from "@/components/ai/ai-orb";
import { Chat } from "@/components/ai/chat";
import { getModel } from "@/modules/ai/provider";
import { can } from "@/modules/identity/roles";
import { requireCtx } from "@/modules/identity/session";
import { ReportPanel } from "./report-panel";

export default async function AnalystPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string }>;
}) {
  const ctx = await requireCtx();
  const t = await getTranslations("analyst");
  const { kind } = await searchParams;
  return (
    <div className="grid grid-cols-1 gap-6">
      <section className="ai-surface grid grid-cols-1 justify-items-center gap-6 px-5 py-8 md:px-10 md:py-12">
        <div className="grid justify-items-center gap-4 text-center">
          <AiOrb className="size-18" />
          <h1 className="text-4xl">{t("title")}</h1>
          <p className="max-w-prose text-lg">{t("hint")}</p>
        </div>
        {getModel() ? (
          <Chat className="w-full max-w-3xl" />
        ) : (
          <p className="max-w-prose">{t("off")}</p>
        )}
      </section>
      {can(ctx.actor.role, "analytics.view") ? (
        <ReportPanel kind={kind === "weekly" ? "weekly" : "daily"} />
      ) : null}
    </div>
  );
}

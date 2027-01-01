import { getTranslations } from "next-intl/server";
import { PageHeader, Panel } from "@/components/ui/page";
import { getModel } from "@/modules/ai/provider";
import { can } from "@/modules/identity/roles";
import { requireCtx } from "@/modules/identity/session";
import { Chat } from "./chat";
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
    <>
      <PageHeader title={t("title")} hint={t("hint")} />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        {can(ctx.actor.role, "analytics.view") ? (
          <ReportPanel kind={kind === "weekly" ? "weekly" : "daily"} />
        ) : null}
        <Panel>
          <h2 className="mb-4">{t("chat")}</h2>
          {getModel() ? <Chat /> : <p className="max-w-prose text-steel-700">{t("off")}</p>}
        </Panel>
      </div>
    </>
  );
}

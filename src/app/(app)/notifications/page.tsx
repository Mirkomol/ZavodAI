import { getLocale, getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { Moment } from "@/components/day";
import { Badge } from "@/components/ui/badge";
import { Empty, PageHeader, Panel } from "@/components/ui/page";
import { toLocale } from "@/i18n/locales";
import { cn } from "@/lib/cn";
import { requireCtx } from "@/modules/identity/session";
import { renderNotification } from "@/modules/notifications/render";
import { listNotifications } from "@/modules/notifications/service";
import { getBotName, isLinked } from "@/modules/telegram/links";
import { markAllReadAction, openNotificationAction, unlinkTelegramAction } from "./actions";
import { TelegramConnect } from "./telegram-connect";

export default async function NotificationsPage() {
  const ctx = await requireCtx();
  const [t, locale, rows, bot, linked] = await Promise.all([
    getTranslations(),

    getLocale().then(toLocale),
    listNotifications(ctx),
    getBotName(ctx.db),
    isLinked(ctx),
  ]);
  return (
    <>
      <PageHeader title={t("notifications.title")} hint={t("notifications.hint")}>
        {rows.some((row) => !row.readAt) ? (
          <ActionForm
            action={markAllReadAction}
            submitLabel={t("notifications.markAll")}
            variant="secondary"
          />
        ) : null}
      </PageHeader>
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        {rows.length === 0 ? (
          <Empty>{t("notifications.empty")}</Empty>
        ) : (
          <ul className="card divide-y divide-steel-100 overflow-hidden">
            {rows.map((row) => (
              <li key={row.id}>
                <form action={openNotificationAction}>
                  <input type="hidden" name="id" value={row.id} />
                  <button
                    type="submit"
                    className="flex w-full cursor-pointer flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-steel-50"
                  >
                    <span
                      className={cn(
                        "min-w-0 flex-1 basis-72",
                        row.readAt ? "text-steel-700" : "font-medium",
                      )}
                    >
                      {renderNotification(locale, row.kind, row.params)}
                    </span>
                    {row.readAt ? null : <Badge tone="neutral">{t("notifications.new")}</Badge>}
                    <span className="text-sm text-steel-500">
                      <Moment value={row.createdAt} />
                    </span>
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <Panel className="order-first grid gap-3 xl:order-last">
          <h2>{t("telegram.title")}</h2>
          {linked ? (
            <>
              <p>{t("telegram.connected")}</p>
              <ActionForm
                action={unlinkTelegramAction}
                submitLabel={t("telegram.disconnect")}
                variant="secondary"
              />
            </>
          ) : bot ? (
            <>
              <p>{t("telegram.intro")}</p>
              <TelegramConnect />
            </>
          ) : (
            <p className="text-steel-700">{t("telegram.off")}</p>
          )}
        </Panel>
      </div>
    </>
  );
}

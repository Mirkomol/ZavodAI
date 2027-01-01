import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { Day, formatDay } from "@/components/day";
import { DeadlineBadge } from "@/components/deadline-badge";
import { DeliveryTrack } from "@/components/delivery-track";
import { Quantity } from "@/components/quantity";
import { Field, Input, Select } from "@/components/ui/field";
import { PageHeader, Panel } from "@/components/ui/page";
import { Table, Td, Th } from "@/components/ui/table";
import { today } from "@/lib/clock";
import { env } from "@/lib/env";
import { loadById } from "@/lib/page-params";
import { roundQuantity } from "@/lib/quantity";
import { deliveryPath } from "@/modules/deliveries/domain/status";
import { getDelivery } from "@/modules/deliveries/service";
import { can } from "@/modules/identity/roles";
import { requireCtx } from "@/modules/identity/session";
import { receiveAction, setForecastAction, setStageAction, writeOffAction } from "../actions";

export default async function DeliveryPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx();
  const delivery = await loadById((await params).id, (id) =>
    getDelivery(ctx, id, env().APP_TIMEZONE),
  );
  const [t, format] = await Promise.all([getTranslations(), getFormatter()]);
  const isOpen = delivery.receivedOn === null;
  const canReceive = isOpen && can(ctx.actor.role, "deliveries.receive");
  const canTrack = isOpen && can(ctx.actor.role, "deliveries.track");
  const target = (
    <>
      <input type="hidden" name="id" value={delivery.id} />
      <input type="hidden" name="version" value={delivery.version} />
    </>
  );

  const eventText = (event: (typeof delivery.events)[number]) => {
    if (event.kind === "stage" && event.stage) return t(`deliveryStages.${event.stage}`);
    if (event.kind === "forecast" && event.date) {
      return t("deliveries.eventForecast", { date: formatDay(event.date) });
    }
    return t(event.kind === "receipt" ? "deliveries.eventReceipt" : "deliveries.eventWriteOff");
  };

  const table = (
    <Table>
      <thead>
        <tr>
          <Th>{t("requisitions.item")}</Th>
          <Th className="text-right">{t("deliveries.ordered")}</Th>
          <Th className="text-right">{t("deliveries.received")}</Th>
          <Th className="text-right">{t("deliveries.remaining")}</Th>
          {canReceive ? <Th>{t("deliveries.acceptNow")}</Th> : null}
        </tr>
      </thead>
      <tbody>
        {delivery.lines.map((line) => {
          const remaining = roundQuantity(line.quantity - line.received - line.writtenOff);
          return (
            <tr key={line.id}>
              <Td className="min-w-48">
                <span className="font-medium">{line.code}</span> {line.name}
              </Td>
              <Td className="text-right">
                <Quantity value={line.quantity} unit={line.unit} />
              </Td>
              <Td className="text-right">
                <Quantity value={line.received} />
              </Td>
              <Td className="text-right font-medium">
                <Quantity value={remaining} />
              </Td>
              {canReceive ? (
                <Td>
                  {remaining > 0 ? (
                    <>
                      <input type="hidden" name="lineId" value={line.id} />
                      <Input
                        name={`quantity.${line.id}`}
                        type="number"
                        min={0}
                        max={remaining}
                        step="any"
                        aria-label={`${t("deliveries.acceptNow")}: ${line.code}`}
                        className="w-28 text-right"
                      />
                    </>
                  ) : null}
                </Td>
              ) : null}
            </tr>
          );
        })}
      </tbody>
    </Table>
  );

  return (
    <>
      <PageHeader title={`${delivery.number} ${delivery.supplierName}`}>
        <DeadlineBadge deadline={delivery.deadline} received={!isOpen} />
      </PageHeader>
      <dl className="mb-6 flex flex-wrap gap-x-10 gap-y-4">
        {(
          [
            ["paidOn", delivery.paidOn],
            ["promised", delivery.promisedDate],
            ["expected", delivery.receivedOn ?? delivery.expectedDate],
          ] as const
        ).map(([key, value]) => (
          <div key={key}>
            <dt className="text-sm text-steel-700">{t(`deliveries.${key}`)}</dt>
            <dd className="font-display text-2xl font-bold">
              <Day value={value} />
            </dd>
          </div>
        ))}
        <div>
          <dt className="text-sm text-steel-700">{t("deliveries.requisition")}</dt>
          <dd>
            <Link
              href={`/requisitions/${delivery.requisitionId}`}
              className="font-medium text-blueprint hover:underline"
            >
              {delivery.requisitionNumber}
            </Link>
            {delivery.orderId ? (
              <>
                {", "}
                <Link
                  href={`/orders/${delivery.orderId}`}
                  className="text-blueprint hover:underline"
                >
                  {t("requisitions.sourceOrder", { order: delivery.orderNumber ?? "" })}
                </Link>
              </>
            ) : null}
          </dd>
        </div>
        <div className="w-64">
          <dt className="sr-only">{t("deliveries.stage")}</dt>
          <dd>
            <DeliveryTrack stage={delivery.stage} isImport={delivery.isImport} />
          </dd>
        </div>
      </dl>

      <div className="grid gap-6">
        {canReceive ? (
          <ActionForm
            key={delivery.version}
            action={receiveAction}
            submitLabel={t("deliveries.receive")}
          >
            {target}
            <p className="max-w-prose text-steel-700">{t("deliveries.receiveHint")}</p>
            {table}
            <Field label={t("deliveries.note")} className="max-w-md">
              {(ids) => <Input {...ids} name="note" />}
            </Field>
          </ActionForm>
        ) : (
          table
        )}

        {canTrack ? (
          <div className="grid items-start gap-6 lg:grid-cols-3">
            <Panel>
              <h2 className="mb-4">{t("deliveries.updateStage")}</h2>
              <ActionForm action={setStageAction} submitLabel={t("deliveries.save")}>
                {target}
                <Field label={t("deliveries.stage")}>
                  {(ids) => (
                    <Select {...ids} name="stage">
                      {deliveryPath(delivery.isImport)
                        .filter((stage) => stage !== "received" && stage !== delivery.stage)
                        .map((stage) => (
                          <option key={stage} value={stage}>
                            {t(`deliveryStages.${stage}`)}
                          </option>
                        ))}
                    </Select>
                  )}
                </Field>
                <Field label={t("deliveries.date")}>
                  {(ids) => (
                    <Input {...ids} name="date" type="date" defaultValue={today()} required />
                  )}
                </Field>
              </ActionForm>
            </Panel>
            <Panel>
              <h2 className="mb-4">{t("deliveries.forecast")}</h2>
              <ActionForm
                action={setForecastAction}
                submitLabel={t("deliveries.forecastSubmit")}
                variant="secondary"
              >
                {target}
                <Field label={t("deliveries.date")}>
                  {(ids) => (
                    <Input
                      {...ids}
                      name="expectedDate"
                      type="date"
                      defaultValue={delivery.expectedDate}
                      required
                    />
                  )}
                </Field>
                <Field label={t("deliveries.reason")}>
                  {(ids) => <Input {...ids} name="note" required minLength={3} />}
                </Field>
              </ActionForm>
            </Panel>
            <Panel>
              <h2 className="mb-1">{t("deliveries.writeOff")}</h2>
              <p className="mb-4 text-sm text-steel-700">{t("deliveries.writeOffHint")}</p>
              <ActionForm
                action={writeOffAction}
                submitLabel={t("deliveries.writeOff")}
                variant="danger"
              >
                {target}
                <Field label={t("deliveries.reason")}>
                  {(ids) => <Input {...ids} name="note" required minLength={3} />}
                </Field>
              </ActionForm>
            </Panel>
          </div>
        ) : null}

        <section>
          <h2 className="mb-3">{t("deliveries.history")}</h2>
          <ol className="grid gap-3 border-l-2 border-steel-300 pl-4">
            {delivery.events.map((event) => (
              <li key={event.id}>
                <p className="font-medium">{eventText(event)}</p>
                <p className="text-sm text-steel-700">
                  {event.actorName},{" "}
                  {format.dateTime(event.at, { dateStyle: "short", timeStyle: "short" })}
                </p>
                {event.note ? <p className="max-w-prose">{event.note}</p> : null}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}

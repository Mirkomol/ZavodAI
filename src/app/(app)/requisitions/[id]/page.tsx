import { Paperclip } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { Moment } from "@/components/day";
import { ExcelLink } from "@/components/excel-link";
import { Money } from "@/components/money";
import { Quantity } from "@/components/quantity";
import { SourceLabel } from "@/components/source-label";
import { StageShaft } from "@/components/stage-shaft";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Empty, PageHeader, Panel } from "@/components/ui/page";
import { Table, Td, Th } from "@/components/ui/table";
import { today } from "@/lib/clock";
import { loadById } from "@/lib/page-params";
import { listItemOptions } from "@/modules/catalog/service";
import { can } from "@/modules/identity/roles";
import { requireCtx } from "@/modules/identity/session";
import { totalsByCurrency } from "@/modules/requisitions/currencies";
import {
  canCancel,
  canEdit,
  isWorkStage,
  needsReapproval,
  returnTargets,
  stagePermission,
} from "@/modules/requisitions/domain/workflow";
import {
  DRAWING_EXTENSIONS,
  getRequisition,
  type RequisitionDetail,
} from "@/modules/requisitions/service";
import { listSuppliers } from "@/modules/suppliers/service";
import {
  addDrawingAction,
  addLineAction,
  advanceAction,
  cancelAction,
  removeLineAction,
  returnAction,
  saveLinesAction,
} from "../actions";
import { QuoteFields } from "./quote-fields";
import { RequisitionCheck } from "./requisition-check";

const APPROVE_LABEL = {
  draft: "toDirector",
  director: "approve",
  engineer: "approveEngineer",
  procurement: "approveProcurement",
  finance: "approveFinance",
} as const;

/** Har forma zayavka versiyasini yuboradi: eskirgan sahifadan özgartirib bölmaydi. */
function Target({ requisition }: { requisition: RequisitionDetail }) {
  return (
    <>
      <input type="hidden" name="id" value={requisition.id} />
      <input type="hidden" name="version" value={requisition.version} />
    </>
  );
}

export default async function RequisitionPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx();
  const requisition = await loadById((await params).id, (id) => getRequisition(ctx, id));
  const { stage, lines } = requisition;
  const permission = stagePermission(stage);
  const isOwner = permission !== null && can(ctx.actor.role, permission);
  const edit = {
    list: isOwner && canEdit(stage, "list"),
    quantity: isOwner && canEdit(stage, "quantity"),
    quote: isOwner && canEdit(stage, "quote"),
    drawing: isOwner && canEdit(stage, "drawing"),
  };
  const [t, suppliers, options] = await Promise.all([
    getTranslations(),
    edit.quote ? listSuppliers(ctx) : [],
    edit.list ? listItemOptions(ctx) : [],
  ]);
  const showPrices = can(ctx.actor.role, "prices.view");
  const showReceived = stage === "delivery" || stage === "completed";
  const totals = totalsByCurrency(lines);
  const pastDirector = stage === "engineer" || stage === "procurement" || stage === "finance";

  const table = (
    <Table>
      <thead>
        <tr>
          <Th>{t("requisitions.item")}</Th>
          <Th className="text-right">{t("requisitions.quantity")}</Th>
          {showReceived ? <Th className="text-right">{t("requisitions.received")}</Th> : null}
          {edit.quote ? (
            <Th>
              {t("requisitions.supplier")}, {t("requisitions.price")}, {t("requisitions.leadTime")}
            </Th>
          ) : (
            <>
              <Th>{t("requisitions.supplier")}</Th>
              {showPrices ? <Th className="text-right">{t("requisitions.price")}</Th> : null}
              <Th className="text-right">{t("requisitions.leadTime")}</Th>
            </>
          )}
        </tr>
      </thead>
      <tbody>
        {lines.map((line) => (
          <tr key={line.id}>
            <Td className="min-w-52">
              <span className="font-medium">{line.code}</span> {line.name}
              {line.drawings.map((file) => (
                <a
                  key={file.id}
                  href={`/api/drawings/${file.id}`}
                  className="flex items-center gap-1 text-blueprint hover:underline"
                >
                  <Paperclip aria-hidden className="size-3.5 shrink-0" />
                  {file.fileName}
                </a>
              ))}
              {line.needsDrawing && line.drawingCount === 0 ? (
                <span className="block text-warn">{t("requisitions.drawingNeeded")}</span>
              ) : null}
            </Td>
            <Td className="text-right">
              {edit.quantity ? (
                <>
                  <input type="hidden" name="lineId" value={line.id} />
                  <span className="flex items-center justify-end gap-1.5">
                    <Input
                      name={`quantity.${line.id}`}
                      type="number"
                      min={0.001}
                      step="any"
                      required
                      defaultValue={line.quantity}
                      aria-label={`${t("requisitions.quantity")}: ${line.code}`}
                      className="w-24 text-right"
                    />
                    <span className="text-steel-500">{t(`units.${line.unit}`)}</span>
                  </span>
                </>
              ) : (
                <Quantity value={line.quantity} unit={line.unit} />
              )}
              {pastDirector && line.directorQuantity !== line.quantity ? (
                <span className="block text-warn">
                  {t("requisitions.approvedWas", { value: line.directorQuantity ?? 0 })}
                </span>
              ) : null}
            </Td>
            {showReceived ? (
              <Td className="text-right">
                <Quantity value={line.received} />
              </Td>
            ) : null}
            {edit.quote ? (
              <Td>
                <QuoteFields
                  lineId={line.id}
                  itemCode={line.code}
                  suppliers={suppliers.filter(
                    (supplier) => supplier.active || supplier.id === line.supplierId,
                  )}
                  initial={{ ...line, supplierId: line.supplierId ?? line.defaultSupplierId }}
                />
              </Td>
            ) : (
              <>
                <Td>{line.supplierName}</Td>
                {showPrices ? (
                  <Td className="text-right">
                    {line.unitPrice !== null && line.currency ? (
                      <Money value={line.unitPrice} currency={line.currency} />
                    ) : null}
                  </Td>
                ) : null}
                <Td className="text-right">{line.leadTimeDays}</Td>
              </>
            )}
          </tr>
        ))}
      </tbody>
    </Table>
  );

  return (
    <>
      <PageHeader title={requisition.number}>
        {stage === "cancelled" ? <Badge tone="neutral">{t("stages.cancelled")}</Badge> : null}
        <ExcelLink kind="requisition" id={requisition.id} />
      </PageHeader>
      <p className="-mt-4 mb-6 flex flex-wrap gap-x-6 gap-y-1 text-steel-700">
        {requisition.orderId ? (
          <Link href={`/orders/${requisition.orderId}`} className="text-blueprint hover:underline">
            <SourceLabel source={requisition.source} orderNumber={requisition.orderNumber} />
          </Link>
        ) : (
          <SourceLabel source={requisition.source} orderNumber={null} />
        )}
        <span>{requisition.createdByName}</span>
        {requisition.note ? <span>{requisition.note}</span> : null}
      </p>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[13rem_minmax(0,1fr)]">
        {stage === "cancelled" ? null : <StageShaft stage={stage} />}
        <div className="grid min-w-0 gap-6">
          {isWorkStage(stage) && lines.length > 0 ? (
            <RequisitionCheck requisition={requisition} />
          ) : null}
          {lines.length === 0 ? (
            <Empty>{t("requisitions.noLines")}</Empty>
          ) : edit.quantity ? (
            <ActionForm
              action={saveLinesAction}
              submitLabel={t("requisitions.saveLines")}
              successLabel={t("common.saved")}
              variant="secondary"
            >
              <Target requisition={requisition} />
              {/* Versiya özgarsa maydonlar yangilanadi, "Saqlandi" yozuvi esa qoladi. */}
              <div key={requisition.version}>{table}</div>
            </ActionForm>
          ) : (
            table
          )}

          {totals.length > 0 ? (
            <p className="flex flex-wrap items-baseline gap-x-6 font-display text-2xl font-bold">
              <span className="font-sans text-base font-medium">{t("requisitions.total")}</span>
              {totals.map(({ currency, total }) => (
                <Money key={currency} value={total} currency={currency} />
              ))}
            </p>
          ) : null}

          {edit.list ? (
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
              <Panel>
                <h2 className="mb-4">{t("requisitions.addLine")}</h2>
                <ActionForm
                  action={addLineAction}
                  submitLabel={t("requisitions.addLine")}
                  successLabel={t("common.added")}
                  variant="secondary"
                  resetOnSuccess
                >
                  <Target requisition={requisition} />
                  <Field label={t("requisitions.item")}>
                    {(ids) => (
                      <Select {...ids} name="itemId">
                        {options.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.code} {item.name}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                  <Field label={t("requisitions.quantity")}>
                    {(ids) => (
                      <Input
                        {...ids}
                        name="quantity"
                        type="number"
                        min={0.001}
                        step="any"
                        required
                      />
                    )}
                  </Field>
                </ActionForm>
              </Panel>
              {lines.length > 0 ? (
                <Panel>
                  <h2 className="mb-4">{t("requisitions.remove")}</h2>
                  <ActionForm
                    action={removeLineAction}
                    submitLabel={t("requisitions.remove")}
                    variant="danger"
                  >
                    <Target requisition={requisition} />
                    <Field label={t("requisitions.item")}>
                      {(ids) => (
                        <Select {...ids} name="lineId">
                          {lines.map((line) => (
                            <option key={line.id} value={line.id}>
                              {line.code} {line.name}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                  </ActionForm>
                </Panel>
              ) : null}
            </div>
          ) : null}

          {edit.drawing && lines.length > 0 ? (
            <Panel>
              <h2 className="mb-4">{t("requisitions.uploadDrawing")}</h2>
              <ActionForm
                action={addDrawingAction}
                submitLabel={t("requisitions.uploadDrawing")}
                successLabel={t("common.added")}
                variant="secondary"
                resetOnSuccess
              >
                <Target requisition={requisition} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t("requisitions.item")}>
                    {(ids) => (
                      <Select {...ids} name="lineId">
                        {lines
                          .toSorted((a, b) => Number(b.needsDrawing) - Number(a.needsDrawing))
                          .map((line) => (
                            <option key={line.id} value={line.id}>
                              {line.code} {line.name}
                            </option>
                          ))}
                      </Select>
                    )}
                  </Field>
                  <Field label={t("requisitions.file")} hint={t("requisitions.drawingHint")}>
                    {(ids) => (
                      <Input
                        {...ids}
                        name="file"
                        type="file"
                        accept={DRAWING_EXTENSIONS.join(",")}
                        required
                        className="py-1.5"
                      />
                    )}
                  </Field>
                </div>
              </ActionForm>
            </Panel>
          ) : null}

          {isOwner && permission && stage in APPROVE_LABEL ? (
            <Panel className="border-blueprint/40">
              <h2 className="mb-4">{t("requisitions.decision")}</h2>
              {pastDirector && needsReapproval(lines) ? (
                <p className="mb-4 max-w-prose rounded-sm bg-warn-soft px-3 py-2 text-warn">
                  {t("requisitions.reapproval")}
                </p>
              ) : null}
              <ActionForm
                action={advanceAction}
                submitLabel={t(
                  `requisitions.${APPROVE_LABEL[stage as keyof typeof APPROVE_LABEL]}`,
                )}
              >
                <Target requisition={requisition} />
                {stage === "finance" ? (
                  <Field label={t("requisitions.paidOn")} className="max-w-52">
                    {(ids) => (
                      <Input
                        {...ids}
                        name="paidOn"
                        type="date"
                        max={today()}
                        defaultValue={today()}
                        required
                      />
                    )}
                  </Field>
                ) : null}
              </ActionForm>

              <div className="mt-6 flex flex-wrap gap-x-10 gap-y-6 border-t border-steel-200 pt-5">
                {returnTargets(stage).length > 0 ? (
                  <ActionForm
                    action={returnAction}
                    submitLabel={t("requisitions.return")}
                    variant="secondary"
                    className="w-full max-w-sm"
                  >
                    <Target requisition={requisition} />
                    <Field label={t("requisitions.returnTo")}>
                      {(ids) => (
                        <Select {...ids} name="toStage">
                          {returnTargets(stage).map((target) => (
                            <option key={target} value={target}>
                              {t(`stages.${target}`)}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                    <Field label={t("requisitions.reason")}>
                      {(ids) => <Textarea {...ids} name="reason" required minLength={3} />}
                    </Field>
                  </ActionForm>
                ) : null}
                {canCancel(stage) ? (
                  <ActionForm
                    action={cancelAction}
                    submitLabel={t("requisitions.cancel")}
                    variant="danger"
                    className="w-full max-w-sm content-start"
                  >
                    <Target requisition={requisition} />
                    <Field label={t("requisitions.reason")}>
                      {(ids) => <Textarea {...ids} name="reason" required minLength={3} />}
                    </Field>
                  </ActionForm>
                ) : null}
              </div>
            </Panel>
          ) : null}

          <section>
            <h2 className="mb-3">{t("requisitions.history")}</h2>
            <ol className="grid gap-3 border-l-2 border-steel-300 pl-4">
              {requisition.events.map((event) => (
                <li key={event.id}>
                  <p className="font-medium">
                    {event.fromStage
                      ? `${t(`stages.${event.fromStage}`)} → ${t(`stages.${event.toStage}`)}`
                      : t("requisitions.opening")}
                  </p>
                  <p className="text-sm text-steel-700">
                    {event.actorName}, <Moment value={event.at} />
                  </p>
                  {event.reason ? <p className="max-w-prose">{event.reason}</p> : null}
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </>
  );
}

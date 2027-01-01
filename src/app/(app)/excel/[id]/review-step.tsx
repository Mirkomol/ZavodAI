import { useFormatter, useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ActionForm } from "@/components/action-form";
import { Table, Td, Th } from "@/components/ui/table";
import { toLocale } from "@/i18n/locales";
import { changeId } from "@/modules/excel/domain/merge";
import type { CellValue } from "@/modules/excel/domain/values";
import { displayValue, type ImportReview } from "@/modules/excel/service";
import { applyImportAction } from "../actions";

/** Fayldagi farqlar. Hech narsa belgilanmasdan yozilmaydi, ziddiyatda tanlov majburiy. */
export function ReviewStep({ id, review }: { id: string; review: ImportReview }) {
  const t = useTranslations("excel");
  const format = useFormatter();
  const locale = toLocale(useLocale());
  const { plan, itemNames, fields } = review;
  const editable = fields.filter((field) => field.editable);
  const kindOf = new Map(fields.map((field) => [field.key, field.kind]));

  const fieldName = (key: string) => t(`fields.${key}` as "fields.code");
  const show = (key: string, value: CellValue): ReactNode => {
    const text = displayValue(locale, { key, kind: kindOf.get(key) }, value);
    if (text === null) return <span className="text-steel-500">{t("review.empty")}</span>;
    return typeof text === "number"
      ? format.number(text, { maximumFractionDigits: 3 })
      : String(text);
  };
  const item = (code: string) => (
    <>
      <span className="font-medium">{code}</span> {itemNames.get(code)}
    </>
  );
  /** Qator öchirish oldindan belgilanmaydi: Exceldan tasodifan tushib qolgan detal unutilib ketmasin. */
  const pick = (value: string, label: string, checked = true) => (
    <input
      type="checkbox"
      name="accept"
      value={value}
      defaultChecked={checked}
      aria-label={label}
      className="size-4 accent-blueprint"
    />
  );
  const selectable =
    plan.changes.length + plan.conflicts.length + plan.added.length + plan.removed.length;

  return (
    <div className="grid grid-cols-1 gap-8">
      <p>
        {t("review.summary", {
          changes: plan.changes.length,
          conflicts: plan.conflicts.length,
          added: plan.added.length,
          removed: plan.removed.length,
          problems: plan.problems.length,
          unchanged: plan.unchanged,
        })}
      </p>

      {selectable === 0 ? (
        plan.problems.length === 0 ? (
          <p>{t("review.nothing")}</p>
        ) : null
      ) : (
        <ActionForm
          key={review.fingerprint}
          action={applyImportAction}
          submitLabel={t("review.apply")}
          className="gap-8"
        >
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="fingerprint" value={review.fingerprint} />

          {plan.conflicts.length > 0 ? (
            <section>
              <h2 className="mb-1">{t("review.conflicts")}</h2>
              <p className="mb-3 max-w-prose text-sm text-steel-700">{t("review.conflictsHint")}</p>
              <ul className="grid gap-3">
                {plan.conflicts.map((conflict) => {
                  const name = changeId("conflict", conflict.code, conflict.field);
                  return (
                    <li key={name} className="rounded border border-warn-mark bg-sheet p-4">
                      <fieldset>
                        <legend className="float-left mb-3 w-full">
                          {item(conflict.code)}, {fieldName(conflict.field)}
                        </legend>
                        <div className="clear-both grid gap-2 sm:grid-cols-3">
                          <div className="rounded-sm bg-steel-50 px-3 py-2">
                            <p className="text-sm text-steel-700">{t("review.base")}</p>
                            <p>{show(conflict.field, conflict.base)}</p>
                          </div>
                          {(["file", "system"] as const).map((side) => (
                            <label
                              key={side}
                              className="flex cursor-pointer items-start gap-3 rounded-sm border border-steel-300 px-3 py-2 has-checked:border-blueprint has-checked:bg-blueprint-soft"
                            >
                              <input
                                type="radio"
                                name={name}
                                value={side}
                                required
                                className="mt-1 size-4 accent-blueprint"
                              />
                              <span>
                                <span className="block text-sm text-steel-700">
                                  {t(side === "file" ? "review.file" : "review.now")}
                                </span>
                                <span className="font-medium">
                                  {show(conflict.field, conflict[side])}
                                </span>
                              </span>
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {plan.changes.length > 0 ? (
            <section>
              <h2 className="mb-3">{t("review.changes")}</h2>
              <Table>
                <thead>
                  <tr>
                    <Th className="w-12">{t("review.take")}</Th>
                    <Th>{t("review.item")}</Th>
                    <Th>{t("review.field")}</Th>
                    <Th className="text-right">{t("review.now")}</Th>
                    <Th className="text-right">{t("review.file")}</Th>
                  </tr>
                </thead>
                <tbody>
                  {plan.changes.map(({ code, field, system, file }) => {
                    const key = changeId("change", code, field);
                    return (
                      <tr key={key}>
                        <Td>{pick(key, `${code}, ${fieldName(field)}`)}</Td>
                        <Td>{item(code)}</Td>
                        <Td>{fieldName(field)}</Td>
                        <Td className="text-right text-steel-700">{show(field, system)}</Td>
                        <Td className="text-right font-medium">{show(field, file)}</Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </section>
          ) : null}

          {plan.added.length > 0 ? (
            <section>
              <h2 className="mb-3">{t("review.added")}</h2>
              <Table>
                <thead>
                  <tr>
                    <Th className="w-12">{t("review.take")}</Th>
                    <Th>{t("review.item")}</Th>
                    {editable.map((field) => (
                      <Th key={field.key}>{fieldName(field.key)}</Th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {plan.added.map(({ code, values }) => (
                    <tr key={code}>
                      <Td>{pick(changeId("add", code), code)}</Td>
                      <Td>{item(code)}</Td>
                      {editable.map((field) => (
                        <Td key={field.key}>{show(field.key, values[field.key] ?? null)}</Td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </Table>
            </section>
          ) : null}

          {plan.removed.length > 0 ? (
            <section>
              <h2 className="mb-1">{t("review.removed")}</h2>
              <p className="mb-3 text-sm text-steel-700">{t("review.removedHint")}</p>
              <ul className="divide-y divide-steel-100 rounded border border-steel-200 bg-sheet text-sm">
                {plan.removed.map(({ code, changedInSystem }) => (
                  <li key={code} className="flex flex-wrap items-center gap-3 px-3 py-2">
                    {pick(changeId("remove", code), code, false)}
                    <span>{item(code)}</span>
                    {changedInSystem ? (
                      <span className="text-warn">{t("review.removedChanged")}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </ActionForm>
      )}

      {plan.problems.length > 0 ? (
        <section>
          <h2 className="mb-1">{t("review.problems")}</h2>
          <p className="mb-3 max-w-prose text-sm text-steel-700">{t("review.problemsHint")}</p>
          <Table>
            <thead>
              <tr>
                <Th className="text-right">{t("review.row")}</Th>
                <Th>{t("review.item")}</Th>
                <Th>{t("review.field")}</Th>
                <Th>{t("review.problem")}</Th>
              </tr>
            </thead>
            <tbody>
              {plan.problems.map(({ row, code, field, problem }) => (
                <tr key={`${row}.${field}`}>
                  <Td className="text-right">{row}</Td>
                  <Td>{code}</Td>
                  <Td>{field ? fieldName(field) : null}</Td>
                  <Td>{t(`problems.${problem}`)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </section>
      ) : null}
    </div>
  );
}

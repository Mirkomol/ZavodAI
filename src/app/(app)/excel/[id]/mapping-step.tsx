import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Panel } from "@/components/ui/page";
import { Table, Td, Th } from "@/components/ui/table";
import { listProducts } from "@/modules/catalog/service";
import { describeMapping } from "@/modules/excel/service";
import { requireCtx } from "@/modules/identity/session";
import { saveMappingAction } from "../actions";

/** 0 → A, 25 → Z, 26 → AA: xodim ustunni Exceldagi harfi bilan taniydi. */
function columnLetter(index: number): string {
  const rest = Math.floor(index / 26);
  return (rest > 0 ? columnLetter(rest - 1) : "") + String.fromCharCode(65 + (index % 26));
}

const toIndex = (value: string | undefined, offset = 0) => {
  const number = Number(value);
  return value && Number.isInteger(number) ? number - offset : undefined;
};

interface MappingStepProps {
  id: string;
  choice: { kind?: string; sheet?: string; headerRow?: string };
}

export async function MappingStep({ id, choice }: MappingStepProps) {
  const ctx = await requireCtx();
  const [t, mapping] = await Promise.all([
    getTranslations("excel"),
    describeMapping(ctx, id, {
      kind: choice.kind,
      sheet: toIndex(choice.sheet),
      headerRow: toIndex(choice.headerRow, 1),
    }),
  ]);
  const products = mapping.kind === "bom" ? await listProducts(ctx) : [];
  const header = (index: number) => {
    const name = mapping.headers[index];
    return t("mapping.column", {
      letter: columnLetter(index),
      name: name === null || name === undefined ? t("mapping.unnamed") : String(name),
    });
  };

  return (
    <div className="grid grid-cols-1 gap-6">
      <p className="max-w-prose">
        {t(mapping.remembered ? "mapping.remembered" : "mapping.intro")}
      </p>

      <form className="flex flex-wrap items-end gap-4">
        <Field label={t("mapping.kind")} className="w-64">
          {(ids) => (
            <Select {...ids} name="kind" defaultValue={mapping.kind}>
              {mapping.kinds.map((kind) => (
                <option key={kind} value={kind}>
                  {t(`kinds.${kind}`)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {mapping.sheets.length > 1 ? (
          <Field label={t("mapping.sheet")} className="w-48">
            {(ids) => (
              <Select {...ids} name="sheet" defaultValue={mapping.sheet}>
                {mapping.sheets.map((name, index) => (
                  <option key={name} value={index}>
                    {name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : null}
        <Field label={t("mapping.headerRow")} className="w-36">
          {(ids) => (
            <Input
              {...ids}
              name="headerRow"
              type="number"
              min={1}
              defaultValue={mapping.headerRow + 1}
            />
          )}
        </Field>
        <Button type="submit" variant="secondary">
          {t("mapping.show")}
        </Button>
      </form>

      <Panel>
        <ActionForm
          key={`${mapping.kind}.${mapping.sheet}.${mapping.headerRow}`}
          action={saveMappingAction}
          submitLabel={t("mapping.submit")}
        >
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="kind" value={mapping.kind} />
          <input type="hidden" name="sheet" value={mapping.sheet} />
          <input type="hidden" name="headerRow" value={mapping.headerRow} />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {mapping.kind === "bom" ? (
              <Field label={t("mapping.product")}>
                {(ids) => (
                  <Select {...ids} name="entityId" required>
                    {products.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.code} {product.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            ) : null}
            {mapping.fields.map(({ key, required }) => (
              <Field key={key} label={t(`fields.${key}` as "fields.code")}>
                {(ids) => (
                  <Select
                    {...ids}
                    name={`column.${key}`}
                    required={required}
                    defaultValue={mapping.columns[key] ?? ""}
                  >
                    <option value="">{t("mapping.notUsed")}</option>
                    {mapping.headers.map((_, index) => (
                      <option key={columnLetter(index)} value={index}>
                        {header(index)}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            ))}
          </div>
        </ActionForm>
      </Panel>

      <section>
        <h2 className="mb-3">{t("mapping.sample")}</h2>
        <Table>
          <thead>
            <tr>
              {mapping.headers.map((_, index) => (
                <Th key={columnLetter(index)}>{header(index)}</Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {mapping.sample.map((row, rowIndex) => (
              <tr key={`${mapping.headerRow + rowIndex + 2}`}>
                {row.map((cell, index) => (
                  <Td key={columnLetter(index)}>{cell === null ? null : String(cell)}</Td>
                ))}
              </tr>
            ))}
          </tbody>
        </Table>
      </section>
    </div>
  );
}

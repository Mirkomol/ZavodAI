import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { Disclosure } from "@/components/ui/disclosure";
import { Field, Input, Select } from "@/components/ui/field";
import { Empty, PageHeader } from "@/components/ui/page";
import { Table, Td, Th } from "@/components/ui/table";
import { can } from "@/modules/identity/roles";
import { requireCtx } from "@/modules/identity/session";
import { COUNTRIES, listSuppliers } from "@/modules/suppliers/service";
import { createSupplierAction, setSupplierActiveAction } from "./actions";

export default async function SuppliersPage() {
  const ctx = await requireCtx();
  const canManage = can(ctx.actor.role, "suppliers.manage");
  const [t, suppliers] = await Promise.all([getTranslations(), listSuppliers(ctx)]);
  const country = (code: string) => {
    const known = COUNTRIES.find((item) => item === code);
    return known ? t(`countries.${known}`) : code;
  };
  return (
    <>
      <PageHeader title={t("suppliers.title")} hint={t("suppliers.hint")} />
      {canManage ? (
        <Disclosure label={t("suppliers.add")}>
          <ActionForm
            action={createSupplierAction}
            submitLabel={t("suppliers.add")}
            successLabel={t("common.added")}
            resetOnSuccess
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("suppliers.name")}>
                {(ids) => <Input {...ids} name="name" required minLength={2} />}
              </Field>
              <Field label={t("suppliers.country")}>
                {(ids) => (
                  <Select {...ids} name="country">
                    {COUNTRIES.map((code) => (
                      <option key={code} value={code}>
                        {t(`countries.${code}`)}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label={t("suppliers.leadTimeInput")}>
                {(ids) => (
                  <Input {...ids} name="leadTimeDays" type="number" min={1} max={365} required />
                )}
              </Field>
              <Field label={t("suppliers.contact")}>
                {(ids) => <Input {...ids} name="contact" />}
              </Field>
            </div>
          </ActionForm>
        </Disclosure>
      ) : null}
      {suppliers.length === 0 ? (
        <Empty>{t("suppliers.empty")}</Empty>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>{t("suppliers.name")}</Th>
              <Th>{t("suppliers.country")}</Th>
              <Th>{t("suppliers.leadTime")}</Th>
              <Th>{t("suppliers.contact")}</Th>
              <Th>{t("suppliers.status")}</Th>
              {canManage ? <Th /> : null}
            </tr>
          </thead>
          <tbody>
            {suppliers.map((supplier) => (
              <tr key={supplier.id}>
                <Td className="font-medium">{supplier.name}</Td>
                <Td>{country(supplier.country)}</Td>
                <Td>{t("suppliers.leadTimeDays", { days: supplier.leadTimeDays })}</Td>
                <Td>{supplier.contact}</Td>
                <Td>{t(supplier.active ? "suppliers.active" : "suppliers.inactive")}</Td>
                {canManage ? (
                  <Td>
                    <ActionForm
                      action={setSupplierActiveAction}
                      submitLabel={t(supplier.active ? "suppliers.stop" : "suppliers.resume")}
                      variant="secondary"
                      className="justify-end"
                    >
                      <input type="hidden" name="id" value={supplier.id} />
                      <input type="hidden" name="active" value={String(!supplier.active)} />
                    </ActionForm>
                  </Td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}

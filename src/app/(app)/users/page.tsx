import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { Field, Input, Select } from "@/components/ui/field";
import { PageHeader, Panel } from "@/components/ui/page";
import { Table, Td, Th } from "@/components/ui/table";
import { MIN_PASSWORD_LENGTH } from "@/modules/identity/auth";
import { ROLES } from "@/modules/identity/roles";
import { listUsers } from "@/modules/identity/service";
import { requireCtx } from "@/modules/identity/session";
import { createUserAction, updateUserAction } from "./actions";

export default async function UsersPage() {
  const ctx = await requireCtx();
  const [t, roles, users] = await Promise.all([
    getTranslations("users"),
    getTranslations("roles"),
    listUsers(ctx),
  ]);

  return (
    <>
      <PageHeader title={t("title")} hint={t("hint")} />
      <Table>
        <thead>
          <tr>
            <Th>{t("name")}</Th>
            <Th>{t("email")}</Th>
            <Th>
              {t("role")} / {t("status")}
            </Th>
          </tr>
        </thead>
        <tbody>
          {users.map((user) => (
            <tr key={user.id}>
              <Td className="whitespace-nowrap font-medium">{user.name}</Td>
              <Td>{user.email}</Td>
              <Td>
                {user.id === ctx.actor.id ? (
                  `${roles(user.role)} (${t("you")})`
                ) : (
                  <ActionForm
                    action={updateUserAction}
                    submitLabel={t("save")}
                    successLabel={t("saved")}
                    variant="secondary"
                    className="flex items-center gap-2"
                  >
                    <input type="hidden" name="id" value={user.id} />
                    <Select
                      name="role"
                      defaultValue={user.role}
                      aria-label={`${t("role")}: ${user.name}`}
                      className="w-40"
                    >
                      {ROLES.map((role) => (
                        <option key={role} value={role}>
                          {roles(role)}
                        </option>
                      ))}
                    </Select>
                    <Select
                      name="active"
                      defaultValue={String(user.active)}
                      aria-label={`${t("status")}: ${user.name}`}
                      className="w-36"
                    >
                      <option value="true">{t("active")}</option>
                      <option value="false">{t("inactive")}</option>
                    </Select>
                    <Input
                      name="password"
                      type="password"
                      minLength={MIN_PASSWORD_LENGTH}
                      autoComplete="new-password"
                      placeholder={t("newPassword")}
                      aria-label={`${t("newPassword")}: ${user.name}`}
                      className="w-40"
                    />
                  </ActionForm>
                )}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>

      <Panel className="mt-8 max-w-3xl">
        <h2 className="mb-4">{t("add")}</h2>
        <ActionForm
          action={createUserAction}
          submitLabel={t("add")}
          successLabel={t("added")}
          resetOnSuccess
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("name")}>
              {(ids) => <Input {...ids} name="name" required minLength={2} autoComplete="off" />}
            </Field>
            <Field label={t("email")}>
              {(ids) => <Input {...ids} name="email" type="email" required autoComplete="off" />}
            </Field>
            <Field label={t("password")} hint={t("passwordHint")}>
              {(ids) => (
                <Input
                  {...ids}
                  name="password"
                  type="password"
                  required
                  minLength={MIN_PASSWORD_LENGTH}
                  autoComplete="new-password"
                />
              )}
            </Field>
            <Field label={t("role")}>
              {(ids) => (
                <Select {...ids} name="role" defaultValue="planner">
                  {ROLES.map((role) => (
                    <option key={role} value={role}>
                      {roles(role)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
        </ActionForm>
      </Panel>
    </>
  );
}

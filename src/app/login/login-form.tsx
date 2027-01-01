"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { authClient } from "@/components/shell/auth-client";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

type Failure = "invalid" | "disabled" | "tooMany" | "failed";

function toFailure(error: { status: number; code?: string }): Failure {
  if (error.code === "ACCOUNT_DISABLED") return "disabled";
  if (error.status === 429) return "tooMany";
  return error.status === 401 || error.status === 400 ? "invalid" : "failed";
}

export function LoginForm() {
  const t = useTranslations("login");
  const router = useRouter();
  const [failure, setFailure] = useState<Failure | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(data: FormData) {
    setPending(true);
    setFailure(null);
    const { error } = await authClient.signIn.email({
      email: String(data.get("email")),
      password: String(data.get("password")),
    });
    if (error) {
      setFailure(toFailure(error));
      setPending(false);
      return;
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <form
      method="post"
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit(new FormData(event.currentTarget));
      }}
    >
      <Field label={t("email")}>
        {(ids) => <Input {...ids} name="email" type="email" autoComplete="username" required />}
      </Field>
      <Field label={t("password")}>
        {(ids) => (
          <Input
            {...ids}
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        )}
      </Field>
      <p role="alert" className="text-sm text-late empty:hidden">
        {failure ? t(failure) : null}
      </p>
      <Button type="submit" disabled={pending}>
        {t("submit")}
      </Button>
    </form>
  );
}

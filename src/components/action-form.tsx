"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, startTransition, useActionState, useEffect, useRef } from "react";
import type { ActionState } from "@/lib/action";
import { cn } from "@/lib/cn";
import { Button } from "./ui/button";

type FormAction = (previous: ActionState, formData: FormData) => Promise<ActionState>;

interface ActionFormProps {
  action: FormAction;
  submitLabel: string;
  successLabel?: string;
  variant?: "primary" | "secondary" | "danger";
  /** Muvaffaqiyatdan keyin maydonlarni tozalash (yangi yozuv qöshish formalari uchun). */
  resetOnSuccess?: boolean;
  className?: string;
  children?: ReactNode;
}

export function ActionForm({
  action,
  submitLabel,
  successLabel,
  variant,
  resetOnSuccess = false,
  className,
  children,
}: ActionFormProps) {
  const [state, dispatch, pending] = useActionState(action, { status: "idle" });
  const errors = useTranslations("errors");
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.status === "ok" && resetOnSuccess) formRef.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form
      ref={formRef}
      className={cn("grid grid-cols-1 gap-4", className)}
      // `action` prop React'da formani avtomatik tozalaydi; xatoda kiritilgan matn yöqolmasligi kerak.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => dispatch(data));
      }}
    >
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant={variant} disabled={pending}>
          {submitLabel}
        </Button>
        <p
          role="status"
          className={cn(
            "text-sm empty:sr-only",
            state.status === "error" ? "text-late" : "text-ok",
          )}
        >
          {state.status === "error" ? errors(state.code) : null}
          {state.status === "ok" ? successLabel : null}
        </p>
      </div>
    </form>
  );
}

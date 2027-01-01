import { type ComponentProps, type ReactNode, useId } from "react";
import { cn } from "@/lib/cn";

const control =
  "h-9 w-full rounded-control border border-steel-300 bg-sheet px-3 text-sm text-ink placeholder:text-steel-500 hover:border-steel-500 focus-visible:border-blueprint focus-visible:outline-3 focus-visible:outline-offset-0 focus-visible:outline-blueprint/35 disabled:bg-steel-50 disabled:text-steel-500 file:mr-3 file:cursor-pointer file:font-medium file:text-blueprint";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(control, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(control, "pr-8", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(control, "h-auto min-h-20 py-2", className)} {...props} />;
}

interface FieldProps {
  label: string;
  hint?: string;
  className?: string;
  children: (ids: { id: string; "aria-describedby"?: string }) => ReactNode;
}

export function Field({ label, hint, className, children }: FieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-steel-700">
        {label}
      </label>
      {children({ id, ...(hint ? { "aria-describedby": hintId } : {}) })}
      {hint ? (
        <p id={hintId} className="text-xs text-steel-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

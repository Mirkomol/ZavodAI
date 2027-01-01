import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function PageHeader({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <h1>{title}</h1>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </header>
  );
}

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className={cn("rounded border border-steel-200 bg-sheet p-4", className)}>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="max-w-prose rounded border border-dashed border-steel-300 bg-steel-50 px-5 py-8 text-steel-700">
      {children}
    </p>
  );
}

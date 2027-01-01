import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface PageHeaderProps {
  title: ReactNode;
  /** Sahifa nima uchun kerakligi, bitta gap. */
  hint?: ReactNode;
  children?: ReactNode;
}

export function PageHeader({ title, hint, children }: PageHeaderProps) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1>{title}</h1>
        {hint ? <p className="mt-1.5 max-w-prose text-steel-700">{hint}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </header>
  );
}

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("card p-5", className)}>{children}</section>;
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="max-w-prose rounded-card bg-steel-100 px-6 py-8 text-steel-700">{children}</p>
  );
}

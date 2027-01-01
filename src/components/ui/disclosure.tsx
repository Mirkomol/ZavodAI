import { Plus } from "lucide-react";
import type { ReactNode } from "react";

/** Yangi yozuv formasi: kerak bölganda ochiladi, röyxatni tösib turmaydi. */
export function Disclosure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="group mb-6 open:card">
      <summary className="flex h-9 w-fit cursor-pointer list-none items-center gap-2 rounded-full bg-blueprint px-4 text-sm font-medium text-white shadow-sm hover:bg-blueprint-dark group-open:m-4 group-open:bg-steel-100 group-open:text-ink group-open:shadow-none">
        <Plus aria-hidden className="size-4 transition-transform group-open:rotate-45" />
        {label}
      </summary>
      <div className="max-w-4xl border-t border-steel-200 p-5">{children}</div>
    </details>
  );
}

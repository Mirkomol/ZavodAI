import { Plus } from "lucide-react";
import type { ReactNode } from "react";

/** Yangi yozuv formasi: kerak bölganda ochiladi, röyxatni tösib turmaydi. */
export function Disclosure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="group mb-6 rounded border border-steel-200 bg-sheet">
      <summary className="flex w-fit cursor-pointer list-none items-center gap-2 px-4 py-2.5 text-sm font-medium text-blueprint">
        <Plus aria-hidden className="size-4 transition-transform group-open:rotate-45" />
        {label}
      </summary>
      <div className="max-w-4xl border-t border-steel-200 p-4">{children}</div>
    </details>
  );
}

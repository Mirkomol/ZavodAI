import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export function Table({ className, ...props }: ComponentProps<"table">) {
  // `relative`: ichidagi sr-only yozuvlar sahifani yon tomonga kengaytirib yubormasin.
  return (
    <div className="relative overflow-x-auto rounded border border-steel-200 bg-sheet">
      <table className={cn("w-full border-collapse text-sm", className)} {...props} />
    </div>
  );
}

export function Th({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      scope="col"
      className={cn(
        "border-b border-steel-200 bg-steel-50 px-3 py-2 text-left font-medium text-steel-700",
        className,
      )}
      {...props}
    />
  );
}

export function Td({ className, ...props }: ComponentProps<"td">) {
  return (
    <td className={cn("border-b border-steel-100 px-3 py-2 align-middle", className)} {...props} />
  );
}

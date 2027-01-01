import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export function Table({ className, ...props }: ComponentProps<"table">) {
  // `relative`: ichidagi sr-only yozuvlar sahifani yon tomonga kengaytirib yubormasin.
  return (
    <div className="card relative overflow-x-auto">
      <table
        className={cn(
          "w-full border-collapse text-sm [&_tbody_tr:hover]:bg-steel-50 [&_tbody_tr:last-child_td]:border-b-0",
          className,
        )}
        {...props}
      />
    </div>
  );
}

export function Th({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      scope="col"
      className={cn(
        "border-b border-steel-200 px-4 py-2.5 text-left text-[0.8125rem] font-medium text-steel-500",
        className,
      )}
      {...props}
    />
  );
}

export function Td({ className, ...props }: ComponentProps<"td">) {
  return (
    <td className={cn("border-b border-steel-100 px-4 py-3 align-middle", className)} {...props} />
  );
}

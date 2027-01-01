import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type Tone = "ok" | "warn" | "late" | "neutral";

const TONES: Record<Tone, { box: string; mark: string }> = {
  ok: { box: "bg-ok-soft text-ok", mark: "bg-ok-mark" },
  warn: { box: "bg-warn-soft text-warn", mark: "bg-warn-mark" },
  late: { box: "bg-late-soft text-late", mark: "bg-late-mark" },
  neutral: { box: "bg-steel-100 text-steel-700", mark: "bg-steel-500" },
};

/** Holat rang bilan ham, söz bilan ham beriladi: rangni ajrata olmaydiganlar ham öqiydi. */
export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[0.8125rem] font-medium",
        TONES[tone].box,
      )}
    >
      <span aria-hidden className={cn("size-2 rounded-full", TONES[tone].mark)} />
      {children}
    </span>
  );
}

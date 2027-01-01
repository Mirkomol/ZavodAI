import { cn } from "@/lib/cn";

/** AI analitikning belgisi: hamma joyda bir xil, javob kutilayotganda tezroq aylanadi. */
export function AiOrb({ busy = false, className }: { busy?: boolean; className?: string }) {
  return (
    <span aria-hidden data-busy={busy} className={cn("ai-orb block size-10 shrink-0", className)} />
  );
}

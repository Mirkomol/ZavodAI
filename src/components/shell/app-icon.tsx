import { cn } from "@/lib/cn";

/** Dastur belgisi: lift eshigi. src/app/icon.svg bilan bir xil shakl. */
export function AppIcon({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-[26%] bg-linear-to-b from-[#3b9dff] to-[#0059d0] shadow-sm",
        className,
      )}
    >
      <svg viewBox="12 8 40 48" className="h-[70%]" role="presentation">
        <rect x="17" y="12" width="30" height="40" rx="5" fill="#fff" />
        <path d="M32 12v40" stroke="#0069d9" strokeWidth="2.5" />
        <path d="m20.500 30 4-5 4 5zM35.500 34l4 5 4-5z" fill="#0069d9" />
      </svg>
    </span>
  );
}

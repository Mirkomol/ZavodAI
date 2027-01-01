"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useId, useRef } from "react";

interface MenuSheetProps {
  label: ReactNode;
  className: string;
  children: ReactNode;
}

/** Pastdan chiqadigan oyna. Ochish, Esc va tashqarini bosib yopish brauzerning öz `popover`ida. */
export function MenuSheet({ label, className, children }: MenuSheetProps) {
  const id = useId();
  const sheet = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  // Bölim tanlangach oyna yopiladi.
  useEffect(() => {
    if (sheet.current?.matches(":popover-open")) sheet.current.hidePopover();
  }, [pathname]);

  return (
    <>
      <button type="button" popoverTarget={id} className={className}>
        {label}
      </button>
      <div
        ref={sheet}
        id={id}
        popover="auto"
        className="inset-x-0 bottom-0 top-auto m-0 max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-[1.5rem] bg-sheet p-4 text-ink shadow-2xl backdrop:bg-black/30"
      >
        <div aria-hidden className="mx-auto mb-4 h-1 w-9 rounded-full bg-steel-300" />
        {children}
      </div>
    </>
  );
}

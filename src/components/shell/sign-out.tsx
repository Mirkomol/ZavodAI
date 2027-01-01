"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { authClient } from "./auth-client";

export function SignOut({ label }: { label: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="ml-auto grid size-8 shrink-0 cursor-pointer place-items-center rounded-control text-steel-500 hover:bg-steel-100 hover:text-ink"
      onClick={async () => {
        await authClient.signOut();
        router.replace("/login");
        router.refresh();
      }}
    >
      <LogOut aria-hidden className="size-4.5" />
    </button>
  );
}

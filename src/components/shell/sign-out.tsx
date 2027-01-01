"use client";

import { useRouter } from "next/navigation";
import { authClient } from "./auth-client";

export function SignOut({ label }: { label: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="cursor-pointer text-sm opacity-70 hover:opacity-100"
      onClick={async () => {
        await authClient.signOut();
        router.replace("/login");
        router.refresh();
      }}
    >
      {label}
    </button>
  );
}

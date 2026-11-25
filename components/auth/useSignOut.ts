"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

/** Signs out through Neon Auth, then returns to the home page with fresh server data. */
export function useSignOut() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    if (pending) return;
    setFailed(false);
    setPending(true);
    try {
      const { error } = await authClient.signOut();
      if (error) throw error;
      router.push("/");
      router.refresh();
    } catch {
      setFailed(true);
      setPending(false);
    }
  }

  return { signOut, pending, failed };
}

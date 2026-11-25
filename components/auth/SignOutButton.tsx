"use client";

import { useRouter } from "next/navigation";
import { useState, type ComponentProps } from "react";
import { Button } from "@/components/ui/Button";
import { authClient } from "@/lib/auth-client";

/** Signs out through Neon Auth, then returns to the home page with fresh server data. */
export function SignOutButton({
  variant = "secondary",
  className,
}: Pick<ComponentProps<typeof Button>, "variant" | "className">) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function onClick() {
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

  return (
    <>
      <Button
        variant={variant}
        className={className}
        onClick={onClick}
        loading={pending}
      >
        {failed ? "Try signing out again" : "Sign out"}
      </Button>
      <span role="status" className="sr-only">
        {failed ? "Sign out failed. Please try again." : ""}
      </span>
    </>
  );
}

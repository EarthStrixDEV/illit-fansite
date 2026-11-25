"use client";

import type { ComponentProps } from "react";
import { Button } from "@/components/ui/Button";
import { useSignOut } from "./useSignOut";

/** IllitKit sign-out button for public pages. The admin sidebar has its own (components/admin/AdminSignOut). */
export function SignOutButton({
  variant = "secondary",
  className,
}: Pick<ComponentProps<typeof Button>, "variant" | "className">) {
  const { signOut, pending, failed } = useSignOut();

  return (
    <>
      <Button
        variant={variant}
        className={className}
        onClick={signOut}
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

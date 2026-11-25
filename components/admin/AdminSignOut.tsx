"use client";

import { useSignOut } from "@/components/auth/useSignOut";

export function AdminSignOut() {
  const { signOut, pending, failed } = useSignOut();
  return (
    <>
      <button
        type="button"
        className="adm-nav-link"
        onClick={signOut}
        disabled={pending}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M10 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4M15 8l4 4-4 4M19 12H9" />
        </svg>
        {failed ? "Try signing out again" : "Sign out"}
      </button>
      <span role="status" className="sr-only">
        {failed ? "Sign out failed. Please try again." : ""}
      </span>
    </>
  );
}

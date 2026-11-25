"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage } from "./auth-messages";

type Mode = "sign-in" | "sign-up";
type Pending = "password" | "google" | null;

const COPY = {
  "sign-in": {
    submit: "Sign in",
    google: "Continue with Google",
    switchPrompt: "New here?",
    switchLabel: "Create an account",
    switchPath: "/auth/sign-up",
  },
  "sign-up": {
    submit: "Create account",
    google: "Continue with Google",
    switchPrompt: "Already have an account?",
    switchLabel: "Sign in",
    switchPath: "/auth/sign-in",
  },
} as const;

const INPUT =
  "min-h-12 w-full rounded-full border-2 border-ink bg-surface px-5 text-base text-ink placeholder:text-muted";

function Field({
  id,
  label,
  hint,
  ...input
}: {
  id: string;
  label: string;
  hint?: string;
} & React.ComponentProps<"input">) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-display text-sm font-bold text-ink">
        {label}
      </label>
      <input
        id={id}
        name={id}
        className={INPUT}
        aria-describedby={hint ? `${id}-hint` : undefined}
        {...input}
      />
      {hint && (
        <p id={`${id}-hint`} className="px-2 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

/**
 * Email + password form (plus Google) for /auth/sign-in and /auth/sign-up.
 * `redirectTo` must already be a safe same-origin path (run it through safeRedirect on the server).
 */
export function AuthForm({
  mode,
  redirectTo,
}: {
  mode: Mode;
  redirectTo: string;
}) {
  const router = useRouter();
  const copy = COPY[mode];
  const [pending, setPending] = useState<Pending>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Keep the destination when switching between the two pages.
  const switchHref =
    redirectTo === "/"
      ? copy.switchPath
      : `${copy.switchPath}?redirectTo=${encodeURIComponent(redirectTo)}`;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const name = String(form.get("name") ?? "").trim();

    if (mode === "sign-up" && !name) {
      setError("Enter a display name.");
      return;
    }

    setError(null);
    setNotice(null);
    setPending("password");
    try {
      const result =
        mode === "sign-in"
          ? await authClient.signIn.email({ email, password })
          : await authClient.signUp.email({ email, password, name });
      if (result.error) {
        setError(authErrorMessage(result.error));
        setPending(null);
        return;
      }
      // No token means the account exists but the email still has to be verified.
      if (mode === "sign-up" && !result.data?.token) {
        setNotice(
          "Account created. Check your inbox to verify your email, then sign in.",
        );
        setPending(null);
        return;
      }
      router.push(redirectTo);
      router.refresh();
    } catch (error) {
      setError(authErrorMessage(error));
      setPending(null);
    }
  }

  async function onGoogle() {
    if (pending) return;
    setError(null);
    setNotice(null);
    setPending("google");
    try {
      // On success the browser leaves for Google; the page stays in its pending state until then.
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: redirectTo,
      });
      if (result.error) {
        setError(authErrorMessage(result.error));
        setPending(null);
      }
    } catch (error) {
      setError(authErrorMessage(error));
      setPending(null);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Button
        variant="secondary"
        className="w-full"
        onClick={onGoogle}
        loading={pending === "google"}
        disabled={pending === "password"}
      >
        {copy.google}
      </Button>

      <div
        className="flex items-center gap-3 text-sm text-muted"
        aria-hidden="true"
      >
        <span className="h-0.5 flex-1 bg-line" />
        or use email
        <span className="h-0.5 flex-1 bg-line" />
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        {mode === "sign-up" && (
          <Field
            id="name"
            label="Display name"
            type="text"
            autoComplete="nickname"
            maxLength={60}
            required
          />
        )}
        <Field
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          required
        />
        <Field
          id="password"
          label="Password"
          type="password"
          autoComplete={
            mode === "sign-in" ? "current-password" : "new-password"
          }
          required
          minLength={mode === "sign-up" ? 8 : undefined}
          maxLength={128}
          hint={mode === "sign-up" ? "At least 8 characters." : undefined}
        />

        <div aria-live="polite" className="empty:hidden">
          {error && (
            <p className="rounded-2xl border-2 border-pop-ink px-4 py-3 text-sm font-semibold text-pop-ink">
              {error}
            </p>
          )}
          {notice && (
            <p className="rounded-2xl border-2 border-blue-ink px-4 py-3 text-sm font-semibold text-blue-ink">
              {notice}
            </p>
          )}
        </div>

        <Button
          type="submit"
          className="w-full"
          loading={pending === "password"}
          disabled={pending === "google"}
        >
          {copy.submit}
        </Button>
      </form>

      <p className="text-center text-sm text-muted">
        {copy.switchPrompt}{" "}
        <Link
          href={switchHref}
          className="inline-flex min-h-11 items-center font-bold text-blue-ink underline underline-offset-4"
        >
          {copy.switchLabel}
        </Link>
      </p>
    </div>
  );
}

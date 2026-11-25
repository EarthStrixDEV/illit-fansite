import type { ReactNode } from "react";

/** Centered sticker card shared by the sign-in and sign-up pages. */
export function AuthCard({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col px-4 py-12 sm:py-20">
      <section className="sticker-card p-6 sm:p-8" aria-labelledby="auth-title">
        <h1
          id="auth-title"
          className="font-display text-3xl font-extrabold text-ink"
        >
          {title}
        </h1>
        <p className="mt-2 mb-6 text-muted">{intro}</p>
        {children}
      </section>
    </div>
  );
}

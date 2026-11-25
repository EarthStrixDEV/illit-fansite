import Link from "next/link";
import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";

type Variant = "primary" | "secondary";

type ButtonProps = ComponentProps<"button"> & {
  variant?: Variant;
  loading?: boolean;
};

/** Ink pill with a pop offset shadow (primary) or an outlined pill (secondary). */
export function Button({
  variant = "primary",
  loading = false,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx("btn", `btn-${variant}`, className)}
      aria-busy={loading || undefined}
      // Disabled while loading, so it cannot fire (or submit) twice. CSS keeps it full-strength.
      disabled={disabled || loading}
      {...rest}
    >
      {loading && <span className="btn-spinner" aria-hidden="true" />}
      {children}
    </button>
  );
}

type LinkButtonProps = Omit<ComponentProps<"a">, "href"> & {
  href: string;
  variant?: Variant;
};

/** Same look as Button, for navigation. Internal paths use next/link. */
export function LinkButton({
  variant = "primary",
  className,
  href,
  children,
  ...rest
}: LinkButtonProps) {
  const classes = cx("btn", `btn-${variant}`, className);
  if (href.startsWith("/") || href.startsWith("#")) {
    return (
      <Link href={href} className={classes} {...rest}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} className={classes} rel="noopener noreferrer" {...rest}>
      {children}
    </a>
  );
}

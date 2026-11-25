import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";

type Props = Omit<ComponentProps<"button">, "aria-label"> & { label: string };

/** 44px round button. `label` is required because there is no visible text. */
export function IconButton({
  label,
  className,
  type = "button",
  children,
  ...rest
}: Props) {
  return (
    <button
      type={type}
      aria-label={label}
      className={cx("ibtn", className)}
      {...rest}
    >
      {children}
    </button>
  );
}

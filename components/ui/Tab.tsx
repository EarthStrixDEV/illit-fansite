import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";

/** A row of filter or view buttons. Each Tab is a toggle button, so it uses aria-pressed. */
export function TabGroup({
  label,
  className,
  ...rest
}: ComponentProps<"div"> & { label: string }) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cx("flex flex-wrap gap-2", className)}
      {...rest}
    />
  );
}

export function Tab({
  selected,
  className,
  type = "button",
  ...rest
}: ComponentProps<"button"> & { selected: boolean }) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cx("tab", className)}
      {...rest}
    />
  );
}

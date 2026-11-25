import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";

/** Shimmer placeholder. Size it with className; mark the loading region aria-busy in the parent. */
export function Skeleton({ className, ...rest }: ComponentProps<"div">) {
  return (
    <div aria-hidden="true" className={cx("skeleton", className)} {...rest} />
  );
}

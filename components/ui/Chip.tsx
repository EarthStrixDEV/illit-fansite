import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";

export type ChipTone =
  | "blush"
  | "sky"
  | "pop"
  | "butter"
  | "mint"
  | "white"
  | "soldout"
  | "past"
  | "ink";

export function Chip({
  tone,
  className,
  ...rest
}: ComponentProps<"span"> & { tone: ChipTone }) {
  return <span className={cx("chip", `chip-${tone}`, className)} {...rest} />;
}

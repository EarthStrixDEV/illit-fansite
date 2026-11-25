import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";

export type AnswerState = "idle" | "correct" | "wrong";

/** Quiz answer pill. Wrong answers shake (unless reduced motion). */
export function AnswerButton({
  state = "idle",
  className,
  children,
  type = "button",
  ...rest
}: ComponentProps<"button"> & { state?: AnswerState }) {
  return (
    <button
      type={type}
      data-state={state}
      className={cx("answer", className)}
      {...rest}
    >
      {children}
      {state !== "idle" && (
        <span className="sr-only">
          {state === "correct" ? " (correct)" : " (wrong)"}
        </span>
      )}
    </button>
  );
}

import { cx } from "@/lib/cx";

/** The "AI" chip. Only posts with `source = 'ai'` get one. */
export function AiBadge({ className }: { className?: string }) {
  return (
    <span className={cx("chip chip-ink", className)}>
      <span aria-hidden="true">AI</span>
      <span className="sr-only">Written by AI</span>
    </span>
  );
}

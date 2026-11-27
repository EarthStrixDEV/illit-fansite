import { tagColor } from "@/lib/blog/types";
import { cx } from "@/lib/cx";

/** A tag as a small pastel chip. Plain text: wrap it in a link or use `TagButton` to make it do something. */
export function TagChip({
  slug,
  name,
  className,
}: {
  slug: string;
  name: string;
  className?: string;
}) {
  return (
    <span
      className={cx("chip", className)}
      style={{ background: tagColor(slug) }}
    >
      {name}
    </span>
  );
}

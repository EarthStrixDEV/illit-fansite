import { Star } from "@/components/ui/icons";
import { AI_LABEL } from "@/lib/blog/public-view";
import { cx } from "@/lib/cx";

/** The dark strip that says a post is AI-written fan content. The list page passes its own wording as children. */
export function AiNote({
  children,
  inline = false,
}: {
  children?: React.ReactNode;
  inline?: boolean;
}) {
  return (
    <div role="note" className={cx("blog-note", inline && "blog-note-inline")}>
      <Star size={20} fill="#FFE66D" className="flex-none" />
      <span>{children ?? <strong>{AI_LABEL}</strong>}</span>
    </div>
  );
}

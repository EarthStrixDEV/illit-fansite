import { LinkButton } from "@/components/ui/Button";

/** A section's big heading with an optional "see all" link on the right. */
export function SectionHeader({
  id,
  title,
  href,
  linkLabel,
}: {
  id: string;
  title: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <h2
        id={id}
        className="m-0 font-display text-[clamp(36px,6vw,52px)] font-extrabold tracking-[-0.02em]"
      >
        {title}
      </h2>
      {href && linkLabel && (
        <LinkButton href={href} variant="secondary">
          {linkLabel}
        </LinkButton>
      )}
    </div>
  );
}

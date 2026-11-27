import { InfoIcon } from "./icons";

/** The "not affiliated" note. The text is the footer text from the site settings, which must say the site is unofficial. */
export function Disclaimer({ text }: { text: string }) {
  return (
    <section
      role="note"
      className="flex items-start gap-4 rounded-[22px] border-[3px] border-dashed border-ink bg-surface px-5 py-6 sm:px-7"
    >
      <span className="mt-0.5 flex-none text-pop-ink">
        <InfoIcon />
      </span>
      <p className="text-[15px] leading-[1.7] text-muted">
        <strong className="text-ink">Disclaimer.</strong> {text}
      </p>
    </section>
  );
}

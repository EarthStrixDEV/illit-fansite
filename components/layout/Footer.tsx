import Link from "next/link";
import { Heart } from "@/components/ui/icons";
import { DEFAULT_FOOTER_TEXT, OFFICIAL_LINKS, type NavItem } from "@/lib/site";
import { Brand } from "./Brand";

const linkClass =
  "inline-flex min-h-11 items-center text-sm text-muted hover:text-ink";
const heading =
  "mb-1.5 text-xs font-bold tracking-[0.1em] text-muted uppercase";

/** Every public page ends with this. The unofficial note is required on every page. */
export function Footer({
  items,
  text = DEFAULT_FOOTER_TEXT,
  official = OFFICIAL_LINKS,
}: {
  items: NavItem[];
  text?: string;
  official?: NavItem[];
}) {
  return (
    <footer className="border-t-2 border-line bg-surface">
      <div className="mx-auto grid max-w-[1200px] gap-8 px-6 pt-12 pb-8 [grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr))]">
        <div className="flex flex-col gap-2.5">
          <span className="flex items-center gap-2">
            <Brand large />
          </span>
          <p className="max-w-[32ch] text-sm leading-relaxed text-muted">
            An unofficial, fan-made home for ILLIT and GLLIT.
          </p>
        </div>
        <nav aria-label="Footer" className="flex flex-col">
          <span className={heading}>Quick links</span>
          <div className="grid grid-cols-2 gap-x-4">
            {items.map((item) => (
              <Link key={item.href} href={item.href} className={linkClass}>
                {item.label}
              </Link>
            ))}
          </div>
        </nav>
        <div className="flex flex-col">
          <span className={heading}>Official</span>
          {official.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className={linkClass}
              rel="noopener noreferrer"
            >
              {link.label}
            </a>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 border-t-2 border-line px-6 py-[18px] text-center text-[13px] text-muted">
        <p>{text}</p>
        <p className="inline-flex items-center gap-1.5">
          Made with <Heart aria-label="love" role="img" /> by fans
        </p>
      </div>
    </footer>
  );
}

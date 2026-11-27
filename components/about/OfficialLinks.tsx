import { EmptyState } from "@/components/ui/EmptyState";
import { linkHost, socialIconKey } from "@/lib/about/public-view";
import { LinkIcon } from "./icons";

const TINTS = [
  "#FFE66D",
  "#8BE8D4",
  "#FFB3D1",
  "#B8C8FF",
  "#FFD0E3",
  "#E0C4FF",
];

/** Official links from the site settings (label and URL). They open in a new tab. */
export function OfficialLinks({
  links,
}: {
  links: { label: string; url: string }[];
}) {
  return (
    <section aria-labelledby="about-links">
      <h2
        id="about-links"
        className="mb-5 font-display text-[32px] font-extrabold sm:text-[40px]"
      >
        Official links
      </h2>
      {links.length === 0 ? (
        <EmptyState>No official links have been added yet.</EmptyState>
      ) : (
        <ul className="grid gap-[18px] [grid-template-columns:repeat(auto-fill,minmax(min(170px,100%),1fr))]">
          {links.map((link, i) => (
            <li key={`${link.url}-${i}`} className="flex min-w-0">
              <a
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="about-link"
              >
                <span
                  className="about-link-icon"
                  style={{ background: TINTS[i % TINTS.length] }}
                >
                  <LinkIcon icon={socialIconKey(link.url)} />
                </span>
                <span className="font-display text-lg leading-snug font-extrabold [overflow-wrap:anywhere]">
                  {link.label}
                </span>
                <span className="text-[13px] text-muted [overflow-wrap:anywhere]">
                  {linkHost(link.url)}
                </span>
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

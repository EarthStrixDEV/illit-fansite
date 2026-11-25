/** Defaults for chrome that the CMS can override later (site_settings: nav, footer). */
export type NavItem = { label: string; href: string };

export const DEFAULT_NAV: NavItem[] = [
  { label: "Home", href: "/" },
  { label: "Members", href: "/members" },
  { label: "Music", href: "/music" },
  { label: "Photo", href: "/photo" },
  { label: "Blog", href: "/blog" },
  { label: "Game", href: "/game" },
  { label: "Schedule", href: "/schedule" },
  { label: "Mini City", href: "/city" },
  { label: "About", href: "/about" },
  { label: "Fan", href: "/fan" },
];

export const DEFAULT_FOOTER_TEXT =
  "Unofficial fan site, not affiliated with BELIFT LAB. All images and music rights belong to their owners.";

export const OFFICIAL_LINKS: NavItem[] = [
  {
    label: "Belift Lab profile",
    href: "https://beliftlab.com/artist/profile/Illit",
  },
  { label: "Spotify", href: "https://open.spotify.com/search/ILLIT" },
];

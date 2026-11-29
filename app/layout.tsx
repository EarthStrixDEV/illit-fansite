import type { Metadata } from "next";
import { Caveat, IBM_Plex_Sans_KR, Rubik } from "next/font/google";
import { BackToTop } from "@/components/ui/BackToTop";
import { ToastProvider } from "@/components/ui/Toast";
import { siteOrigin, siteTitle } from "@/lib/seo";
import { getPublicSettings } from "@/lib/settings/public";
import "./globals.css";

const rubik = Rubik({
  subsets: ["latin"],
  weight: ["500", "700", "800", "900"],
  variable: "--font-rubik",
  display: "swap",
});
// next/font only offers the Latin cut of IBM Plex Sans KR. Hangul comes from the Google Fonts
// stylesheet below, which the browser fetches in small slices only when a page shows Korean text.
const plex = IBM_Plex_Sans_KR({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex",
  display: "swap",
});
const caveat = Caveat({
  subsets: ["latin"],
  weight: "700",
  variable: "--font-caveat",
  display: "swap",
});

const DESCRIPTION =
  "Unofficial fan site for ILLIT and GLLIT. Not affiliated with BELIFT LAB.";

// The site name comes from Settings. Pages set their own title with `pageMetadata` (lib/seo.ts), which also adds
// the canonical URL and the social cards; this is the fallback for pages that set none.
export async function generateMetadata(): Promise<Metadata> {
  const { site_name } = await getPublicSettings();
  const name = siteTitle(site_name);
  return {
    metadataBase: siteOrigin(),
    title: name,
    description: DESCRIPTION,
    applicationName: name,
    openGraph: {
      type: "website",
      title: name,
      description: DESCRIPTION,
      siteName: name,
      locale: "en_US",
    },
    twitter: { card: "summary_large_image", title: name },
  };
}

// Runs before first paint so the saved (or system) theme shows without a flash.
const THEME_SCRIPT = `try{var t=localStorage.getItem("theme");var d=t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.classList.toggle("dark",d)}catch(e){}`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${rubik.variable} ${plex.variable} ${caveat.variable}`}
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin=""
        />
        {/* The root layout wraps every page, so this loads site-wide (the rule targets pages/). */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;500;600&display=swap"
        />
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <ToastProvider>
          {children}
          <BackToTop />
        </ToastProvider>
      </body>
    </html>
  );
}

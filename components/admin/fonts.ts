import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";

// Loaded only for the admin (via AdminShell), not in the root layout. IBM Plex Sans KR for Hangul
// already comes from the root stylesheet; admin.css lists it as the fallback after Plex Sans.
const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-sans",
  display: "swap",
});
const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: "500",
  variable: "--font-plex-mono",
  display: "swap",
});

/** Class names that define --font-plex-sans and --font-plex-mono for the element they sit on. */
export const adminFontVars = `${plexSans.variable} ${plexMono.variable}`;

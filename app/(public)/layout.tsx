import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { getPublicSettings } from "@/lib/settings/public";

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Nav and footer text come from the CMS (Settings). An invalid or missing setting falls back to the defaults.
  const { nav, footer } = await getPublicSettings();
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-full focus:bg-butter focus:px-4 focus:py-2 focus:font-bold focus:text-[#1e1b3a]"
      >
        Skip to content
      </a>
      <Navbar items={nav} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <Footer items={nav} text={footer.text} />
    </div>
  );
}

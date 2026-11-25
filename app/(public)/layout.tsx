import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { DEFAULT_NAV } from "@/lib/site";

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-full focus:bg-butter focus:px-4 focus:py-2 focus:font-bold focus:text-[#1e1b3a]"
      >
        Skip to content
      </a>
      <Navbar items={DEFAULT_NAV} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <Footer items={DEFAULT_NAV} />
    </div>
  );
}

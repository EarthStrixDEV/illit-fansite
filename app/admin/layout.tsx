import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/AdminShell";
import { requireRole } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Admin · ILLIT Fan Hub",
  robots: { index: false, follow: false },
};

// Signed-in only, so never prerender it at build time.
export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Editors and admins only. A fan is sent home, a guest to sign-in.
  const user = await requireRole("editor");

  return (
    <AdminShell
      user={{
        name: user.name,
        email: user.email,
        role: user.role === "admin" ? "admin" : "editor",
      }}
    >
      {children}
    </AdminShell>
  );
}

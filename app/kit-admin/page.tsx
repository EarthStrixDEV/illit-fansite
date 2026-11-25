import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { PageHeader } from "@/components/admin/PageHeader";
import { KitAdminDemos } from "./demos";

export const metadata = {
  title: "Admin kit (dev only)",
  robots: { index: false },
};

const ROWS = [
  {
    title: "Super Real Me",
    kind: "Album",
    date: "2024-03-25",
    badge: "ok",
    status: "Published",
  },
  {
    title: "SUPER ICY",
    kind: "Single",
    date: "2024-04-01",
    badge: "warn",
    status: "Draft",
  },
  {
    title: "Magnetic",
    kind: "Single",
    date: "2024-06-24",
    badge: "bad",
    status: "Needs cover",
  },
] as const;

/** Dev-only preview of the admin shell and its primitives with a fake user. 404 in production. */
export default async function KitAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  // ?role=editor previews the editor view (no Settings link).
  const { role } = await searchParams;

  return (
    <AdminShell
      user={{
        name: "Sample Admin",
        email: "admin@example.com",
        role: role === "editor" ? "editor" : "admin",
      }}
    >
      <PageHeader
        title="Admin kit"
        description="Dev-only preview of the shell and the adm- primitives. Not shipped."
        actions={
          <>
            <button type="button" className="adm-btn">
              Discard
            </button>
            <button type="button" className="adm-btn adm-btn-primary">
              Save changes
            </button>
          </>
        }
      />

      <KitAdminDemos />

      <section className="adm-card adm-section" aria-labelledby="kit-form">
        <div className="adm-section-head">
          <h2 id="kit-form">Release details</h2>
          <p>Inputs, hints, a required field and the three button styles.</p>
        </div>
        <div className="adm-section-body">
          <div className="adm-grid-2">
            <label className="adm-field">
              <span className="adm-label">Title</span>
              <input className="adm-input" defaultValue="Super Real Me" />
            </label>
            <label className="adm-field">
              <span className="adm-label">Type</span>
              <select className="adm-input" defaultValue="Album">
                <option>Album</option>
                <option>Single</option>
                <option>EP</option>
              </select>
            </label>
          </div>
          <label className="adm-field">
            <span className="adm-label">Alt text *</span>
            <textarea
              className="adm-input"
              aria-invalid="true"
              placeholder="What’s in the image, in one sentence"
            />
            <span className="adm-hint">
              Name a member only if the source says who it is. Don’t guess.
            </span>
          </label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button type="button" className="adm-btn adm-btn-primary">
              Save
            </button>
            <button type="button" className="adm-btn">
              Cancel
            </button>
            <button type="button" className="adm-btn" disabled>
              Disabled
            </button>
            <button type="button" className="adm-btn adm-btn-danger">
              Delete
            </button>
            <button type="button" className="adm-ibtn" aria-label="Close">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <span className="adm-badge adm-badge-ok">Ready</span>
            <span className="adm-badge adm-badge-warn">Alt text missing</span>
            <span className="adm-badge adm-badge-bad">License TODO</span>
            <span className="adm-badge adm-badge-neutral">Empty slot</span>
            <span className="adm-badge adm-badge-acc">2 new</span>
            <a className="adm-chip" href="#kit-form">
              Used in: Music
            </a>
          </div>
        </div>
      </section>

      <section className="adm-card" aria-label="Releases">
        <div className="adm-table-scroll">
          <table className="adm-table">
            <thead>
              <tr>
                <th scope="col">Title</th>
                <th scope="col">Type</th>
                <th scope="col">Date</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.title}>
                  <td>{r.title}</td>
                  <td>{r.kind}</td>
                  <td className="adm-mono">{r.date}</td>
                  <td>
                    <span className={`adm-badge adm-badge-${r.badge}`}>
                      {r.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </AdminShell>
  );
}

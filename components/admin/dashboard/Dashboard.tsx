import Link from "next/link";
import { PageHeader } from "@/components/admin/PageHeader";
import type { Dashboard as DashboardData } from "@/lib/dashboard/types";
import { EVENT_WINDOW_DAYS } from "@/lib/dashboard/types";
import {
  activityHref,
  activitySentence,
  draftRows,
  eventWhen,
  quickLinksFor,
  timeAgo,
  totalDrafts,
} from "@/lib/dashboard/view";

type Props = { data: DashboardData; role: "editor" | "admin"; now: Date };

function Stat({
  label,
  value,
  href,
  hint,
}: {
  label: string;
  value: number;
  href: string;
  hint: string;
}) {
  return (
    <Link href={href} className="adm-card adm-dash-stat">
      <span className="adm-dash-stat-label">{label}</span>
      <span className="adm-dash-stat-value">{value}</span>
      <span className="adm-dash-stat-hint">{hint}</span>
    </Link>
  );
}

function Card({
  title,
  action,
  children,
}: {
  title: string;
  action?: { href: string; label: string };
  children: React.ReactNode;
}) {
  return (
    <section className="adm-card adm-dash-card">
      <header className="adm-dash-card-head">
        <h2>{title}</h2>
        {action ? <Link href={action.href}>{action.label}</Link> : null}
      </header>
      {children}
    </section>
  );
}

const stateBadge: Record<string, string> = {
  drafted: "adm-badge-acc",
  approved: "adm-badge-ok",
  rejected: "adm-badge-neutral",
  failed: "adm-badge-bad",
  pending: "adm-badge-warn",
};

/** The admin home: what needs a decision, what is coming up, what just changed. */
export function Dashboard({ data, role, now }: Props) {
  const drafts = draftRows(data.drafts);
  const draftTotal = totalDrafts(data.drafts);
  const { ai } = data;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="What needs a decision, what is coming up, and what changed lately."
      />

      <div className="adm-dash-stats">
        <Stat
          label="Drafts waiting to publish"
          value={draftTotal}
          href="#drafts"
          hint={draftTotal ? "Across the sections below" : "Nothing waiting"}
        />
        <Stat
          label="AI drafts to review"
          value={ai.waiting}
          href="/admin/blog"
          hint={ai.waiting ? "Open the AI Queue" : "Queue is clear"}
        />
        <Stat
          label={`Events in ${EVENT_WINDOW_DAYS} days`}
          value={data.events.length}
          href="/admin/schedule"
          hint={data.events.length ? "See the schedule" : "No events soon"}
        />
      </div>

      <div className="adm-dash-grid">
        <div id="drafts" className="adm-dash-col">
          <Card title="Drafts waiting to publish">
            {drafts.length === 0 ? (
              <p className="adm-dash-empty">
                Every section is published. Nothing is waiting.
              </p>
            ) : (
              <ul className="adm-dash-list">
                {drafts.map((d) => (
                  <li key={d.key}>
                    <Link href={d.href} className="adm-dash-row">
                      <span>{d.label}</span>
                      <span className="adm-badge adm-badge-warn">
                        {d.count} draft{d.count === 1 ? "" : "s"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card
            title="AI daily draft"
            action={{ href: "/admin/blog", label: "Open AI Queue" }}
          >
            <div className="adm-dash-row adm-dash-static">
              <span>Waiting for review</span>
              <span
                className={`adm-badge ${ai.waiting ? "adm-badge-acc" : "adm-badge-neutral"}`}
              >
                {ai.waiting}
              </span>
            </div>
            {ai.last ? (
              <div className="adm-dash-row adm-dash-static">
                <span>Last run · {ai.last.runDate}</span>
                <span
                  className={`adm-badge ${stateBadge[ai.last.state] ?? "adm-badge-neutral"}`}
                >
                  {ai.last.state}
                </span>
              </div>
            ) : (
              <p className="adm-dash-empty">
                No run yet. The first one is at 09:00 Bangkok time.
              </p>
            )}
            {ai.last?.state === "failed" && ai.last.error ? (
              <p className="adm-dash-error">{ai.last.error}</p>
            ) : null}
          </Card>
        </div>

        <div className="adm-dash-col">
          <Card
            title={`Events in the next ${EVENT_WINDOW_DAYS} days`}
            action={{ href: "/admin/schedule", label: "Schedule" }}
          >
            {data.events.length === 0 ? (
              <p className="adm-dash-empty">No events in this window.</p>
            ) : (
              <ul className="adm-dash-list">
                {data.events.map((e) => (
                  <li key={e.id} className="adm-dash-event">
                    <div>
                      <strong>{e.title}</strong>
                      <span className="adm-dash-sub">
                        {eventWhen(e)}
                        {e.city ? ` · ${e.city}` : ""}
                      </span>
                    </div>
                    <div className="adm-dash-tags">
                      {e.isCancelled ? (
                        <span className="adm-badge adm-badge-bad">
                          Cancelled
                        </span>
                      ) : null}
                      {e.status !== "published" ? (
                        <span className="adm-badge adm-badge-warn">
                          {e.status}
                        </span>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Quick links">
            <div className="adm-dash-links">
              {quickLinksFor(role).map((l) => (
                <Link key={l.href + l.label} href={l.href} className="adm-btn">
                  {l.label}
                </Link>
              ))}
            </div>
          </Card>
        </div>

        <Card title="Recent activity">
          {data.activity.length === 0 ? (
            <p className="adm-dash-empty">No changes recorded yet.</p>
          ) : (
            <ul className="adm-dash-list">
              {data.activity.map((a) => {
                const href = activityHref(a.entity);
                const sentence = activitySentence(a);
                return (
                  <li key={a.id} className="adm-dash-activity">
                    {href ? <Link href={href}>{sentence}</Link> : sentence}
                    <time dateTime={a.at} className="adm-dash-sub">
                      {timeAgo(a.at, now)}
                    </time>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

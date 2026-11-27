import type { ReactNode } from "react";

/** One block of the Settings screen: a heading and short description on the left, the controls on the right. */
export function SectionFrame({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  const headingId = `settings-${id}`;
  return (
    <section className="adm-card adm-section" aria-labelledby={headingId}>
      <div className="adm-section-head">
        <h2 id={headingId}>{title}</h2>
        {description ? <p>{description}</p> : null}
      </div>
      <div className="adm-section-body">{children}</div>
    </section>
  );
}

import type { ReactNode } from "react";

export function EmptyState({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-[18px] border-2 border-dashed border-line bg-surface px-5 py-4 text-sm text-muted">
      <p>{children}</p>
      {action}
    </div>
  );
}

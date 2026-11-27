import type { SettingIssue } from "@/lib/settings/admin-view";

/** The key an error is stored under: the issue path joined with dots (`2.href`), "" for the value itself. */
export const pathKey = (path: readonly PropertyKey[]) =>
  path.map(String).join(".");

// zod's stock size messages ("Too small: expected string to have >=1 characters"). A schema's own message wins.
const STOCK_SIZE = /^Too (small|big): /;

/** The message under a field: the schema's own text, with zod's stock size messages made plain. */
export function humanize(issue: SettingIssue): string {
  if (!STOCK_SIZE.test(issue.message)) return issue.message;
  const small = issue.code === "too_small";
  if (issue.origin === "string") {
    if (small && Number(issue.minimum) <= 1) return "Required";
    return small
      ? `Use at least ${issue.minimum} characters`
      : `Use ${issue.maximum} characters or fewer`;
  }
  if (issue.origin === "array")
    return small
      ? `Add at least ${issue.minimum}`
      : `Up to ${issue.maximum} items`;
  return issue.message;
}

/** The first message per field, so each field shows one problem at a time. */
export function issueMap(issues: readonly SettingIssue[]) {
  const out: Record<string, string> = {};
  for (const issue of issues) out[pathKey(issue.path)] ??= humanize(issue);
  return out;
}

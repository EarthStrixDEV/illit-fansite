import type { MemberProfile } from "@/lib/members/public-types";
import { formatDate } from "@/lib/members/public-view";

/** The "Profile" card. A row shows only when the database has a value for it. */
export function ProfileInfo({ member }: { member: MemberProfile }) {
  const rows: [string, string | null][] = [
    [
      "Stage name",
      member.nameNative
        ? `${member.stageName} (${member.nameNative})`
        : member.stageName,
    ],
    ["Birth name", member.realName],
    ["Birthday", formatDate(member.birthDate)],
    ["Nationality", member.nationality],
    [
      member.positions.length === 1 ? "Position" : "Positions",
      member.positions.join(", ") || null,
    ],
    ["Member color", `${member.colorHex.toUpperCase()} (fan-picked)`],
  ];
  return (
    <section aria-labelledby="profile-heading" className="sticker-card p-8">
      <h2
        id="profile-heading"
        className="mb-4 font-display text-[32px] font-extrabold"
      >
        Profile
      </h2>
      <dl className="m-0 grid gap-x-10 [grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr))]">
        {rows.map(
          ([label, value]) =>
            value && (
              <div
                key={label}
                className="flex justify-between gap-4 border-b-2 border-line py-3.5"
              >
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="m-0 text-right font-bold">{value}</dd>
              </div>
            ),
        )}
      </dl>
    </section>
  );
}

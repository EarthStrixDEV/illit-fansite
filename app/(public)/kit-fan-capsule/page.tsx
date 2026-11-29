import { notFound } from "next/navigation";
import { PreviewStudio } from "@/components/fan/capsule/PreviewStudio";

export const metadata = {
  title: "Time capsule preview",
  robots: { index: false },
};

/**
 * Dev-only preview of /fan/capsule with sample letters and a fake seal call.
 * `?empty=1` has no letters, `?opened=1` shows an opened letter, `?fail=1` makes the first seal attempt fail.
 */
export default async function KitFanCapsulePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const params = await searchParams;
  return (
    <PreviewStudio
      options={{
        empty: params.empty === "1",
        opened: params.opened === "1",
        fail: params.fail === "1",
      }}
    />
  );
}

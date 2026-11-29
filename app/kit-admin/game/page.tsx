import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { PageHeader } from "@/components/admin/PageHeader";
import { GameSection } from "@/components/admin/settings/GameSection";
import { PreviewSeason } from "./PreviewSeason";
import type { AdminQuestion } from "@/lib/game/admin-view";

export const metadata = {
  title: "Admin game preview (dev only)",
  robots: { index: false },
};

const id = (n: number) =>
  `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;

/** Neutral sample questions (colors, counting): active with a source, a draft without one, and a broken row. */
const SAMPLES: AdminQuestion[] = [
  {
    id: id(1),
    sortOrder: 0,
    isActive: true,
    broken: false,
    quiz: {
      question: "Sample: which color do you get from mixing blue and yellow?",
      choices: ["Green", "Purple", "Orange"],
      answerIndex: 0,
      explanation: "Sample explanation: blue and yellow make green.",
      sourceUrl: "https://example.com/colors",
    },
  },
  {
    id: id(2),
    sortOrder: 1,
    isActive: true,
    broken: false,
    quiz: {
      question: "Sample: how many sides does a triangle have?",
      choices: ["Two", "Three", "Four", "Five"],
      answerIndex: 1,
      sourceUrl: "https://example.com/shapes",
    },
  },
  {
    id: id(3),
    sortOrder: 2,
    isActive: false,
    broken: false,
    quiz: {
      question: "Sample: what is 2 + 2?",
      choices: ["3", "4"],
      answerIndex: 1,
    },
  },
  {
    id: id(4),
    sortOrder: 3,
    isActive: true,
    broken: true,
    raw: {
      question: "Sample: a question whose stored answer index is out of range",
      choices: ["One", "Two"],
      answerIndex: 7,
    },
  },
];

/**
 * Dev-only preview of the Game section with a fake admin and four sample questions (two active,
 * one inactive without a source, one broken). Saving and reordering call /api/admin/game/items and fail here
 * without a session. 404 in production.
 */
export default function KitAdminGamePage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <AdminShell
      user={{ name: "Sample Admin", email: "admin@example.com", role: "admin" }}
    >
      <PageHeader title="Settings" description="Preview of the Game section." />
      <GameSection initial={SAMPLES} seasonSlot={<PreviewSeason />} />
    </AdminShell>
  );
}

import { Star } from "@/components/ui/icons";

export function Brand({ large = false }: { large?: boolean }) {
  return (
    <>
      <Star size={26} />
      <span
        className={`font-display font-black ${large ? "text-xl" : "text-lg tracking-[-0.02em]"}`}
      >
        ILLIT<span className="text-pop">·</span>GLLIT
      </span>
    </>
  );
}

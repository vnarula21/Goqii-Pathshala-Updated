import { cn } from "@/lib/utils";

const PALETTE = [
  ["#0056d2", "#4f8cff"],
  ["#047857", "#34d399"],
  ["#6d28d9", "#a78bfa"],
  ["#be123c", "#fb7185"],
  ["#c2410c", "#fb923c"],
  ["#0f766e", "#2dd4bf"],
];

function pick(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/** Course or module cover: the picture if there is one, otherwise a coloured card with the title. */
export function CourseCover({ title, src, className }: { title: string; src?: string | null; className?: string }) {
  if (src)
    // Older pictures may not be 16:9: show them whole over a blurred copy instead of zooming in.
    return (
      <div className={cn("relative w-full h-full overflow-hidden bg-muted", className)}>
        <img src={src} alt="" aria-hidden className="absolute inset-0 w-full h-full object-cover blur-xl scale-110 opacity-60" loading="lazy" />
        <img src={src} alt={title} className="relative w-full h-full object-contain" loading="lazy" />
      </div>
    );
  const [a, b] = pick(title || "course");
  return (
    <div className={cn("w-full h-full flex items-end p-3", className)} style={{ background: `linear-gradient(135deg, ${a}, ${b})` }}>
      <span className="text-white/95 font-semibold text-sm leading-tight line-clamp-3 drop-shadow">{title}</span>
    </div>
  );
}

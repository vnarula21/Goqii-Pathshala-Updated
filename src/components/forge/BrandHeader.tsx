import { DeckTheme, THEME_PRESETS, resolveTheme } from "@/lib/slideSpec";

/** Coloured title band with the company logo, shared by the Article and Document views. */
export function BrandHeader({ title, kind, logoUrl, theme }: { title: string; kind: string; logoUrl?: string; theme?: Partial<DeckTheme> | null }) {
  const t = resolveTheme(theme);
  return (
    <div
      className="rounded-lg px-5 py-4 mb-4 flex items-center justify-between gap-4 not-prose"
      style={{ background: `linear-gradient(135deg, ${t.accentDark}, ${t.accent})`, color: "#fff" }}
    >
      <div className="min-w-0">
        <p className="text-xs uppercase tracking-wide opacity-80">{kind}</p>
        <h1 className="text-xl font-bold leading-tight break-words">{title}</h1>
      </div>
      {logoUrl && (
        <div className="shrink-0 bg-white rounded-md p-1.5">
          <img src={logoUrl} alt="Company logo" className="h-10 max-w-[120px] object-contain" />
        </div>
      )}
    </div>
  );
}

export function ThemeSwatches({ theme, onChange }: { theme?: Partial<DeckTheme> | null; onChange: (t: DeckTheme) => void }) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-xs text-muted-foreground shrink-0">Colour theme</span>
      {THEME_PRESETS.map((p) => (
        <button
          key={p.id}
          type="button"
          title={p.label}
          onClick={() => onChange(p.theme)}
          className={`h-6 w-6 rounded-full border-2 ${theme?.accent === p.theme.accent ? "border-foreground" : "border-transparent"}`}
          style={{ background: p.theme.accent }}
        />
      ))}
    </div>
  );
}

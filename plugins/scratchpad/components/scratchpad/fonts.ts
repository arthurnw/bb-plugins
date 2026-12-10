export type HeadingFontId =
  | "match"
  | "geist"
  | "inter"
  | "cal-sans"
  | "hedvig-serif"
  | "instrument-serif"
  | "sentient"
  | "halant";

export type BodyFontId =
  | "system"
  | "geist"
  | "inter"
  | "general-sans"
  | "satoshi";

export type MonoFontId =
  | "system-mono"
  | "geist-mono"
  | "jetbrains-mono"
  | "ibm-plex-mono";

export interface FontOption<T extends string = string> {
  id: T;
  label: string;
  family: string;
  stylesheetUrl?: string;
  /** Optional subtle weight/tracking override for display headings */
  headingWeight?: string;
}

export interface ScratchpadFontPrefs {
  heading: HeadingFontId;
  body: BodyFontId;
  mono: MonoFontId;
}

export const HEADING_FONTS: FontOption<HeadingFontId>[] = [
  { id: "match", label: "Match body", family: "var(--sp-font-body)" },
  {
    id: "geist",
    label: "Geist",
    family: '"Geist", -apple-system, BlinkMacSystemFont, sans-serif',
    stylesheetUrl:
      "https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&display=swap",
  },
  {
    id: "inter",
    label: "Inter",
    family: '"Inter", -apple-system, BlinkMacSystemFont, sans-serif',
    stylesheetUrl:
      "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap",
  },
  {
    id: "cal-sans",
    label: "Cal Sans",
    family: '"Cal Sans", "Inter", -apple-system, sans-serif',
    stylesheetUrl:
      "https://fonts.googleapis.com/css2?family=Cal+Sans&display=swap",
  },
  {
    id: "hedvig-serif",
    label: "Hedvig Letters Serif",
    family: '"Hedvig Letters Serif", Georgia, serif',
    stylesheetUrl:
      "https://fonts.googleapis.com/css2?family=Hedvig+Letters+Serif:opsz@12..24&display=swap",
    headingWeight: "400",
  },
  {
    id: "instrument-serif",
    label: "Instrument Serif",
    family: '"Instrument Serif", Georgia, serif',
    stylesheetUrl:
      "https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&display=swap",
    headingWeight: "400",
  },
  {
    id: "sentient",
    label: "Sentient",
    family: '"Sentient", Georgia, serif',
    stylesheetUrl:
      "https://api.fontshare.com/v2/css?f[]=sentient@400,500,600,700&display=swap",
  },
  {
    id: "halant",
    label: "Halant",
    family: '"Halant", Georgia, serif',
    stylesheetUrl:
      "https://fonts.googleapis.com/css2?family=Halant:wght@500;600;700&display=swap",
  },
];

export const BODY_FONTS: FontOption<BodyFontId>[] = [
  {
    id: "system",
    label: "System",
    family:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  },
  {
    id: "geist",
    label: "Geist",
    family: '"Geist", -apple-system, BlinkMacSystemFont, sans-serif',
    stylesheetUrl:
      "https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&display=swap",
  },
  {
    id: "inter",
    label: "Inter",
    family: '"Inter", -apple-system, BlinkMacSystemFont, sans-serif',
    stylesheetUrl:
      "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap",
  },
  {
    id: "general-sans",
    label: "General Sans",
    family: '"General Sans", -apple-system, BlinkMacSystemFont, sans-serif',
    stylesheetUrl:
      "https://api.fontshare.com/v2/css?f[]=general-sans@400,500,600,700&display=swap",
  },
  {
    id: "satoshi",
    label: "Satoshi",
    family: '"Satoshi", -apple-system, BlinkMacSystemFont, sans-serif',
    stylesheetUrl:
      "https://api.fontshare.com/v2/css?f[]=satoshi@400,500,700&display=swap",
  },
];

export const MONO_FONTS: FontOption<MonoFontId>[] = [
  {
    id: "system-mono",
    label: "System Mono",
    family:
      'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  },
  {
    id: "geist-mono",
    label: "Geist Mono",
    family: '"Geist Mono", ui-monospace, SFMono-Regular, monospace',
    stylesheetUrl:
      "https://fonts.googleapis.com/css2?family=Geist+Mono:wght@400;500;600&display=swap",
  },
  {
    id: "jetbrains-mono",
    label: "JetBrains Mono",
    family: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
    stylesheetUrl:
      "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&display=swap",
  },
  {
    id: "ibm-plex-mono",
    label: "IBM Plex Mono",
    family: '"IBM Plex Mono", ui-monospace, SFMono-Regular, monospace',
    stylesheetUrl:
      "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&display=swap",
  },
];

export interface FontPairing {
  id: string;
  label: string;
  subtitle: string;
  prefs: ScratchpadFontPrefs;
}

export const FONT_PAIRINGS: FontPairing[] = [
  {
    id: "clean-product",
    label: "Clean Product",
    subtitle: "Geist · Geist Mono",
    prefs: { heading: "geist", body: "geist", mono: "geist-mono" },
  },
  {
    id: "modern-editorial",
    label: "Modern Editorial",
    subtitle: "Hedvig Serif · Inter",
    prefs: {
      heading: "hedvig-serif",
      body: "inter",
      mono: "jetbrains-mono",
    },
  },
  {
    id: "warm-minimal",
    label: "Warm Minimal",
    subtitle: "Sentient · General Sans",
    prefs: {
      heading: "sentient",
      body: "general-sans",
      mono: "ibm-plex-mono",
    },
  },
  {
    id: "bold-display",
    label: "Bold Display",
    subtitle: "Cal Sans · Satoshi",
    prefs: { heading: "cal-sans", body: "satoshi", mono: "geist-mono" },
  },
  {
    id: "system",
    label: "System",
    subtitle: "OS default",
    prefs: { heading: "match", body: "system", mono: "system-mono" },
  },
];

export const DEFAULT_FONT_PREFS: ScratchpadFontPrefs = {
  heading: "geist",
  body: "geist",
  mono: "geist-mono",
};

const loadedUrls = new Set<string>();

export function ensureFontStylesheet(url?: string) {
  if (!url || typeof document === "undefined" || loadedUrls.has(url)) return;
  loadedUrls.add(url);
  const existing = document.querySelector(`link[href="${CSS.escape(url)}"]`);
  if (existing) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = url;
  link.dataset.scratchpadFont = "true";
  document.head.appendChild(link);
}

export function ensurePrefsFontsLoaded(prefs: ScratchpadFontPrefs) {
  const h = HEADING_FONTS.find((f) => f.id === prefs.heading);
  const b = BODY_FONTS.find((f) => f.id === prefs.body);
  const m = MONO_FONTS.find((f) => f.id === prefs.mono);
  ensureFontStylesheet(h?.stylesheetUrl);
  ensureFontStylesheet(b?.stylesheetUrl);
  ensureFontStylesheet(m?.stylesheetUrl);
}

export function ensureAllFontsLoaded() {
  for (const f of [...HEADING_FONTS, ...BODY_FONTS, ...MONO_FONTS]) {
    ensureFontStylesheet(f.stylesheetUrl);
  }
}

export function fontStyleVars(
  prefs: ScratchpadFontPrefs,
): Record<string, string> {
  const h =
    HEADING_FONTS.find((f) => f.id === prefs.heading) ?? HEADING_FONTS[0];
  const b = BODY_FONTS.find((f) => f.id === prefs.body) ?? BODY_FONTS[0];
  const m = MONO_FONTS.find((f) => f.id === prefs.mono) ?? MONO_FONTS[0];
  return {
    "--sp-font-body": b.family,
    "--sp-font-heading": h.id === "match" ? b.family : h.family,
    "--sp-font-mono": m.family,
    ...(h.headingWeight ? { "--sp-heading-weight": h.headingWeight } : {}),
  };
}

export function fontPrefsSummary(prefs: ScratchpadFontPrefs): string {
  const h = HEADING_FONTS.find((f) => f.id === prefs.heading);
  const b = BODY_FONTS.find((f) => f.id === prefs.body);
  if (!b) return "System";
  if (!h || h.id === "match" || h.label === b.label) return b.label;
  return `${h.label.split(" ")[0]} / ${b.label.split(" ")[0]}`;
}

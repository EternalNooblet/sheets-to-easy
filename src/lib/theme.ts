export type ThemeChoice = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

export interface CustomPalette {
  colors: string[];
  /** Pre-built CSS for `[data-palette='custom']`, stored so first paint needs no maths. */
  css: string;
  themeColor: Record<ResolvedTheme, string>;
}

export interface Appearance {
  mode: ThemeChoice;
  custom: CustomPalette | null;
}

export const APPEARANCE_STORAGE_KEY = "sheets-to-easy-appearance";
const LEGACY_THEME_STORAGE_KEY = "sheets-to-easy-theme";

const MODES: ThemeChoice[] = ["system", "light", "dark"];

function isThemeChoice(value: unknown): value is ThemeChoice {
  return typeof value === "string" && (MODES as string[]).includes(value);
}

function isCustomPalette(value: unknown): value is CustomPalette {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<CustomPalette>;
  return (
    Array.isArray(candidate.colors) &&
    candidate.colors.length === 4 &&
    candidate.colors.every((color) => typeof color === "string") &&
    typeof candidate.css === "string" &&
    !!candidate.themeColor &&
    typeof candidate.themeColor.light === "string" &&
    typeof candidate.themeColor.dark === "string"
  );
}

export function readAppearance(): Appearance {
  try {
    const raw = window.localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Appearance>;
      return {
        mode: isThemeChoice(parsed.mode) ? parsed.mode : "system",
        custom: isCustomPalette(parsed.custom) ? parsed.custom : null,
      };
    }
    const legacy = window.localStorage.getItem(LEGACY_THEME_STORAGE_KEY);
    if (isThemeChoice(legacy)) return { mode: legacy, custom: null };
  } catch {
    /* storage can be unavailable in private modes */
  }
  return { mode: "system", custom: null };
}

export function writeAppearance(appearance: Appearance): void {
  try {
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(appearance));
  } catch {
    /* choosing a theme should still work for this page */
  }
}

export function systemPrefersDark(): boolean {
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
}

export function applyAppearance(appearance: Appearance, resolved: ResolvedTheme): void {
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.dataset.theme = resolved;
  root.dataset.palette = appearance.custom ? "custom" : "default";
  root.style.colorScheme = resolved;

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) {
    meta.content = appearance.custom
      ? appearance.custom.themeColor[resolved]
      : resolved === "dark"
        ? "#12100d"
        : "#fbf8f1";
  }

  let style = document.getElementById("custom-palette-vars") as HTMLStyleElement | null;
  if (appearance.custom) {
    if (!style) {
      style = document.createElement("style");
      style.id = "custom-palette-vars";
      document.head.appendChild(style);
    }
    style.textContent = appearance.custom.css;
  } else {
    style?.remove();
  }
}

/* ------------------------------------------------------------------ palette */

type Rgb = [number, number, number];

const clamp = (value: number) => Math.max(0, Math.min(255, value));

function hexToRgb(hex: string): Rgb {
  let value = hex.replace("#", "");
  if (value.length === 3) {
    value = value
      .split("")
      .map((character) => character + character)
      .join("");
  }
  return [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16)) as Rgb;
}

function rgbToHex(rgb: Rgb): string {
  return `#${rgb
    .map((value) => Math.round(clamp(value)).toString(16).padStart(2, "0"))
    .join("")}`;
}

function mix(from: Rgb, to: Rgb, amount: number): Rgb {
  return from.map((value, index) => value + (to[index] - value) * amount) as Rgb;
}

function linear(value: number): number {
  const channel = value / 255;
  return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function luminance(rgb: Rgb): number {
  return 0.2126 * linear(rgb[0]) + 0.7152 * linear(rgb[1]) + 0.0722 * linear(rgb[2]);
}

function contrast(a: Rgb, b: Rgb): number {
  const first = luminance(a);
  const second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

const BLACK: Rgb = [0, 0, 0];
const WHITE: Rgb = [255, 255, 255];

function ensureContrast(foreground: Rgb, background: Rgb, target: number): Rgb {
  let color = foreground.slice() as Rgb;
  const toward = luminance(background) > 0.45 ? BLACK : WHITE;
  for (let attempt = 0; attempt < 24 && contrast(color, background) < target; attempt += 1) {
    color = mix(color, toward, 0.12);
  }
  return color;
}

function ensurePair(background: Rgb, foreground: Rgb, target = 7): { background: Rgb; foreground: Rgb } {
  let bg = background.slice() as Rgb;
  let fg = foreground.slice() as Rgb;
  const lightBackground = luminance(bg) > 0.45;
  for (let attempt = 0; attempt < 24 && contrast(bg, fg) < target; attempt += 1) {
    bg = mix(bg, lightBackground ? WHITE : BLACK, 0.08);
    fg = mix(fg, lightBackground ? BLACK : WHITE, 0.08);
  }
  return { background: bg, foreground: fg };
}

function onColor(background: Rgb): Rgb {
  return contrast(background, WHITE) >= contrast(background, BLACK) ? WHITE : BLACK;
}

function rgba(rgb: Rgb, alpha: number): string {
  return `rgba(${rgb.map((value) => Math.round(clamp(value))).join(", ")}, ${alpha})`;
}

/** Pull the four hex colors out of anything the user pastes. */
export function parsePalette(value: string): string[] | null {
  const matches = [...value.matchAll(/#?([0-9a-f]{6}|[0-9a-f]{3})\b/gi)].map((match) => {
    const hex = match[1].toLowerCase();
    const expanded =
      hex.length === 3
        ? hex
            .split("")
            .map((character) => character + character)
            .join("")
        : hex;
    return `#${expanded}`;
  });
  return matches.length === 4 ? matches : null;
}

function buildTokens(
  paper: Rgb,
  ink: Rgb,
  accent: Rgb,
  teal: Rgb,
  dark: boolean,
  keyTint: Rgb,
  keyShade: Rgb,
): Record<string, string> {
  const surface = dark ? mix(paper, WHITE, 0.08) : mix(paper, WHITE, 0.65);
  const paper2 = mix(paper, ink, dark ? 0.1 : 0.05);
  const line = mix(paper, ink, dark ? 0.2 : 0.16);
  const accentHover = dark ? mix(accent, WHITE, 0.22) : mix(accent, ink, 0.22);
  const accentSoft = mix(paper, accent, dark ? 0.2 : 0.12);
  const tealSoft = mix(paper, teal, dark ? 0.2 : 0.12);
  const muted = mix(ink, paper, 0.42);
  // Piano keys stay ivory-and-ebony in both modes, so derive them from the
  // palette extremes rather than from the mode's paper and ink.
  const keyWhite = mix(keyTint, WHITE, 0.8);
  const keyBlack = mix(keyShade, BLACK, 0.15);
  const keyLine = mix(keyShade, keyTint, 0.2);
  const keyLabel = mix(keyShade, keyTint, 0.55);

  return {
    "--color-ink": rgbToHex(ink),
    "--color-paper": rgbToHex(paper),
    "--color-paper-2": rgbToHex(paper2),
    "--color-surface": rgbToHex(surface),
    "--color-line": rgbToHex(line),
    "--color-accent": rgbToHex(accent),
    "--color-accent-hover": rgbToHex(accentHover),
    "--color-accent-soft": rgbToHex(accentSoft),
    "--color-on-accent": rgbToHex(onColor(accent)),
    "--color-teal": rgbToHex(teal),
    "--color-teal-soft": rgbToHex(tealSoft),
    "--logo-bg": rgbToHex(ink),
    "--logo-key": rgbToHex(paper),
    "--hand-right": rgbToHex(accent),
    "--hand-right-bg": rgbToHex(accentSoft),
    "--hand-right-border": rgbToHex(mix(accentSoft, accent, 0.35)),
    "--hand-right-on": rgbToHex(onColor(accent)),
    "--hand-left": rgbToHex(teal),
    "--hand-left-bg": rgbToHex(tealSoft),
    "--hand-left-border": rgbToHex(mix(tealSoft, teal, 0.35)),
    "--hand-left-on": rgbToHex(onColor(teal)),
    "--chart-muted": rgbToHex(muted),
    "--key-white": rgbToHex(keyWhite),
    "--key-line": rgbToHex(keyLine),
    "--key-black": rgbToHex(keyBlack),
    "--key-label": rgbToHex(keyLabel),
    "--glow-right": rgba(accent, dark ? 0.1 : 0.07),
    "--glow-left": rgba(teal, dark ? 0.07 : 0.06),
    "--selection-bg": rgbToHex(accentSoft),
    "--selection-ink": rgbToHex(ensureContrast(accent, accentSoft, 4.5)),
  };
}

/**
 * Turn four colors into a full light/dark palette. The lightest color becomes
 * the paper, the darkest becomes the ink, and the two middle colors become the
 * right-hand (accent) and left-hand (teal) colors, nudged until text stays
 * readable.
 */
export function buildCustomPalette(colors: string[]): CustomPalette {
  const sorted = colors.map(hexToRgb).sort((a, b) => luminance(a) - luminance(b));
  const shade = sorted[0];
  const midDark = sorted[1];
  const midLight = sorted[2];
  const tint = sorted[3];

  const light = ensurePair(tint, shade);
  const dark = ensurePair(shade, tint);

  const lightAccent = ensureContrast(midDark, light.background, 4.5);
  const lightTeal = ensureContrast(midLight, light.background, 4.5);
  const darkAccent = ensureContrast(midDark, dark.background, 4.5);
  const darkTeal = ensureContrast(midLight, dark.background, 4.5);

  const lightTokens = buildTokens(light.background, light.foreground, lightAccent, lightTeal, false, tint, shade);
  const darkTokens = buildTokens(dark.background, dark.foreground, darkAccent, darkTeal, true, tint, shade);

  const block = (selector: string, tokens: Record<string, string>) =>
    `${selector}{${Object.entries(tokens)
      .map(([key, value]) => `${key}:${value}`)
      .join(";")}}`;

  return {
    colors,
    css: [
      block(":root[data-palette='custom']", lightTokens),
      block(":root[data-palette='custom'].dark", darkTokens),
    ].join(""),
    themeColor: {
      light: lightTokens["--color-paper"],
      dark: darkTokens["--color-paper"],
    },
  };
}

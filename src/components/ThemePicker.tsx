import { useEffect, useRef, useState } from "react";
import {
  buildCustomPalette,
  parsePalette,
  type CustomPalette,
  type ResolvedTheme,
  type ThemeChoice,
} from "../lib/theme";

const OPTIONS: Array<{ value: ThemeChoice; label: string }> = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const PREVIEW_COLORS = ["#c2410c", "#0f766e", "#f4efe3", "#171512"];

function ThemeIcon({ choice }: { choice: ThemeChoice }) {
  if (choice === "light") {
    return (
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" strokeLinecap="round" />
      </svg>
    );
  }
  if (choice === "dark") {
    return (
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M9 20h6M12 16v4" strokeLinecap="round" />
    </svg>
  );
}

export function ThemePicker({
  mode,
  resolved,
  custom,
  onModeChange,
  onCustomChange,
}: {
  mode: ThemeChoice;
  resolved: ResolvedTheme;
  custom: CustomPalette | null;
  onModeChange: (mode: ThemeChoice) => void;
  onCustomChange: (palette: CustomPalette | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(custom?.colors.join(", ") ?? "");
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!dirty) setValue(custom?.colors.join(", ") ?? "");
  }, [custom, dirty]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const apply = (event: { preventDefault: () => void }) => {
    event.preventDefault();
    const colors = parsePalette(value);
    if (!colors) {
      setError("Paste exactly four hex colors, for example #f1ddbf, #525e75, #78938a, #92ba92.");
      return;
    }
    setError(null);
    setDirty(false);
    setValue(colors.join(", "));
    onCustomChange(buildCustomPalette(colors));
    setOpen(false);
    triggerRef.current?.focus();
  };

  const reset = () => {
    setError(null);
    setDirty(false);
    setValue("");
    onCustomChange(null);
    triggerRef.current?.focus();
  };

  return (
    <div className="relative" ref={wrapRef}>
      <div
        className="inline-flex items-center gap-0.5 rounded-full border border-line bg-surface/80 p-1 shadow-sm"
        role="group"
        aria-label="Color theme"
      >
        {OPTIONS.map((option) => {
          const active = mode === option.value;
          const title =
            option.value === "system"
              ? `Follow the system theme (currently ${resolved})`
              : `Use the ${option.label.toLowerCase()} theme`;
          return (
            <button
              key={option.value}
              type="button"
              data-theme-option={option.value}
              aria-label={`Use the ${option.label.toLowerCase()} theme`}
              aria-pressed={active}
              title={title}
              onClick={() => onModeChange(option.value)}
              className={`flex h-7 w-7 items-center justify-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                active ? "bg-ink text-paper shadow-sm" : "text-ink/50 hover:bg-paper-2 hover:text-ink"
              }`}
            >
              <ThemeIcon choice={option.value} />
              <span className="sr-only">{option.label}</span>
            </button>
          );
        })}
        <span className="mx-0.5 h-5 w-px bg-line" aria-hidden="true" />
        <button
          ref={triggerRef}
          type="button"
          aria-label="Custom color palette"
          aria-expanded={open}
          aria-controls="custom-palette-panel"
          aria-pressed={custom !== null}
          title={custom ? "Edit custom palette" : "Use a custom palette"}
          onClick={() => setOpen((current) => !current)}
          className={`flex h-7 w-7 items-center justify-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
            custom ? "bg-ink text-paper shadow-sm" : "text-ink/50 hover:bg-paper-2 hover:text-ink"
          }`}
        >
          <span className="grid h-4 w-4 grid-cols-2 overflow-hidden rounded-full ring-1 ring-current/30" aria-hidden="true">
            {(custom?.colors ?? PREVIEW_COLORS).map((color, index) => (
              <span key={index} style={{ background: color }} />
            ))}
          </span>
          <span className="sr-only">Custom color palette</span>
        </button>
      </div>

      {open ? (
        <div
          id="custom-palette-panel"
          role="dialog"
          aria-label="Custom palette"
          className="absolute right-0 top-full z-50 mt-2 w-72 rounded-2xl border border-line bg-surface p-3 text-left shadow-xl shadow-ink/10"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink/50">Custom palette</p>
            <a
              href="https://colorkit.co/palettes/4-colors/"
              target="_blank"
              rel="noreferrer"
              className="text-[11px] font-medium text-accent hover:underline"
            >
              ColorKit ↗
            </a>
          </div>
          <p className="mt-1 text-[11px] leading-snug text-ink/50">
            Paste four hex colors. The lightest becomes the paper, the darkest the ink, and the middle two the
            hand colors.
          </p>
          <form className="mt-2 flex flex-col gap-2" onSubmit={apply}>
            <input
              autoFocus
              className="w-full rounded-lg border border-line bg-paper px-2 py-1.5 font-mono text-[11px] text-ink outline-none placeholder:text-ink/35 focus:border-accent focus:outline-2 focus:outline-accent/25"
              type="text"
              aria-label="Four-color palette"
              aria-invalid={error !== null}
              placeholder="#f1ddbf, #525e75, #78938a, #92ba92"
              value={value}
              onChange={(event) => {
                setDirty(true);
                setValue(event.target.value);
              }}
              autoComplete="off"
              spellCheck={false}
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 rounded-lg bg-accent px-2 py-1.5 text-[11px] font-semibold text-on-accent transition hover:bg-accent-hover"
              >
                Apply palette
              </button>
              {custom ? (
                <button
                  type="button"
                  onClick={reset}
                  className="rounded-lg border border-line px-2 py-1.5 text-[11px] font-semibold text-ink/60 transition hover:bg-paper-2 hover:text-ink"
                >
                  Reset
                </button>
              ) : null}
            </div>
          </form>
          <p aria-live="polite" className="mt-1.5 text-[11px] leading-snug text-red-600 dark:text-red-400">
            {error ?? ""}
          </p>
        </div>
      ) : null}
    </div>
  );
}

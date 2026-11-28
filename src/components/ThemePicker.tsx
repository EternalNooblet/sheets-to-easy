import type { ResolvedTheme, ThemeChoice } from "../lib/theme";

const OPTIONS: Array<{ value: ThemeChoice; label: string }> = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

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
  choice,
  resolved,
  onChange,
}: {
  choice: ThemeChoice;
  resolved: ResolvedTheme;
  onChange: (choice: ThemeChoice) => void;
}) {
  return (
    <div
      className="inline-flex items-center gap-0.5 rounded-full border border-line bg-surface/80 p-1 shadow-sm"
      role="group"
      aria-label="Color theme"
    >
      {OPTIONS.map((option) => {
        const active = choice === option.value;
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
            onClick={() => onChange(option.value)}
            className={`flex h-7 w-7 items-center justify-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
              active ? "bg-ink text-paper shadow-sm" : "text-ink/50 hover:bg-paper-2 hover:text-ink"
            }`}
          >
            <ThemeIcon choice={option.value} />
            <span className="sr-only">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

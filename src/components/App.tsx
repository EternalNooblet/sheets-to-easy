import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Score } from "../lib/score";
import { keySignatureName } from "../lib/score";
import { buildCharts, chartStats } from "../lib/fingering";
import { InputPanel } from "./InputPanel";
import { ChartsView } from "./ChartsView";
import { SheetView } from "./SheetView";
import { BothView } from "./BothView";
import { ExportDialog } from "./ExportDialog";
import { ThemePicker } from "./ThemePicker";
import {
  THEME_STORAGE_KEY,
  applyTheme,
  readThemeChoice,
  resolveTheme,
  writeThemeChoice,
  type ResolvedTheme,
  type ThemeChoice,
} from "../lib/theme";
import { assetPath } from "../lib/paths";

const STATIC_DEMO_ERROR =
  "Sheet music recognition needs the app server, so it isn't available in this static GitHub Pages demo. Run the app locally to import sheet music.";

// The Pages workflow sets this to "false" so the UI explains the limitation
// instead of sending uploads to an endpoint that only exists on the server.
const RECOGNITION_AVAILABLE = import.meta.env.PUBLIC_RECOGNITION_AVAILABLE !== "false";

const STAGES = [
  "Reading your file…",
  "Finding the staves…",
  "Reading the notes…",
  "Checking the rhythm…",
  "Drawing the finger charts…",
];

type View = "charts" | "sheet" | "both";

function IconKey() {
  return (
    <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden="true">
      <rect x="3" y="7" width="26" height="18" rx="4" fill="var(--logo-bg)" />
      <rect x="7" y="7" width="18" height="11" rx="2" fill="var(--logo-key)" />
      <path d="M10 7v7M13.5 7v7M18.5 7v7M22 7v7" stroke="var(--logo-bg)" strokeWidth="1.6" />
      <circle cx="9.5" cy="21" r="1.4" fill="var(--logo-key)" />
      <circle cx="22.5" cy="21" r="1.4" fill="var(--logo-key)" />
      <path d="M9.5 15v6M22.5 15v6" stroke="var(--logo-key)" strokeWidth="1.4" />
    </svg>
  );
}

export default function App() {
  const [score, setScore] = useState<Score | null>(null);
  const [processing, setProcessing] = useState(false);
  const [stage, setStage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>("charts");
  const [exportOpen, setExportOpen] = useState(false);
  const [themeChoice, setThemeChoice] = useState<ThemeChoice>(() => readThemeChoice());
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() => resolveTheme(readThemeChoice()));
  const resultsRef = useRef<HTMLDivElement>(null);
  const stageTimer = useRef<number | null>(null);

  const charts = useMemo(() => (score ? buildCharts(score) : []), [score]);
  const stats = useMemo(() => chartStats(charts), [charts]);

  const stopStages = useCallback(() => {
    if (stageTimer.current !== null) {
      window.clearInterval(stageTimer.current);
      stageTimer.current = null;
    }
  }, []);

  const startStages = useCallback(() => {
    stopStages();
    setStage(0);
    stageTimer.current = window.setInterval(() => {
      setStage((current) => Math.min(STAGES.length - 1, current + 1));
    }, 2800);
  }, [stopStages]);

  useEffect(() => () => stopStages(), [stopStages]);

  const showScore = useCallback((next: Score) => {
    setScore(next);
    setView("charts");
    window.setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const resolved: ResolvedTheme = themeChoice === "system" ? (media.matches ? "dark" : "light") : themeChoice;
      applyTheme(resolved);
      setResolvedTheme(resolved);
    };
    apply();
    if (themeChoice !== "system") return;
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [themeChoice]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY) return;
      if (event.newValue === "system" || event.newValue === "light" || event.newValue === "dark") {
        setThemeChoice(event.newValue);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const changeTheme = (choice: ThemeChoice) => {
    writeThemeChoice(choice);
    setThemeChoice(choice);
  };

  const processFile = useCallback(
    async (file: File) => {
      if (processing) return;
      setError(null);
      if (!RECOGNITION_AVAILABLE) {
        setError(STATIC_DEMO_ERROR);
        return;
      }
      if (file.size > 25 * 1024 * 1024) {
        setError("That file is larger than 25 MB. Try a smaller file or one page at a time.");
        return;
      }
      const name = file.name.toLowerCase();
      const type = file.type.toLowerCase();
      const looksSupported =
        type.startsWith("image/") ||
        type === "application/pdf" ||
        /\.(pdf|png|jpe?g|webp|gif|bmp|tiff?)$/.test(name);
      if (!looksSupported) {
        setError("Use an image of sheet music (JPG, PNG, WEBP) or a PDF.");
        return;
      }

      setScore(null);
      setProcessing(true);
      startStages();
      try {
        const form = new FormData();
        form.append("file", file);
        const response = await fetch(assetPath("api/recognize"), { method: "POST", body: form });
        const data = (await response.json().catch(() => null)) as
          | { ok: true; score: Score }
          | { ok: false; error?: string; detail?: string }
          | null;
        if (response.status === 404 || response.status === 405) {
          throw new Error(STATIC_DEMO_ERROR);
        }
        if (!response.ok || !data || !data.ok) {
          throw new Error((data && !data.ok && data.error) || "We could not read that sheet music.");
        }
        showScore(data.score);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "We could not read that sheet music.");
      } finally {
        stopStages();
        setProcessing(false);
      }
    },
    [processing, showScore, startStages, stopStages],
  );

  const processUrl = useCallback(
    async (url: string) => {
      if (processing) return;
      setError(null);
      if (!RECOGNITION_AVAILABLE) {
        setError(STATIC_DEMO_ERROR);
        return;
      }
      setScore(null);
      setProcessing(true);
      startStages();
      try {
        const response = await fetch(assetPath("api/recognize"), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ url }),
        });
        const data = (await response.json().catch(() => null)) as
          | { ok: true; score: Score }
          | { ok: false; error?: string; detail?: string }
          | null;
        if (response.status === 404 || response.status === 405) {
          throw new Error(STATIC_DEMO_ERROR);
        }
        if (!response.ok || !data || !data.ok) {
          throw new Error((data && !data.ok && data.error) || "We could not download that sheet music.");
        }
        showScore(data.score);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "We could not download that sheet music.");
      } finally {
        stopStages();
        setProcessing(false);
      }
    },
    [processing, showScore, startStages, stopStages],
  );

  const trySample = useCallback(async () => {
    if (processing) return;
    setError(null);

    // The static GitHub Pages build has no recognition server, so the sample
    // uses a score that was captured ahead of time. This keeps the demo
    // functional: charts, notation and exports all work in the browser.
    if (!RECOGNITION_AVAILABLE) {
      try {
        setProcessing(true);
        const response = await fetch(assetPath("samples/minuet-sample.score.json"));
        const data = (await response.json().catch(() => null)) as { ok: true; score: Score } | null;
        if (!response.ok || !data?.ok) throw new Error("The sample could not be loaded.");
        showScore(data.score);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "The sample could not be loaded.");
      } finally {
        setProcessing(false);
      }
      return;
    }

    try {
      setProcessing(true);
      startStages();
      const response = await fetch(assetPath("samples/minuet-sample.png"));
      if (!response.ok) throw new Error("The sample could not be loaded.");
      const blob = await response.blob();
      const file = new File([blob], "minuet-in-g-sample.png", { type: "image/png" });
      setProcessing(false);
      await processFile(file);
    } catch (caught) {
      stopStages();
      setProcessing(false);
      setError(caught instanceof Error ? caught.message : "The sample could not be loaded.");
    }
  }, [processing, processFile, showScore, startStages, stopStages]);

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (processing || !event.clipboardData) return;
      const items = Array.from(event.clipboardData.items);
      const fileItem = items.find((item) => item.kind === "file" && (item.type.startsWith("image/") || item.type === "application/pdf"));
      const file = fileItem?.getAsFile();
      if (file) {
        event.preventDefault();
        void processFile(file);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [processing, processFile]);

  const reset = () => {
    setScore(null);
    setError(null);
    setExportOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-5 sm:px-6">
        <button type="button" onClick={reset} className="flex items-center gap-3 text-left" aria-label="Sheets to Easy home">
          <IconKey />
          <span>
            <span className="block text-[15px] font-bold leading-tight tracking-tight">Sheets to Easy</span>
            <span className="block text-[11px] leading-tight text-ink/50">Sheet music → piano finger charts</span>
          </span>
        </button>
        <div className="flex flex-none items-center gap-2">
          <ThemePicker choice={themeChoice} resolved={resolvedTheme} onChange={changeTheme} />
          <a
            href="#how-it-works"
            className="hidden rounded-full border border-line bg-surface/70 px-4 py-2 text-xs font-semibold text-ink/70 transition hover:border-ink/25 hover:text-ink sm:inline-flex"
          >
            How it works
          </a>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6">
        <section className="mx-auto max-w-3xl pt-4 text-center sm:pt-8">
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            Read any page · Play it simply
          </span>
          <h1 className="mt-5 text-balance font-serif text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">
            Turn sheet music into easy piano finger charts.
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-pretty text-[15px] leading-relaxed text-ink/60 sm:text-base">
            Add a scan, screenshot or PDF. We read the notes and show you which key to press with which finger — then
            export the charts as a PDF or images.
          </p>
        </section>

        <div className="mx-auto mt-8 max-w-3xl sm:mt-10">
          <InputPanel
            busy={processing}
            status={STAGES[stage]}
            error={error}
            onFile={(file) => void processFile(file)}
            onUrl={(url) => void processUrl(url)}
            onDemo={() => void trySample()}
            onDismissError={() => setError(null)}
          />
        </div>

        {score ? (
          <section id="results" ref={resultsRef} className="mt-14 scroll-mt-6">
            <div className="rounded-3xl border border-line bg-surface/90 p-5 shadow-[0_30px_70px_-55px_rgba(60,45,20,0.55)] sm:p-7">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/45">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-soft px-2.5 py-1 text-teal">
                      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      Read from {score.source.name}
                    </span>
                    <span>{score.source.kind === "pdf" ? "PDF" : "Image"}</span>
                  </div>
                  <h2 className="mt-2 truncate font-serif text-3xl font-semibold tracking-tight sm:text-4xl">{score.title}</h2>
                  {score.composer ? <p className="mt-1 text-sm text-ink/55">{score.composer}</p> : null}
                  <div className="mt-4 flex flex-wrap gap-2">
                    {[
                      keySignatureName(score.keyFifths),
                      `${score.time.beats}/${score.time.beatType}`,
                      `${stats.measures} measures`,
                      `${score.noteCount} notes read`,
                      `${stats.cards} finger charts`,
                    ].map((chip) => (
                      <span key={chip} className="rounded-full border border-line bg-paper px-3 py-1 text-xs font-medium text-ink/65">
                        {chip}
                      </span>
                    ))}
                  </div>
                  {score.warnings.length ? (
                    <p className="mt-3 text-xs text-ink/50">{score.warnings.join(" ")}</p>
                  ) : null}
                </div>

                <div className="flex flex-none flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={reset}
                    className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm font-semibold text-ink/70 transition hover:border-ink/25 hover:text-ink"
                  >
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M12 5v14m0 0l-5-5m5 5l5-5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    New sheet
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportOpen(true)}
                    className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-on-accent shadow-sm transition hover:bg-accent-hover"
                  >
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M12 4v11m0 0l-4-4m4 4l4-4" strokeLinecap="round" strokeLinejoin="round" />
                      <path d="M5 19h14" strokeLinecap="round" />
                    </svg>
                    Export
                  </button>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <div className="inline-flex rounded-xl border border-line bg-paper p-1" role="tablist" aria-label="Choose a view">
                  {(
                    [
                      ["charts", "Finger charts"],
                      ["sheet", "Sheet music"],
                      ["both", "Side by side"],
                    ] as Array<[View, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      role="tab"
                      aria-selected={view === id}
                      type="button"
                      onClick={() => setView(id)}
                      className={`rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                        view === id ? "bg-ink text-paper shadow-sm" : "text-ink/55 hover:text-ink"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <p className="hidden text-xs text-ink/40 sm:block">Fingering is a suggested starting point.</p>
              </div>
            </div>

            <div className="mt-8">
              {view === "charts" ? <ChartsView charts={charts} /> : null}
              {view === "sheet" ? <SheetView score={score} /> : null}
              {view === "both" ? <BothView charts={charts} score={score} /> : null}
            </div>
          </section>
        ) : (
          <section id="how-it-works" className="mt-16 scroll-mt-8">
            <div className="mb-6 flex items-end justify-between gap-4 border-b border-line pb-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink/40">From page to piano</p>
                <h2 className="mt-1 font-serif text-2xl font-semibold">Three steps, no music theory needed</h2>
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {[
                {
                  n: "01",
                  title: "Add your sheet music",
                  body: "Upload a file, paste a screenshot or drop in a link. A phone photo works if it is straight and sharp.",
                  icon: (
                    <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15" strokeLinecap="round" strokeLinejoin="round" />
                  ),
                },
                {
                  n: "02",
                  title: "We read the notes",
                  body: "The reader finds the staves, notes, chords and timing, then assigns a comfortable finger to each key.",
                  icon: (
                    <>
                      <path d="M9 18V6l10-2v12" strokeLinecap="round" strokeLinejoin="round" />
                      <circle cx="6.5" cy="18" r="2.5" />
                      <circle cx="16.5" cy="16" r="2.5" />
                    </>
                  ),
                },
                {
                  n: "03",
                  title: "Play or export",
                  body: "Follow the keyboard cards on screen, or export a PDF — charts alone, or charts beside the sheet music.",
                  icon: (
                    <>
                      <path d="M12 4v11m0 0l-4-4m4 4l4-4" strokeLinecap="round" strokeLinejoin="round" />
                      <path d="M5 19h14" strokeLinecap="round" />
                    </>
                  ),
                },
              ].map((step) => (
                <article key={step.n} className="relative rounded-2xl border border-line bg-surface/70 p-5">
                  <div className="flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink text-paper">
                      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6">
                        {step.icon}
                      </svg>
                    </span>
                    <span className="font-serif text-2xl text-ink/15">{step.n}</span>
                  </div>
                  <h3 className="mt-4 text-base font-semibold">{step.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink/55">{step.body}</p>
                </article>
              ))}
            </div>
            <div className="mt-5 flex items-center gap-2 rounded-2xl border border-line/70 bg-paper-2/50 px-4 py-3 text-xs text-ink/50">
              <svg viewBox="0 0 24 24" className="h-4 w-4 flex-none" fill="none" stroke="currentColor" strokeWidth="1.6">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8v5m0 3h.01" strokeLinecap="round" />
              </svg>
              Best results: a flat, well-lit scan at 300 DPI, or a PDF exported from notation software. Photos of thick books and very small print are harder to read.
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-line/80 bg-paper-2/40">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-ink/40 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>Sheets to Easy · sheet music to piano finger charts</span>
          <span>Your music is read on this server and is not kept.</span>
        </div>
      </footer>

      {score && exportOpen ? (
        <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} score={score} charts={charts} />
      ) : null}
    </div>
  );
}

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
import { ChartLayoutPicker } from "./ChartLayoutPicker";
import { PlayerBar } from "./PlayerBar";
import {
  readChartLayout,
  writeChartLayout,
  type ChartLayoutId,
} from "../lib/chartLayout";
import {
  APPEARANCE_STORAGE_KEY,
  applyAppearance,
  readAppearance,
  systemPrefersDark,
  writeAppearance,
  type Appearance,
  type CustomPalette,
  type ResolvedTheme,
  type ThemeChoice,
} from "../lib/theme";
import { assetPath } from "../lib/paths";
import { APP_VERSION, RELEASES_URL, REPO_URL } from "../lib/project";
import { detectSheetKind, recognizeSheet, type SheetKind } from "../lib/omr";

const MAX_FILE_BYTES = 25 * 1024 * 1024;

const STAGES = [
  "Opening your file…",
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

function IconGitHub() {
  return (
    <svg viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.42 7.42 0 0 1 2-.27c.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}

export default function App() {
  const [score, setScore] = useState<Score | null>(null);
  const [processing, setProcessing] = useState(false);
  const [stage, setStage] = useState(0);
  const [omrStage, setOmrStage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>("charts");
  const [chartLayout, setChartLayout] = useState<ChartLayoutId>(() => readChartLayout());
  const [exportOpen, setExportOpen] = useState(false);
  const [appearance, setAppearance] = useState<Appearance>(() => readAppearance());
  const [systemDark, setSystemDark] = useState<boolean>(() => systemPrefersDark());
  const resolvedTheme: ResolvedTheme =
    appearance.mode === "system" ? (systemDark ? "dark" : "light") : appearance.mode;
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
    applyAppearance(appearance, resolvedTheme);
  }, [appearance, resolvedTheme]);

  useEffect(() => {
    writeChartLayout(chartLayout);
  }, [chartLayout]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setSystemDark(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== APPEARANCE_STORAGE_KEY) return;
      setAppearance(readAppearance());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const changeMode = (mode: ThemeChoice) => {
    const next = { ...appearance, mode };
    writeAppearance(next);
    setAppearance(next);
  };

  const changeCustom = (custom: CustomPalette | null) => {
    const next = { ...appearance, custom };
    writeAppearance(next);
    setAppearance(next);
  };

  const processSheet = useCallback(
    async (blob: Blob, name: string, kind: SheetKind) => {
      setError(null);
      setScore(null);
      setProcessing(true);
      setOmrStage("Reading your sheet music…");
      startStages();
      try {
        const parsed = await recognizeSheet(blob, name, kind, (progress) => {
          setOmrStage(progress.stage);
        });
        showScore(parsed);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "We could not read that sheet music.");
      } finally {
        stopStages();
        setOmrStage(null);
        setProcessing(false);
      }
    },
    [showScore, startStages, stopStages],
  );

  const processFile = useCallback(
    async (file: File) => {
      if (processing) return;
      setError(null);
      if (file.size > MAX_FILE_BYTES) {
        setError("That file is larger than 25 MB. Try a smaller file or one page at a time.");
        return;
      }
      const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
      const kind = detectSheetKind(head);
      if (!kind) {
        setError("Use a PDF or an image of sheet music (PNG, JPG, WEBP, GIF, BMP or TIFF).");
        return;
      }
      const name = file.name || `sheet-music.${kind === "pdf" ? "pdf" : "png"}`;
      await processSheet(file, name, kind);
    },
    [processing, processSheet],
  );

  const trySample = useCallback(async () => {
    if (processing) return;
    setError(null);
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
  }, [processing, showScore]);

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (processing || !event.clipboardData) return;
      const files = Array.from(event.clipboardData.items)
        .filter((item) => item.kind === "file")
        .map((item) => item.getAsFile())
        .filter((file): file is File => file !== null);
      const file = files.find((candidate) => candidate.type.startsWith("image/") || candidate.type === "application/pdf");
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
          <a
            href={RELEASES_URL}
            target="_blank"
            rel="noopener noreferrer"
            title={`Version ${APP_VERSION} — release notes on GitHub`}
            className="hidden items-center rounded-full border border-line bg-surface/70 px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums text-ink/60 transition hover:border-ink/25 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:inline-flex"
          >
            v{APP_VERSION}
            <span className="sr-only"> — release notes on GitHub</span>
          </a>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="View source on GitHub"
            title="View source on GitHub"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface/70 text-ink/60 transition hover:border-ink/25 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <IconGitHub />
          </a>
          <ThemePicker
            mode={appearance.mode}
            resolved={resolvedTheme}
            custom={appearance.custom}
            onModeChange={changeMode}
            onCustomChange={changeCustom}
          />
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6">
        <section className="mx-auto max-w-3xl pt-4 text-center sm:pt-8">
          <h1 className="text-balance font-serif text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">
            Turn sheet music into easy piano finger charts.
          </h1>
        </section>

        <div className="mx-auto mt-8 max-w-3xl sm:mt-10">
          <InputPanel
            busy={processing}
            status={omrStage ?? STAGES[stage]}
            error={error}
            onFile={(file) => void processFile(file)}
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

              <div className="mt-6 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                <div
                  className="inline-flex flex-wrap rounded-xl border border-line bg-paper p-1"
                  role="tablist"
                  aria-label="Choose a view"
                >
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
                {view !== "sheet" ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="pl-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
                      Chart style
                    </span>
                    <ChartLayoutPicker value={chartLayout} onChange={setChartLayout} />
                  </div>
                ) : null}
              </div>
            </div>

            <div className="sticky top-2 z-30 mt-6">
              <PlayerBar charts={charts} />
            </div>

            <div className="mt-6">
              {view === "charts" ? <ChartsView charts={charts} layout={chartLayout} /> : null}
              {view === "sheet" ? <SheetView score={score} /> : null}
              {view === "both" ? (
                <BothView charts={charts} score={score} layout={chartLayout} />
              ) : null}
            </div>
          </section>
        ) : (
          <section id="how-it-works" className="mt-16 scroll-mt-8">
            <div className="mb-6 flex items-end justify-between gap-4 border-b border-line pb-4">
              <h2 className="font-serif text-2xl font-semibold">Three steps</h2>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {[
                {
                  n: "01",
                  title: "Add your sheet music",
                  body: "Upload image or PDF files, or paste an image directly into the page.",
                  icon: (
                    <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15" strokeLinecap="round" strokeLinejoin="round" />
                  ),
                },
                {
                  n: "02",
                  title: "We read the notes",
                  body: "The app figures out piano fingering.",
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
                  body: "Finger charts show up here, or you can save them as PDF, PNG or MIDI.",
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
          </section>
        )}
      </main>

      <footer className="border-t border-line/80 bg-paper-2/40">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-ink/40 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>Sheets to Easy · convert sheet music to piano finger charts</span>
          <span className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <span>Runs entirely in your browser · nothing is uploaded.</span>
            <a
              href="https://github.com/EternalNooblet/sheets-to-easy/issues"
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-ink/20 underline-offset-2 transition-colors hover:text-ink/70 hover:decoration-ink/40"
            >
              Feedback / bugs → Issues
            </a>
          </span>
        </div>
      </footer>

      {score && exportOpen ? (
        <ExportDialog
          open={exportOpen}
          onClose={() => setExportOpen(false)}
          score={score}
          charts={charts}
          chartLayout={chartLayout}
        />
      ) : null}
    </div>
  );
}

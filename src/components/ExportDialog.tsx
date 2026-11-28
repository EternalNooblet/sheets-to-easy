import { useEffect, useMemo, useRef, useState } from "react";
import { toBlob } from "html-to-image";
import type { ChartMeasure } from "../lib/fingering";
import type { Score } from "../lib/score";
import type { ChartLayoutId } from "../lib/chartLayout";
import { CHART_LAYOUTS } from "../lib/chartLayout";
import { buildExportPages, type ExportLayout } from "../lib/exportPages";
import { buildMidiFile, MIDI_TEMPO_BPM } from "../lib/midi";
import { ExportPage } from "./ExportPage";

type Format = "pdf" | "png" | "midi";

type ExportJob = {
  format: Format;
  layout: ExportLayout;
  chartStyle: ChartLayoutId;
  pages: ReturnType<typeof buildExportPages>;
  midi: Uint8Array | null;
};

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "piano-charts"
  );
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 15_000);
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not prepare the image for the PDF."));
    reader.readAsDataURL(blob);
  });
}

export function ExportDialog({
  open,
  onClose,
  score,
  charts,
  chartLayout,
}: {
  open: boolean;
  onClose: () => void;
  score: Score;
  charts: ChartMeasure[];
  chartLayout: ChartLayoutId;
}) {
  const [format, setFormat] = useState<Format>("pdf");
  const [layout, setLayout] = useState<ExportLayout>("charts");
  const [chartStyle, setChartStyle] = useState<ChartLayoutId>(chartLayout);
  const [job, setJob] = useState<ExportJob | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const stage = useRef<HTMLDivElement>(null);

  const pages = useMemo(
    () => buildExportPages(charts, layout, chartStyle),
    [charts, layout, chartStyle],
  );
  const noteCount = useMemo(
    () =>
      charts.reduce(
        (sum, chart) => sum + chart.events.reduce((count, event) => count + event.notes.length, 0),
        0,
      ),
    [charts],
  );
  const selectedStyle = CHART_LAYOUTS.find((style) => style.id === chartStyle) ?? CHART_LAYOUTS[1];
  const exporting = job !== null;

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !exporting) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, exporting, onClose]);

  useEffect(() => {
    if (!job) return;
    let cancelled = false;
    const run = async () => {
      try {
        const slug = slugify(score.title);

        if (job.format === "midi") {
          if (!job.midi) throw new Error("The MIDI file could not be created.");
          setProgress({ done: 0, total: 1, label: "Saving your file" });
          downloadBlob(new Blob([job.midi as unknown as BlobPart], { type: "audio/midi" }), `${slug}-easy-piano.mid`);
          setFinished(true);
          setProgress({ done: 1, total: 1, label: "Downloaded" });
          window.setTimeout(() => {
            if (cancelled) return;
            setJob(null);
            setProgress(null);
            setFinished(false);
            onClose();
          }, 1400);
          return;
        }

        await document.fonts.ready;
        await new Promise((resolve) => window.setTimeout(resolve, 450));
        const nodes = Array.from(stage.current?.querySelectorAll<HTMLElement>("[data-export-page]") ?? []);
        if (!nodes.length) throw new Error("The export pages did not render.");
        const total = nodes.length;
        const blobs: Blob[] = [];
        setProgress({ done: 0, total, label: "Rendering page 1" });
        for (let index = 0; index < nodes.length; index += 1) {
          if (cancelled) return;
          setProgress({ done: index, total, label: `Rendering page ${index + 1} of ${total}` });
          const blob = await toBlob(nodes[index], {
            pixelRatio: 2,
            backgroundColor: "#fbf8f1",
            cacheBust: true,
            width: 1123,
            height: 794,
          });
          if (!blob) throw new Error("A page could not be turned into an image.");
          blobs.push(blob);
          await new Promise((resolve) => window.setTimeout(resolve, 30));
        }
        if (cancelled) return;
        setProgress({ done: total, total, label: "Saving your file" });
        const suffix =
          job.layout === "both"
            ? `${job.chartStyle}-charts-and-sheet`
            : `${job.chartStyle}-finger-charts`;

        if (job.format === "pdf") {
          const { jsPDF } = await import("jspdf");
          const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4", compress: true });
          for (let index = 0; index < blobs.length; index += 1) {
            if (index > 0) pdf.addPage("a4", "landscape");
            const dataUrl = await blobToDataUrl(blobs[index]);
            pdf.addImage(dataUrl, "PNG", 0, 0, 841.89, 595.28, undefined, "FAST");
          }
          pdf.save(`${slug}-${suffix}.pdf`);
        } else if (blobs.length === 1) {
          downloadBlob(blobs[0], `${slug}-${suffix}.png`);
        } else {
          const { zipSync } = await import("fflate");
          const entries: Record<string, Uint8Array> = {};
          for (let index = 0; index < blobs.length; index += 1) {
            entries[`${slug}-${suffix}-${String(index + 1).padStart(2, "0")}.png`] = new Uint8Array(await blobs[index].arrayBuffer());
          }
          const zipped = zipSync(entries, { level: 0 });
          downloadBlob(new Blob([zipped as unknown as BlobPart], { type: "application/zip" }), `${slug}-${suffix}.zip`);
        }

        setFinished(true);
        setProgress({ done: total, total, label: "Downloaded" });
        window.setTimeout(() => {
          if (cancelled) return;
          setJob(null);
          setProgress(null);
          setFinished(false);
          onClose();
        }, 1400);
      } catch (caught) {
        if (cancelled) return;
        setError(caught instanceof Error ? caught.message : "The export failed. Please try again.");
        setJob(null);
        setProgress(null);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [job, onClose, score.title]);

  if (!open) return null;

  function startExport() {
    if (exporting) return;
    setError(null);
    setFinished(false);
    try {
      const midi = format === "midi" ? buildMidiFile(score, charts) : null;
      setJob({ format, layout, chartStyle, pages, midi });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The MIDI file could not be created.");
    }
  }

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm dark:bg-black/70"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && !exporting) onClose();
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-title"
          className="rise flex max-h-[calc(100vh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-line bg-paper shadow-2xl"
        >
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
            <div>
              <h2 id="export-title" className="text-lg font-semibold">
                Export your finger charts
              </h2>
              <p className="mt-0.5 text-sm text-ink/55">
                {format === "midi"
                  ? `${noteCount} ${noteCount === 1 ? "note" : "notes"} · ${MIDI_TEMPO_BPM} BPM · Standard MIDI`
                  : `${pages.length} ${pages.length === 1 ? "page" : "pages"} · A4 landscape · ${selectedStyle.label}`}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={exporting}
              aria-label="Close export dialog"
              className="rounded-full p-2 text-ink/50 transition hover:bg-line/50 hover:text-ink disabled:opacity-40"
            >
              <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
              </svg>
            </button>
          </div>

          <div className="space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
            <fieldset disabled={exporting}>
              <legend className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-ink/45">File type</legend>
              <div className="grid grid-cols-2 gap-2.5">
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-3.5 transition ${
                    format === "pdf" ? "border-accent bg-accent-soft/55 ring-1 ring-accent" : "border-line bg-surface hover:border-ink/25"
                  }`}
                >
                  <input type="radio" name="format" value="pdf" checked={format === "pdf"} onChange={() => setFormat("pdf")} className="sr-only" />
                  <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-ink text-paper">
                    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.7">
                      <path d="M7 3h7l4 4v14H7z" strokeLinejoin="round" />
                      <path d="M14 3v4h4" strokeLinejoin="round" />
                      <path d="M9.5 13h5M9.5 16.5h5" strokeLinecap="round" />
                    </svg>
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">PDF</span>
                    <span className="block text-xs text-ink/55">One document</span>
                  </span>
                </label>
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-3.5 transition ${
                    format === "png" ? "border-accent bg-accent-soft/55 ring-1 ring-accent" : "border-line bg-surface hover:border-ink/25"
                  }`}
                >
                  <input type="radio" name="format" value="png" checked={format === "png"} onChange={() => setFormat("png")} className="sr-only" />
                  <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-ink text-paper">
                    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.7">
                      <rect x="3" y="4" width="18" height="16" rx="2" />
                      <circle cx="8.5" cy="9.5" r="1.6" />
                      <path d="M4 17l5-5 4 4 3-3 4 4" strokeLinejoin="round" />
                    </svg>
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">PNG</span>
                    <span className="block text-xs text-ink/55">{pages.length > 1 ? "ZIP of pages" : "One image"}</span>
                  </span>
                </label>
                <label
                  className={`col-span-2 flex cursor-pointer items-center gap-3 rounded-2xl border p-3.5 transition ${
                    format === "midi" ? "border-accent bg-accent-soft/55 ring-1 ring-accent" : "border-line bg-surface hover:border-ink/25"
                  }`}
                >
                  <input type="radio" name="format" value="midi" checked={format === "midi"} onChange={() => setFormat("midi")} className="sr-only" />
                  <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-ink text-paper">
                    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.7">
                      <path d="M9 18V6l10-2v12" strokeLinecap="round" strokeLinejoin="round" />
                      <circle cx="6.5" cy="18" r="2.5" />
                      <circle cx="16.5" cy="16" r="2.5" />
                    </svg>
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">MIDI file</span>
                    <span className="block text-xs text-ink/55">
                      The notes as a Standard MIDI file, one track per hand.
                    </span>
                  </span>
                </label>
              </div>
            </fieldset>

            {format === "midi" ? (
              <div className="rounded-2xl border border-line bg-surface p-4">
                <div className="flex gap-3">
                  <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-ink text-paper">
                    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.7">
                      <path d="M4 14V6h16v8M8 14V6M12 14V6M16 14V6" strokeLinecap="round" />
                      <path d="M8 14v4M12 14v4M16 14v4" strokeLinecap="round" />
                    </svg>
                  </span>
                  <div>
                    <p className="text-sm font-semibold">Ready for any music app</p>
                    <p className="mt-1 text-xs leading-relaxed text-ink/55">
                      {noteCount} {noteCount === 1 ? "note" : "notes"} at {MIDI_TEMPO_BPM} BPM, with the time and key
                      signature, measure markers and a piano track for each hand. Open it in MuseScore, GarageBand,
                      Logic, Ableton or any MIDI-compatible app.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <>
              <fieldset disabled={exporting}>
                <legend className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-ink/45">Chart style</legend>
                <div
                  className="inline-flex flex-wrap rounded-xl border border-line bg-paper p-1"
                  role="group"
                  aria-label="Export chart style"
                >
                  {CHART_LAYOUTS.map((style) => (
                    <button
                      key={style.id}
                      type="button"
                      aria-pressed={chartStyle === style.id}
                      title={style.description}
                      onClick={() => setChartStyle(style.id)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                        chartStyle === style.id
                          ? "bg-ink text-paper shadow-sm"
                          : "text-ink/55 hover:text-ink"
                      }`}
                    >
                      {style.label}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-ink/55">{selectedStyle.description}</p>
              </fieldset>

              <fieldset disabled={exporting}>
                <legend className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-ink/45">Pages</legend>
                <div className="space-y-2.5">
                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition ${
                      layout === "charts" ? "border-accent bg-accent-soft/55 ring-1 ring-accent" : "border-line bg-surface hover:border-ink/25"
                    }`}
                  >
                    <input type="radio" name="layout" value="charts" checked={layout === "charts"} onChange={() => setLayout("charts")} className="sr-only" />
                    <span className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full border border-ink/30">
                      {layout === "charts" ? <span className="h-2.5 w-2.5 rounded-full bg-accent" /> : null}
                    </span>
                    <span>
                      <span className="block text-sm font-semibold">Finger charts only</span>
                      <span className="block text-xs leading-relaxed text-ink/55">
                        Just the charts, in the style you picked.
                      </span>
                    </span>
                  </label>
                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition ${
                      layout === "both" ? "border-accent bg-accent-soft/55 ring-1 ring-accent" : "border-line bg-surface hover:border-ink/25"
                    }`}
                  >
                    <input type="radio" name="layout" value="both" checked={layout === "both"} onChange={() => setLayout("both")} className="sr-only" />
                    <span className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full border border-ink/30">
                      {layout === "both" ? <span className="h-2.5 w-2.5 rounded-full bg-accent" /> : null}
                    </span>
                    <span>
                      <span className="block text-sm font-semibold">Finger charts + sheet music</span>
                      <span className="block text-xs leading-relaxed text-ink/55">
                        The chart style beside the sheet music we drew from the notes we read.
                      </span>
                    </span>
                  </label>
                </div>
              </fieldset>
              </>
            )}

            {error ? (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
                {error}
              </p>
            ) : null}

            {progress ? (
              <div className="rounded-2xl border border-line bg-surface p-3.5">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="font-medium text-ink/70">{progress.label}</span>
                  <span className="text-ink/45">
                    {finished ? "Done" : `${Math.min(progress.done + 1, progress.total)} / ${progress.total}`}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line/70">
                  <div
                    className="h-full rounded-full bg-accent transition-all"
                    style={{ width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%` }}
                  />
                </div>
              </div>
            ) : null}

            <button
              type="button"
              onClick={startExport}
              disabled={exporting || (format === "midi" ? noteCount === 0 : !pages.length)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 py-3 text-sm font-semibold text-on-accent shadow-sm transition hover:bg-accent-hover disabled:opacity-60"
            >
              {exporting ? (
                <>
                  <span className="spinner h-4 w-4 rounded-full border-2 border-on-accent/30 border-t-on-accent" />
                  Exporting…
                </>
              ) : (
                <>
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M12 4v11m0 0l-4-4m4 4l4-4" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M5 19h14" strokeLinecap="round" />
                  </svg>
                  Export {format === "pdf" ? "PDF" : format === "png" ? "PNG" : "MIDI"}
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {job && job.format !== "midi" ? (
        <div
          ref={stage}
          aria-hidden="true"
          style={{
            position: "fixed",
            left: -20000,
            top: 0,
            width: 1123,
            pointerEvents: "none",
            zIndex: -1,
            background: "#fbf8f1",
          }}
        >
          {job.pages.map((page, index) => (
            <ExportPage
              key={index}
              score={score}
              page={page}
              layout={job.layout}
              chartStyle={job.chartStyle}
              index={index}
              total={job.pages.length}
            />
          ))}
        </div>
      ) : null}
    </>
  );
}

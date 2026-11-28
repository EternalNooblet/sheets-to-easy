import { useEffect, useRef, useState } from "react";

const ACCEPT = ".musicxml,.xml,.mxl,text/xml,application/xml,application/vnd.recordare.musicxml+xml,application/vnd.recordare.musicxml";

// Turn whatever is on the clipboard into a file the app can parse. Files copied
// from a file manager usually arrive as a blob with a vague type, so look at
// the bytes: ZIP means MXL, an XML prologue or score-partwise means MusicXML.
async function scoreFileFromBlob(blob: Blob): Promise<File | null> {
  if (blob.size === 0) return null;
  const head = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
  if (head[0] === 0x50 && head[1] === 0x4b) {
    return new File([blob], "pasted-score.mxl", { type: "application/zip" });
  }
  const prefix = await blob.slice(0, 512).text().catch(() => "");
  if (prefix.includes("<score-partwise") || prefix.trimStart().startsWith("<?xml")) {
    return new File([blob], "pasted-score.musicxml", { type: "application/vnd.recordare.musicxml+xml" });
  }
  return null;
}

export function InputPanel({
  busy,
  status,
  error,
  onFile,
  onDemo,
  onDismissError,
}: {
  busy: boolean;
  status: string;
  error: string | null;
  onFile: (file: File) => void;
  onDemo: () => void;
  onDismissError: () => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const [pasteHint, setPasteHint] = useState<string | null>(null);

  // The panel is tall; a message below it can sit off-screen on a laptop.
  // Bring new errors into view so a click never looks like it did nothing.
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [error]);

  function pickFile(file: File | undefined | null) {
    if (!file) return;
    onFile(file);
  }

  async function pasteFromClipboard() {
    setPasteHint(null);
    try {
      if (!navigator.clipboard?.read) throw new Error("clipboard read unavailable");
      const items = await navigator.clipboard.read();
      for (const item of items) {
        for (const type of item.types) {
          const blob = await item.getType(type);
          const file = await scoreFileFromBlob(blob);
          if (file) {
            pickFile(file);
            return;
          }
        }
      }
      setPasteHint("The clipboard does not hold a MusicXML or MXL file. Images and PDFs need OMR, which this browser-only app does not run.");
    } catch {
      setPasteHint("Your browser did not allow clipboard access. Use Choose a file, or press Ctrl / ⌘ + V.");
    }
  }

  return (
    <section
      id="add-music"
      className="rounded-3xl border border-line bg-surface/90 p-3 shadow-[0_24px_60px_-45px_rgba(60,45,20,0.55)] sm:p-4"
      onDragOver={(event) => {
        event.preventDefault();
        if (!busy) setDragging(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (busy) return;
        const file = event.dataTransfer.files?.[0];
        pickFile(file);
      }}
    >
      <div
        className={`rounded-2xl border-2 border-dashed px-5 py-8 text-center transition sm:px-8 sm:py-10 ${
          dragging ? "border-accent bg-accent-soft/60" : "border-line bg-paper-2/40"
        }`}
      >
        {busy ? (
          <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-2">
            <span className="relative flex h-14 w-14 items-center justify-center">
              <span className="absolute inset-0 rounded-full border-2 border-line" />
              <span className="spinner absolute inset-0 rounded-full border-2 border-transparent border-t-accent" />
              <svg viewBox="0 0 24 24" className="h-6 w-6 text-accent" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M9 18V6l10-2v12" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="6.5" cy="18" r="2.5" />
                <circle cx="16.5" cy="16" r="2.5" />
              </svg>
            </span>
            <div>
              <p className="font-semibold text-ink">{status}</p>
              <p className="mt-1 text-sm text-ink/55">Everything is read locally in your browser.</p>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-line/70">
              <span className="block h-full w-1/3 animate-pulse rounded-full bg-accent" />
            </div>
          </div>
        ) : (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-ink text-paper shadow-sm">
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15" strokeLinecap="round" />
              </svg>
            </div>
            <h2 className="mt-4 text-xl font-semibold sm:text-2xl">Drop your score here</h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-ink/60">
              A MusicXML file (<code className="text-[0.8em]">.musicxml</code>, <code className="text-[0.8em]">.xml</code>)
              or a compressed <code className="text-[0.8em]">.mxl</code>. Nothing leaves this page.
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-on-accent shadow-sm transition hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 5v14M5 12h14" strokeLinecap="round" />
                </svg>
                Choose a file
              </button>
              <button
                type="button"
                onClick={pasteFromClipboard}
                className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink transition hover:border-ink/25 hover:bg-paper"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <rect x="7" y="4" width="10" height="4" rx="1.5" />
                  <path d="M9 6H6.5A1.5 1.5 0 0 0 5 7.5v12A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-12A1.5 1.5 0 0 0 17.5 6H15" />
                </svg>
                Paste file
              </button>
              <button
                type="button"
                onClick={onDemo}
                className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink transition hover:border-ink/25 hover:bg-paper"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M8 5.5v13l10-6.5-10-6.5z" strokeLinejoin="round" />
                </svg>
                Try a sample
              </button>
            </div>

            <p className="mt-3 text-xs text-ink/45">
              You can also press{" "}
              <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-sans text-[11px]">Ctrl</kbd>
              {" / "}
              <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-sans text-[11px]">⌘</kbd>
              {" + "}
              <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-sans text-[11px]">V</kbd>
              {" "}to paste a copied score.
            </p>
            {pasteHint ? (
              <p className="mt-2 text-xs font-medium text-accent">{pasteHint}</p>
            ) : null}

            <p className="mt-3 text-xs text-ink/45">
              Sheet music images and PDFs need an OMR service, which this browser-only app does not use.
            </p>
          </>
        )}
      </div>

      {error ? (
        <div ref={errorRef} role="alert" className="mt-3 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
          <svg viewBox="0 0 24 24" className="mt-0.5 h-4.5 w-4.5 flex-none" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v5m0 3h.01" strokeLinecap="round" />
          </svg>
          <p className="flex-1 leading-relaxed">{error}</p>
          <button type="button" onClick={onDismissError} aria-label="Dismiss error" className="rounded p-1 text-red-700 hover:bg-red-100 dark:text-red-300 dark:hover:bg-red-900/40">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      ) : null}

      <input
        ref={fileInput}
        type="file"
        accept={ACCEPT}
        className="hidden"
        onChange={(event) => {
          pickFile(event.target.files?.[0]);
          event.currentTarget.value = "";
        }}
      />
    </section>
  );
}

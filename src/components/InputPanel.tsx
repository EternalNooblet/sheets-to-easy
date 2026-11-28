import { useEffect, useRef, useState } from "react";

const ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,.gif,.bmp,.tif,.tiff,application/pdf,image/*";

export function InputPanel({
  busy,
  status,
  error,
  onFile,
  onUrl,
  onDemo,
  onDismissError,
}: {
  busy: boolean;
  status: string;
  error: string | null;
  onFile: (file: File) => void;
  onUrl: (url: string) => void;
  onDemo: () => void;
  onDismissError: () => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const [url, setUrl] = useState("");
  const [pasteHint, setPasteHint] = useState(false);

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
    setPasteHint(false);
    try {
      if (!navigator.clipboard?.read) throw new Error("no clipboard read");
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imageType = item.types.find((type) => type.startsWith("image/"));
        if (imageType) {
          const blob = await item.getType(imageType);
          const ext = imageType.split("/")[1]?.replace("jpeg", "jpg") || "png";
          pickFile(new File([blob], `pasted-sheet.${ext}`, { type: imageType }));
          return;
        }
        if (item.types.includes("application/pdf")) {
          const blob = await item.getType("application/pdf");
          pickFile(new File([blob], "pasted-sheet.pdf", { type: "application/pdf" }));
          return;
        }
      }
      setPasteHint(true);
    } catch {
      setPasteHint(true);
    }
  }

  function submitUrl() {
    const trimmed = url.trim();
    if (!trimmed) return;
    onUrl(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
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
              <p className="mt-1 text-sm text-ink/55">This runs in your browser; a page can take a few seconds.</p>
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
            <h2 className="mt-4 text-xl font-semibold sm:text-2xl">Drop your sheet music here</h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-ink/60">
              A scan, a screenshot or a PDF. One page works best; up to 12 pages are read in order.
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
                Paste image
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
              You can also press <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-sans text-[11px]">Ctrl</kbd>
              {" / "}
              <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-sans text-[11px]">⌘</kbd> + <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-sans text-[11px]">V</kbd> anywhere on this page.
            </p>
            {pasteHint ? (
              <p className="mt-2 text-xs font-medium text-accent">
                Your browser did not allow clipboard access. Press Ctrl / ⌘ + V instead.
              </p>
            ) : null}
          </>
        )}
      </div>

      <div className="mt-3 flex flex-col gap-2 rounded-2xl border border-line/80 bg-paper-2/30 p-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-ink/45">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M10 13a5 5 0 0 0 7.1.1l2-2a5 5 0 0 0-7.1-7.1L11 5" strokeLinecap="round" />
            <path d="M14 11a5 5 0 0 0-7.1-.1l-2 2A5 5 0 0 0 12 20l1-1" strokeLinecap="round" />
          </svg>
          Use a link
        </div>
        <div className="flex flex-1 flex-col gap-2 sm:flex-row">
          <input
            type="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") submitUrl();
            }}
            disabled={busy}
            placeholder="https://example.com/sheet-music.pdf"
            aria-label="Link to a sheet music image or PDF"
            className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm outline-none transition placeholder:text-ink/30 focus:border-accent focus:ring-2 focus:ring-accent/15 disabled:opacity-60"
          />
          <button
            type="button"
            onClick={submitUrl}
            disabled={busy || !url.trim()}
            className="rounded-xl border border-ink bg-ink px-4 py-2.5 text-sm font-semibold text-paper transition hover:bg-ink/85 disabled:border-line disabled:bg-line/60 disabled:text-ink/40"
          >
            Read link
          </button>
        </div>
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

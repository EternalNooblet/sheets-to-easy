# Sheets to Easy

Turn a page of sheet music into easy-to-read piano finger charts.

Add sheet music as an image, a PDF, a pasted screenshot or a link. The app reads the notes with [Audiveris](https://github.com/Audiveris/audiveris), works out a beginner-friendly fingering, and shows a keyboard card for every note and chord: which key to press, with which hand and which finger. The same page can be exported as a PDF or as PNG images, either as charts alone or as charts beside freshly drawn sheet music.

## What it does

- **One input flow for every source.** Upload a file, drop a file, paste an image from the clipboard, or paste a URL to an image/PDF. All four paths run through the same reader.
- **Piano-specific output.** Notes are split into right and left hands, chords become one card, and each key gets a finger number (1–5).
- **Light, dark or system theme.** Follow the device by default or pick light/dark; the choice is remembered. Printed exports always stay on light paper.
- **Two views plus an export view.** Finger charts, generated sheet music, or the two side by side.
- **Flexible export.** A4 landscape PDF or PNG. PNG exports of more than one page are bundled into a ZIP. The export can contain charts only, or charts with the sheet music redrawn from the notes that were actually read.

## How it works

1. The browser sends the file or URL to `POST /api/recognize`.
2. The server preprocesses images (rotate, flatten, grayscale, upscale small scans) and runs the Audiveris OMR engine in headless batch mode. PDFs are read directly, with a `pdftoppm` rasterize-and-retry fallback.
3. MusicXML from Audiveris is parsed into a compact score model (`src/server/musicxml.ts`).
4. The browser builds charts (`src/lib/fingering.ts`), draws notation with VexFlow (`src/components/SheetMusic.tsx`) and snapshots export pages with `html-to-image` (`src/components/ExportDialog.tsx`).

## Requirements

- Node.js **22.23.4 or newer**
- Linux x86_64 for the bundled OMR engine (Audiveris provides a Linux x86_64 build)
- Optional but recommended: Poppler utilities (`pdfinfo`, `pdftoppm`) for PDF page-limit checks and the PDF fallback

## Setup

```bash
npm install
npm run setup:audiveris   # downloads Audiveris 5.11.0 into vendor/audiveris
npm run dev               # http://localhost:4321
```

`npm run setup:audiveris` needs network access the first time. If Audiveris is already installed elsewhere, skip the step and point the app at it:

```bash
AUDIVERIS_BIN=/opt/audiveris/bin/Audiveris npm run dev
```

The app looks for, in order: `AUDIVERIS_BIN`, `vendor/audiveris/bin/Audiveris`, `/opt/audiveris/bin/Audiveris`, `/usr/bin/Audiveris`, `/usr/local/bin/Audiveris`.

### Production

```bash
npm run build
npm start                 # PORT and HOST are respected
```

### GitHub Pages

Pushes to `main` build and deploy the site with `.github/workflows/deploy.yml` to
`https://eternalnooblet.github.io/sheets-to-easy/`. The workflow sets `GITHUB_PAGES=true`,
which switches Astro to a static build served from the `/sheets-to-easy` subpath.

GitHub Pages only serves static files, so the Audiveris recognition endpoint
(`POST /api/recognize`) is not available there. The interface still loads and
**Try a sample** works (it uses a recognition result captured ahead of time in
`public/samples/minuet-sample.score.json`), including charts, notation and
exports. Importing your own sheet music needs the Node server (run it locally
as above). Regenerate the captured sample with `npm run sample:score`.

## Verification

```bash
npx playwright install chromium
npm run build
npm run test:e2e
```

The end-to-end script starts its own server and checks the full flow: system/light/dark theme picking, persistence, live system-theme changes, sample upload, both hands present, all three views, dark UI and light-paper print exports, PDF export with sheet music, multi-page PNG/ZIP export, clipboard paste, single-page PNG export, and a friendly error for a non-file link. Artifacts (screenshots, PDFs, PNGs) are written to `artifacts/`.

The included demo is a public-domain excerpt of Petzold's *Minuet in G* (BWV Anh. 114), typeset by Eduardo Feld and sourced from Wikimedia Commons.

## Limits

- OMR is hard. Clean scans, notation-software PDFs and flat phone photos read best; skew, tiny print and dense piano music are harder.
- Up to 25 MB and 12 PDF pages per request. Long scores are capped at 120 measures.
- Fingering is generated automatically and is a starting suggestion, not a teacher's fingering.
- The app reads the first/most complete part of a MusicXML score. Lyrics, dynamics, repeats and articulation marks are not charted.
- Files are processed in a temporary directory and deleted after each request.

## Licences

The application code is GPL-3.0 licensed (see `LICENSE`). Audiveris is a separate GPL-3.0 project; `npm run setup:audiveris` downloads its official release and does not modify it.

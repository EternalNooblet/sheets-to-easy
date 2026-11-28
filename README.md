# Sheets to Easy

Turn sheet music into easy-to-read piano finger charts — entirely in your browser.

Add a PDF page, a photo or screenshot, or paste an image. The notes are read on your device with optical music recognition (OMR), a beginner-friendly fingering is worked out, and the result is shown as finger charts: which key to press, with which hand and which finger. An instant style switch offers chord snapshots, a two-lane piano roll, a shared-axis roll, or a beat grid. The same four styles can be exported as PDF or images, with an optional side-by-side view of the sheet music **redrawn from the notes that were actually read** (the input is never copied into the export).

There is no backend: PDF rendering, OMR, chart building, notation and export all run in the browser, and GitHub Pages serves the same static build.

## Inputs

- **PDF files** (rendered with pdf.js, up to 12 pages)
- **Image files**: PNG, JPG, WEBP, GIF, BMP, TIFF
- **Pasted images** from the clipboard

## Outputs

- Finger charts with an instant style switch: chord snapshots, two-lane roll, shared-axis roll, or beat grid, with right/left hand and finger numbers throughout.
- A sheet-music view drawn by VexFlow from the recognised notes, alone or side by side with the charts.
- Export as A4 landscape PDF or PNG in any of the four chart styles; multi-page PNG exports are bundled into a ZIP.
- Light, dark or system theme, with the choice remembered.

## How it works

1. The browser renders PDF pages (`pdfjs-dist`) or decodes the image.
2. The [MusicOCR](https://github.com/pauldubois98/OpticalMusicRecognition) pipeline (`src/vendor/musicocr`) runs in a Web Worker: the copista-2m symbol detector and evidence model run through ONNX Runtime Web, on WebGPU where available and WebAssembly elsewhere. Its ~16 MB of models are served from `public/models` and cached by the browser after the first page.
3. The recognised score is translated into this app's model (`src/lib/omr.ts`), fingering is generated in `src/lib/fingering.ts`, and notation is drawn with VexFlow (`src/components/SheetMusic.tsx`).
4. Export pages are snapshotted with `html-to-image`; PDFs are assembled with jsPDF and ZIPs with fflate.

## Requirements

- Node.js **22.23.4 or newer** (build tooling only)
- A current browser (Web Workers and Canvas 2D)

## Setup

```bash
bun install
bun run dev               # http://localhost:4321
```

### Production

```bash
bun run build
bun run preview           # serves the static build locally
```

### GitHub Pages

Pushes to `main` build and deploy the static site with `.github/workflows/deploy.yml` to
`https://eternalnooblet.github.io/sheets-to-easy/`. The workflow sets `GITHUB_PAGES=true`,
which configures Astro's `site`/`base` for the `/sheets-to-easy` subpath. There is no
server, API route or function in the deployment.

## Limits

- OMR is best effort. Clean, printed piano scores work best; handwriting and heavily marked pages are harder. Check the redrawn sheet music before relying on the charts.
- The first recognition downloads about 16 MB of models; the browser keeps them, so later pages and visits do not download them again.
- Up to 25 MB per file and 12 PDF pages per import; scores are capped at 120 measures.
- Fingering is a generated starting suggestion, not a teacher's fingering.
- The reader uses the first/most complete part of a score. Lyrics, dynamics, repeats and articulation marks are not charted.

## Testing the reader

`tests/omr` is an end-to-end accuracy loop for the reader. It writes down a known
piece, draws it as sheet music with a real engraver, uploads only that picture
through the page's own file picker, and compares the finger charts with the
original notes. The current result and every image that failed are written to
`.omr-qa/report.md`. See `tests/omr/README.md`; run it with `bun run test:omr`.

## Credits

- OMR pipeline from [MusicOCR](https://github.com/pauldubois98/OpticalMusicRecognition), MIT; copisteria and the copista weights are Apache-2.0. Their notices are kept in `src/vendor/musicocr/`.
- ONNX Runtime Web (MIT), pdf.js (Apache-2.0), VexFlow (MIT), jsPDF (MIT), html-to-image (MIT).
- The included demo is a public-domain excerpt of Petzold's *Minuet in G* (BWV Anh. 114), typeset by Eduardo Feld and sourced from Wikimedia Commons.

## Licence

The application code is GPL-3.0 licensed (see `LICENSE`), with the Apache-2.0/MIT components credited above.

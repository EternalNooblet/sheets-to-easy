# Sheets to Easy

Turn sheet music into easy-to-read piano finger charts — entirely in your browser.

Add a PDF page, a photo or screenshot, paste an image, or link to an image/PDF. The notes are read on your device with optical music recognition (OMR), a beginner-friendly fingering is worked out, and every note and chord gets a keyboard card: which key to press, with which hand and which finger. Charts can be exported as PDF or images, with an optional side-by-side view of the sheet music **redrawn from the notes that were actually read** (the input is never copied into the export).

There is no backend: PDF rendering, OMR, chart building, notation and export all run in the browser, and GitHub Pages serves the same static build.

## Inputs

- **PDF files** (rendered with pdf.js, up to 12 pages)
- **Image files**: PNG, JPG, WEBP, GIF, BMP, TIFF
- **Pasted images** from the clipboard
- **Links to images** and **links to PDFs** (subject to the host's CORS policy)

## Outputs

- Finger charts on the page, per measure, with right/left hand and finger numbers.
- A sheet-music view drawn by VexFlow from the recognised notes, alone or side by side with the charts.
- Export as A4 landscape PDF or PNG; multi-page PNG exports are bundled into a ZIP.
- Light, dark or system theme, with the choice remembered.

## How it works

1. The browser renders PDF pages (`pdfjs-dist`) or decodes the image.
2. A pure-TypeScript OMR engine runs in a Web Worker (`src/vendor/tabscribe`, adapted from [TabScribe](https://github.com/ejq17/tabscribe), MIT). It detects staves, noteheads, stems, accidentals, rests and rhythms.
3. The recognised score is translated into this app's model (`src/lib/omr.ts`), fingering is generated in `src/lib/fingering.ts`, and notation is drawn with VexFlow (`src/components/SheetMusic.tsx`).
4. Export pages are snapshotted with `html-to-image`; PDFs are assembled with jsPDF and ZIPs with fflate.

## Requirements

- Node.js **22.23.4 or newer** (build tooling only)
- A current browser (Web Workers and Canvas 2D)

## Setup

```bash
npm install
npm run dev               # http://localhost:4321
```

### Production

```bash
npm run build
npm run preview           # serves the static build locally
```

### GitHub Pages

Pushes to `main` build and deploy the static site with `.github/workflows/deploy.yml` to
`https://eternalnooblet.github.io/sheets-to-easy/`. The workflow sets `GITHUB_PAGES=true`,
which configures Astro's `site`/`base` for the `/sheets-to-easy` subpath. There is no
server, API route or function in the deployment.

## Limits

- OMR is best effort. Clean, printed scores work best; handwriting, dense piano music and poor photos are harder. Check the redrawn sheet music before relying on the charts.
- Up to 25 MB per file and 12 PDF pages per import; scores are capped at 120 measures.
- Links are fetched by your browser, so a site that blocks cross-origin requests cannot be imported directly — download the file and upload it instead.
- Fingering is a generated starting suggestion, not a teacher's fingering.
- The reader uses the first/most complete part of a score. Lyrics, dynamics, repeats and articulation marks are not charted.

## Credits

- OMR engine adapted from [TabScribe](https://github.com/ejq17/tabscribe), MIT licensed; the licence is kept in `src/vendor/tabscribe/LICENSE`.
- The included demo is a public-domain excerpt of Petzold's *Minuet in G* (BWV Anh. 114), typeset by Eduardo Feld and sourced from Wikimedia Commons.

## Licence

The application code is GPL-3.0 licensed (see `LICENSE`).

# Sheets to Easy

Turn a MusicXML score into easy-to-read piano finger charts — entirely in your browser.

Open a `.musicxml`, `.xml` or compressed `.mxl` file (the format exported by MuseScore, Finale, Dorico, Sibelius and others). The app reads the notes, works out a beginner-friendly fingering, and shows a keyboard card for every note and chord: which key to press, with which hand and which finger. The result can be exported as a PDF or as PNG images, either as charts alone or as charts beside freshly drawn sheet music.

There is no server. Parsing, chart building, notation rendering and export all run client-side, so your score never leaves the page.

## What it does

- **MusicXML in, finger charts out.** Drop, choose or paste a file; compressed MXL archives are unpacked in the browser.
- **Piano-specific output.** Notes are split into right and left hands, chords become one card, and each key gets a finger number (1–5).
- **Light, dark or system theme.** Follow the device by default or pick light/dark; the choice is remembered. Printed exports always stay on light paper.
- **Two views plus an export view.** Finger charts, generated sheet music, or the two side by side.
- **Flexible export.** A4 landscape PDF or PNG. PNG exports of more than one page are bundled into a ZIP. The export can contain charts only, or charts with the sheet music redrawn from the notes that were actually read.

## How it works

1. The browser reads the file, unzips MXL archives and parses MusicXML into a compact score model (`src/lib/musicxml.ts`).
2. Charts are built in `src/lib/fingering.ts`, notation is drawn with VexFlow (`src/components/SheetMusic.tsx`), and export pages are snapshotted with `html-to-image` (`src/components/ExportDialog.tsx`).
3. Astro emits a static site; `dist/` is plain HTML, CSS and JavaScript and can be hosted anywhere.

## Requirements

- Node.js **22.23.4 or newer** (build tooling only)
- Any current browser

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
which sets Astro's `site`/`base` for the `/sheets-to-easy` subpath. The deployed site is
the same static build as everywhere else — no functions, no API, no Node process.

**Try a sample** loads a score captured ahead of time in
`public/samples/minuet-sample.score.json`, so the full chart, notation and export flow can
be tried without a file.

The included demo is a public-domain excerpt of Petzold's *Minuet in G* (BWV Anh. 114),
typeset by Eduardo Feld and sourced from Wikimedia Commons.

## Limits

- **No image or PDF recognition.** Reading printed sheet music needs optical music
  recognition (OMR), which this browser-only build does not run. Import MusicXML or MXL;
  your notation software can export it.
- Up to 25 MB per file and long scores are capped at 120 measures.
- Fingering is generated automatically and is a starting suggestion, not a teacher's fingering.
- The app reads the first/most complete part of a MusicXML score. Lyrics, dynamics, repeats and articulation marks are not charted.
- Files are read in memory in the browser; nothing is uploaded or stored.

## Licences

The application code is GPL-3.0 licensed (see `LICENSE`).

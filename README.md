# Sheets to Easy

[**Live demo**](https://eternalnooblet.github.io/sheets-to-easy/)

<p align="center">
  <img src="https://raw.githubusercontent.com/EternalNooblet/sheets-to-easy/main/public/og/og-image-1200x630.png" alt="Sheets to Easy" width="800">
</p>

<p align="center">
  

https://github.com/user-attachments/assets/71b983b1-4b25-4ddb-8580-3395ba790f71


</p>

Turn sheet music into easy-to-read piano finger charts — entirely in your browser.

Drop in a PDF page, photo or screenshot, or paste an image. The notes are read on your device with optical music recognition, a beginner-friendly fingering is worked out, and the result is shown as finger charts: which key to press, with which hand and which finger. Switch instantly between chord snapshots, a piano roll and a beat grid, then export as PDF, PNG or a Standard MIDI file. A side-by-side view shows the sheet music redrawn from the notes that were actually read.

No backend. PDF rendering, OMR, chart building, notation and export all run client-side, and GitHub Pages serves the same static build.

## Features

- **Inputs:** PDF (up to 12 pages), PNG/JPG/WEBP/GIF/BMP/TIFF, or pasted images.
- **Charts:** three styles, with right/left hand and finger numbers throughout.
- **Playback:** play the extracted notes on a thin scrubable timeline, with piano, e-piano, organ, strings, music box, brass, horn, sax, a TB-303 acid bass, a deep TR-808 sub and a meowing cat — all synthesised in the browser.
- **Sheet view:** redrawn with VexFlow from the recognised notes, alone or beside the charts.
- **Export:** A4 landscape PDF, PNG in any style, or a Standard MIDI file with a piano track per hand; multi-page PNGs are zipped.
- **Theme:** light, dark or system, remembered.

## How it works

1. The browser renders PDF pages (`pdfjs-dist`) or decodes the image.
2. The [MusicOCR](https://github.com/pauldubois98/OpticalMusicRecognition) pipeline (`src/vendor/musicocr`) runs in a Web Worker via ONNX Runtime Web — WebGPU where available, WebAssembly elsewhere. ~16 MB of models live in `public/models` and are cached after the first page.
3. Notes are mapped to the app model (`src/lib/omr.ts`), fingering is generated (`src/lib/fingering.ts`), notation is drawn with VexFlow (`src/components/SheetMusic.tsx`).
4. Exports are snapshotted with `html-to-image`, assembled with jsPDF and zipped with fflate. MIDI exports are written directly as Standard MIDI File events (`src/lib/midi.ts`).

## Setup

Requires Node.js 22.23.4+ (build tooling only) and a current browser.

```bash
bun install
bun run dev       # http://localhost:4321
```

```bash
bun run build
bun run preview   # serve the static build locally
```

Pushes to `main` deploy automatically to GitHub Pages via `.github/workflows/deploy.yml`.

## Versioning

The header badge, the page metadata and `package.json` all use one version, read at build time. Versions follow [Semantic Versioning](https://semver.org/):

- `bun run build` bumps the patch version before building (`1.0.0` → `1.0.1`), so every build gets a new number.
- `bun run build:minor` bumps the minor version for new features (`1.0.4` → `1.1.0`).
- `bun run build:major` bumps the major version for breaking changes (`1.1.0` → `2.0.0`).
- `bun run build:no-bump` rebuilds the current version without changing it.
- `bun run version:bump [major|minor|patch]` bumps without building; `bun run version:check` validates the current version.

The Pages workflow commits the bumped `package.json` back to `main` after a successful build, so each deployment counts up from the version the previous one displayed.

## Limits

- OMR is best effort: clean printed piano scores work best. Check the redrawn sheet music before trusting the charts.
- Max 25 MB per file, 12 PDF pages, 120 measures.
- Fingering is a generated suggestion, not a teacher's fingering.
- Only the first/most complete part is read; lyrics, dynamics, repeats and articulation are not charted.

## Testing the reader

`tests/omr` is an end-to-end accuracy loop: it engraves a known piece, uploads the image through the page's file picker, and compares the charts with the original notes. Results land in `.omr-qa/report.md`. See `tests/omr/README.md`; run with `bun run test:omr`.

## Credits

- OMR pipeline from [MusicOCR](https://github.com/pauldubois98/OpticalMusicRecognition), MIT; copisteria and copista weights Apache-2.0. Notices kept in `src/vendor/musicocr/`.
- ONNX Runtime Web (MIT), pdf.js (Apache-2.0), VexFlow (MIT), jsPDF (MIT), html-to-image (MIT).
- Demo: public-domain excerpt of Petzold's *Minuet in G* (BWV Anh. 114), typeset by Eduardo Feld, via Wikimedia Commons.

## Licence

GPL-3.0 (see `LICENSE`), with the Apache-2.0/MIT components credited above.

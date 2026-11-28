# Sheet-music reading test

This folder is a test loop that answers one question: **if I upload a picture of
sheet music, does the app give back the right notes with the right timing?**

It uses the real web page. Nothing is mocked: the picture is put into the page's
own file picker, and the notes are read back from the finger-chart cards the app
draws.

## The loop

1. **Write down a known piece** in `cases.ts` (or let `fuzz.ts` make one). A case
   says the pitches, lengths, rests, chords, clefs, key, time signature, ties and
   so on.
2. **Check the bars add up.** `validateSpec` refuses a case whose bars are not
   full, so a short bar cannot look like a reading mistake.
3. **Draw the picture.** Two engravers are used:
   - [Verovio](https://www.verovio.org/) turns the piece into normal MusicXML and
     prints it with beams, the way published music looks. It uses the Gootville
     music font by default; set `VRV_FONT=Bravura` (or `Leipzig`, `Leland`) to
     check another font.
   - VexFlow (the app's own sheet-music renderer) draws a second, plain copy.
4. **Upload only that picture through the page.** Playwright opens the app,
   selects the PNG in the real `<input type="file">`, and waits for the result.
   No app code is bypassed or called directly.
5. **Read the answer back.** The chart cards print hand, measure, beat, note
   names and the written length. Those values are compared with the original.

The comparison is done measure by measure with a sequence alignment, so one
dropped note does not make every later note look wrong.

## What the numbers mean

- **exact** – a note event with the right pitches, hand, beat and written
  length. This is the headline number.
- **notes** – individual notes (chord tones counted separately) with the right
  pitch.
- **timing** – note events with the right beat and written length.

A card the app shows that is not in the source is a wrong answer: it is added
to the denominator, so duplicates and extra cards cannot be "free". The same
goes for their notes. In other words, the headline is accuracy, not just
recall.

The app prints beats in tenths (`Beat 1.3`), so an onset is accepted when it
matches what the card prints for the expected beat. Tuplets are printed as
"short note"; their pitch and beat are checked, their exact fraction is not
visible in the UI.

## What is covered

| Aspect | Cases |
| --- | --- |
| Pitches, ledger lines, sharps/flats/naturals | `pitch-*` |
| Key signatures (up to 6 sharps/flats) and key changes | `key-*` |
| Whole, half, dotted, quarter, eighth, dotted eighth, sixteenth notes | `durations-*` |
| 4/4, 3/4, 2/4, 6/8, 9/8, 12/8, 3/8, 2/2 and a time change | `time-*` |
| Chords: 2, 3, 4 and 5 notes, octaves, chords in a key | `chords-*` |
| Rests in simple and compound time (checked through the following onsets) | `rests-*` |
| Treble, bass and a clef change | `bass-clef`, `clef-change` |
| Grand staff, melody with accompaniment, many systems | `grand-*`, `multi-*`, `mixed-*` |
| Ties inside a bar and across bars | `ties-*` |
| Triplets | `triplets` |
| Two voices on one staff | `two-voices-one-staff` |
| Seeded random pieces in many keys, meters and both engravers | `random-*` |

Each handwritten case is drawn by both engravers (except ties, tuplets and two
voices, which the VexFlow test renderer cannot draw), so the result does not
depend on one font.

## Run it

```bash
bun install
bun run dev          # leave this running in another terminal
bun run test:omr     # full suite, about 15 minutes
```

One command for the whole check — run the suite, then recompute every result:

```bash
bun run test:omr:check
```

It is a bun-only script (`tests/omr/check.ts`): it starts `run.ts`, then
`inspect.ts verify`, and exits non-zero if either step fails.

Handy options:

```bash
bun tests/omr/run.ts --only=chords      # only cases whose name contains "chords"
bun tests/omr/run.ts --fuzz=40          # more random pieces
bun tests/omr/run.ts --seed=2           # a different set of random pieces
bun tests/omr/run.ts --repeat=2         # upload every image twice
VRV_FONT=Bravura bun tests/omr/run.ts   # engrave with a different music font
VRV_SPACING=14 bun tests/omr/run.ts     # tighter staff spacing (default 16)
```

To test a deployed copy without touching the local report:

```bash
APP_URL=https://eternalnooblet.github.io/sheets-to-easy/ \
OMR_OUT=/tmp/omr-prod bun tests/omr/run.ts --only=ties
```

The machine-readable result is `.omr-qa/report.json`; a short readable summary
is `.omr-qa/report.md` (also printed in the terminal). `.omr-qa/meta.json`
records the commit, seed, random-piece count, font, spacing and threshold, so a
result can be tied to a specific revision. The pictures that were uploaded are
kept in `.omr-qa/images/`.

To look at an old result without running OMR again, use the bun-only inspector:

```bash
bun run test:omr:inspect            # totals, per aspect, per engraver
bun run test:omr:verify             # recompute every case and the total
bun tests/omr/inspect.ts failures   # only images with a wrong note
bun tests/omr/inspect.ts case ties  # one case, expected vs read
```

## Limits of this test

- The pictures are typeset, not photographed. They test the reader, not camera
  handling (glare, skew, shadows).
- Random pieces use plain beat-aligned rhythms, because that is how most music
  is written. Deliberate hard rhythms (dotted, sixteenth runs, syncopation,
  triplets) are covered by the handwritten cases instead.
- Optical music recognition is best effort. The report lists every image with a
  wrong note instead of hiding it.
- Ties between whole chords are not always detected by the reader; a tied chord
  can come back as two cards. The score counts that second card as an error
  (that is why the `ties-chord` image is not 100%).
- The reader is slightly sensitive to the music font: the same notes can read a
  little differently in Gootville and Bravura. The suite can be rerun with
  `VRV_FONT=...` to measure that.
- On one staff the app gives low notes to the left hand and high notes to the
  right, so a chord that spans both hands becomes two cards. The expected result
  follows that rule, because that is what the UI shows.
- Two voices in the same hand are shown as one chord card with the longer
  written length. That is the app's chart design; the test checks it as such.
- Rests are not drawn as cards, so their written value is checked indirectly:
  a wrong rest moves the notes after it and is caught as a timing error.

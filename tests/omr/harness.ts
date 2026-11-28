// Shared harness: render a known score to PNG, push only that PNG through the
// real web UI in Chromium, and read the recognised notes back out of the DOM.
import { chromium, type Browser, type Page } from "playwright";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

export type PitchSpec = { step: string; octave: number; alter?: number; natural?: boolean };

export type EventSpec = {
  notes?: PitchSpec[];
  rest?: boolean;
  duration: "w" | "h" | "q" | "8" | "16" | "32";
  dots?: number;
  staff?: 1 | 2;
  voice?: number;
  tie?: "start" | "stop" | "continue";
  tuplet?: { actual: number; normal: number; start?: boolean; stop?: boolean };
};

export type MeasureSpec = {
  number: string;
  time?: [number, number];
  keyFifths?: number;
  clefs?: { treble?: string; bass?: string };
  events: EventSpec[];
};

export type ScoreSpec = {
  name: string;
  width: number;
  measuresPerSystem: number;
  measures: MeasureSpec[];
  beams?: boolean;
  beamStyle?: "default" | "flat";
  renderer?: "vexflow" | "verovio";
};

export type ExpectedEvent = {
  measure: number;
  onset: number; // in quarter notes from the start of the measure
  beat: number; // 1-based, as the UI prints it
  duration: number; // quarter notes
  pitches: string[]; // sorted pitch names such as C4, F#5
  hand?: "left" | "right";
  rest: boolean;
};

export type RecognizedEvent = {
  measure: string;
  beat: number;
  durationName: string;
  duration: number;
  pitches: string[];
  hand: "left" | "right";
};

const DURATION_QUARTERS: Record<string, number> = {
  whole: 4,
  "dotted half": 3,
  half: 2,
  "dotted quarter": 1.5,
  quarter: 1,
  "dotted eighth": 0.75,
  eighth: 0.5,
  "dotted sixteenth": 0.375,
  sixteenth: 0.25,
  "thirty-second": 0.125,
};

export function durationQuarters(event: EventSpec): number {
  const base: Record<string, number> = { w: 4, h: 2, q: 1, "8": 0.5, "16": 0.25, "32": 0.125 };
  let value = base[event.duration];
  if (event.dots === 1) value *= 1.5;
  if (event.dots === 2) value *= 1.75;
  if (event.tuplet) value = (value * event.tuplet.normal) / event.tuplet.actual;
  return value;
}

export function pitchNameSpec(pitch: PitchSpec): string {
  const accidental = pitch.alter === 1 ? "#" : pitch.alter === -1 ? "b" : pitch.alter === 2 ? "##" : pitch.alter === -2 ? "bb" : "";
  return `${pitch.step}${accidental}${pitch.octave}`;
}

/** The sequence we asked for, in the same shape the UI reports. */
export function expectedEvents(spec: ScoreSpec): ExpectedEvent[] {
  const out: ExpectedEvent[] = [];
  const openTies: Record<string, Set<string>> = {};
  const staves = spec.measures.some((measure) => Boolean(measure.clefs?.bass)) ? 2 : 1;
  const midiOf = (name: string): number => {
    const match = /^([A-G])(#|b)?(\d)$/.exec(name);
    if (!match) return 60;
    const step = ["C", "D", "E", "F", "G", "A", "B"].indexOf(match[1]);
    const alter = match[2] === "#" ? 1 : match[2] === "b" ? -1 : 0;
    return 12 * (Number(match[3]) + 1) + [0, 2, 4, 5, 7, 9, 11][step] + alter;
  };
  spec.measures.forEach((measure, measureIndex) => {
    // Each staff and voice runs its own clock inside a measure. Ties are
    // followed per pitch: a tie-start leaves that key held for a later stop.
    const cursors: Record<string, number> = {};
    for (const event of measure.events) {
      const key = `${event.staff ?? 1}|${event.voice ?? 1}`;
      const cursor = cursors[key] ?? 0;
      const duration = durationQuarters(event);
      const rest = Boolean(event.rest) || !event.notes?.length;
      const pitches = rest ? [] : [...(event.notes ?? [])].map(pitchNameSpec).sort();
      const tieStop = event.tie === "stop" || event.tie === "continue";
      const held = openTies[key] ?? new Set<string>();
      // A tied note is the same held key; only the pitches that are not tied
      // over need a fresh card. A chord can be partly tied and partly struck.
      const struck = tieStop ? pitches.filter((name) => !held.has(name)) : pitches;
      if (tieStop) for (const name of pitches) held.delete(name);
      if (!rest && struck.length) {
        // On one staff the app gives low notes to the left hand and high notes
        // to the right, so a wide chord becomes two cards (one per hand).
        const groups =
          staves < 2
            ? [
                struck.filter((name) => midiOf(name) < 60),
                struck.filter((name) => midiOf(name) >= 60),
              ].filter((group) => group.length)
            : [struck];
        for (const group of groups) {
          const hand =
            staves >= 2
              ? event.staff === 2
                ? "left"
                : "right"
              : Math.min(...group.map(midiOf)) < 60
                ? "left"
                : "right";
          out.push({
            measure: measureIndex + 1,
            onset: cursor,
            beat: Math.round((cursor + 1) * 100) / 100,
            duration,
            pitches: group,
            hand,
            rest,
          });
        }
      }
      if (event.tie === "start" || event.tie === "continue") {
        for (const name of pitches) held.add(name);
      }
      openTies[key] = held;
      cursors[key] = cursor + duration;
    }
  });

  // Notes that start together in the same hand become one chord card, with
  // the longest written length, which is how the charts show them.
  const merged: ExpectedEvent[] = [];
  const bySlot = new Map<string, ExpectedEvent>();
  for (const event of out) {
    if (event.rest) {
      merged.push(event);
      continue;
    }
    const key = `${event.measure}|${event.beat}|${event.hand}`;
    const existing = bySlot.get(key);
    if (existing) {
      existing.pitches = [...new Set([...existing.pitches, ...event.pitches])].sort();
      existing.duration = Math.max(existing.duration, event.duration);
    } else {
      const copy = { ...event, pitches: [...event.pitches] };
      bySlot.set(key, copy);
      merged.push(copy);
    }
  }
  return merged;
}

/** Guard against generating bars that do not add up; a short bar makes the
 *  engraver stretch the notes, which would look like a timing misread. */
export function validateSpec(spec: ScoreSpec): string[] {
  const problems: string[] = [];
  let time: [number, number] = [4, 4];
  spec.measures.forEach((measure, index) => {
    if (measure.time) time = measure.time;
    const expected = (time[0] * 4) / time[1];
    const sums: Record<string, number> = {};
    for (const event of measure.events) {
      const key = `${event.staff ?? 1}|${event.voice ?? 1}`;
      sums[key] = (sums[key] ?? 0) + durationQuarters(event);
    }
    for (const [key, sum] of Object.entries(sums)) {
      if (sum > 0.001 && Math.abs(sum - expected) > 0.01) {
        problems.push(`measure ${index + 1} staff|voice ${key} adds up to ${sum} quarters, expected ${expected}`);
      }
    }
  });
  return problems;
}

let browser: Browser | null = null;

export async function getBrowser(): Promise<Browser> {
  if (!browser) browser = await chromium.launch();
  return browser;
}

export async function closeBrowser(): Promise<void> {
  await browser?.close();
  browser = null;
}

const BUNDLE = resolve(import.meta.dir, "renderer.bundle.js");

/** Draw the known score with VexFlow and screenshot only the score area. */
export async function renderScoreImage(spec: ScoreSpec, outPath: string): Promise<string> {
  const page = await (await getBrowser()).newPage({
    viewport: { width: spec.width + 60, height: 400 },
    deviceScaleFactor: 3,
  });
  try {
    const bundle = readFileSync(BUNDLE, "utf8");
    await page.setContent(
      `<!doctype html><html><head><meta charset="utf-8"><style>
        html,body{margin:0;padding:0;background:#ffffff;}
        #score{background:#ffffff;}
        svg{display:block;}
      </style></head><body><div id="score"></div><script>${bundle}</script></body></html>`,
      { waitUntil: "load" },
    );
    await page.waitForFunction(() => (window as any).__ready === true);
    await page.evaluate((score) => (window as any).__renderScore(score), spec as any);
    const box = await page.locator("#score svg").boundingBox();
    mkdirSync(dirname(outPath), { recursive: true });
    await page.locator("#score svg").screenshot({ path: outPath });
    if (!box) throw new Error("renderer produced no score");
    return outPath;
  } finally {
    await page.close();
  }
}

const APP_URL = process.env.APP_URL ?? "http://localhost:4321/";
export { APP_URL };

/** Type in the recognised chart cards, straight out of the visible UI. */
async function readCards(page: Page): Promise<{ cards: RecognizedEvent[]; chips: string[] }> {
  return page.evaluate(() => {
    const DUR: Record<string, number> = {
      whole: 4,
      "dotted half": 3,
      half: 2,
      "dotted quarter": 1.5,
      quarter: 1,
      "dotted eighth": 0.75,
      eighth: 0.5,
      "dotted sixteenth": 0.375,
      sixteenth: 0.25,
      "thirty-second": 0.125,
    };
    const cards = [...document.querySelectorAll("#results section[aria-label^='Measure'] article")].map((article) => {
      const head = article.children[0] as HTMLElement;
      const hand = head.children[0].children[0].textContent?.trim() ?? "";
      const beatText = head.children[0].children[1].textContent?.trim() ?? "";
      const noteSpans = [...article.children[1].querySelectorAll("span.font-semibold")];
      const pitches = noteSpans
        .map((span) => (span.childNodes[0]?.textContent ?? "").trim())
        .filter(Boolean);
      const foot = article.children[article.children.length - 1] as HTMLElement;
      const durationText = (foot.children[0].textContent ?? "").trim().toLowerCase().replace(/\s+note$/, "");
      const measureMatch = /M\.\s*(\d+)/.exec(beatText);
      const beatMatch = /Beat\s*([\d.]+)/.exec(beatText);
      const handText = hand.toUpperCase();
      if (!handText.startsWith("L") && !handText.startsWith("R")) {
        throw new Error(`The chart card has an unknown hand badge: "${hand}"`);
      }
      return {
        measure: measureMatch?.[1] ?? "?",
        beat: beatMatch ? Number(beatMatch[1]) : NaN,
        durationName: durationText,
        duration: DUR[durationText] ?? NaN,
        pitches: pitches.sort(),
        hand: (handText.startsWith("L") ? "left" : "right") as "left" | "right",
      };
    });
    const chips = [...document.querySelectorAll("#results .rounded-full")].map((el) => el.textContent?.trim() ?? "");
    return { cards, chips };
  });
}

export async function recognizeImage(imagePath: string, screenshotDir?: string): Promise<{
  cards: RecognizedEvent[];
  chips: string[];
  error: string | null;
  ms: number;
}> {
  const page = await (await getBrowser()).newPage({ viewport: { width: 1400, height: 1000 } });
  const start = Date.now();
  try {
    await page.goto(APP_URL, { waitUntil: "networkidle" });
    // The app registers a cross-origin-isolation service worker and reloads
    // once. If the file is chosen mid-reload the change event is lost, so wait
    // for the page to settle and retry if processing never starts.
    await page.waitForTimeout(1200);
    await page.waitForLoadState("networkidle");

    let outcome: "ok" | "error" | null = null;
    for (let attempt = 0; attempt < 2 && outcome === null; attempt += 1) {
      await page.setInputFiles('input[type="file"]', imagePath);
      const started = await page
        .waitForFunction(
          () =>
            Boolean(
              document.querySelector("#results") ||
                document.querySelector('[role="alert"]') ||
                document.querySelector(".spinner"),
            ),
          { timeout: 20000 },
        )
        .then(() => true)
        .catch(() => false);
      if (!started) {
        await page.reload({ waitUntil: "networkidle" });
        await page.waitForTimeout(1200);
        continue;
      }
      outcome = await Promise.race([
        page.waitForSelector("#results", { timeout: 240000 }).then(() => "ok" as const),
        page.waitForSelector('[role="alert"]', { timeout: 240000 }).then(() => "error" as const),
      ]);
    }
    if (outcome === null) throw new Error(`The app did not start reading ${imagePath}.`);
    const ms = Date.now() - start;
    if (outcome === "error") {
      const error = (await page.locator('[role="alert"]').innerText()).trim();
      if (screenshotDir) await page.screenshot({ path: `${screenshotDir}/${imagePath.split("/").pop()}-error.png` });
      return { cards: [], chips: [], error, ms };
    }
    if (screenshotDir) await page.screenshot({ path: `${screenshotDir}/${imagePath.split("/").pop()}`, fullPage: false });
    const { cards, chips } = await readCards(page);
    return { cards, chips, error: null, ms };
  } finally {
    await page.close();
  }
}

export type Comparison = {
  expected: ExpectedEvent[];
  recognized: RecognizedEvent[];
  noteTotal: number;
  noteCorrect: number;
  timingTotal: number;
  timingCorrect: number;
  fullCorrect: number;
  missing: Array<{ event: ExpectedEvent; why: string }>;
  extra: Array<{ event: RecognizedEvent; why: string }>;
  mismatches: Array<{ expected: ExpectedEvent; got: RecognizedEvent; why: string }>;
};

const EPS = 0.02;

/** The UI prints beats in tenths (whole beats without a decimal). */
export function displayBeat(beat: number): number {
  const rounded = Math.round(beat * 100) / 100;
  return Number.isInteger(rounded) ? rounded : Number(rounded.toFixed(1));
}

/** Compare what the app read with what we drew, note by note and beat by beat. */
export function compare(expected: ExpectedEvent[], recognized: RecognizedEvent[]): Comparison {
  const result: Comparison = {
    expected,
    recognized,
    noteTotal: 0,
    noteCorrect: 0,
    timingTotal: 0,
    timingCorrect: 0,
    fullCorrect: 0,
    missing: [],
    extra: [],
    mismatches: [],
  };

  const notes = expected.filter((event) => !event.rest);
  result.noteTotal = notes.reduce((sum, event) => sum + event.pitches.length, 0);
  result.timingTotal = notes.length;

  // Align the wanted sequence with the read sequence, measure by measure, so a
  // dropped note does not make every later note look like a timing error.
  const measures = [...new Set([...notes.map((event) => String(event.measure)), ...recognized.map((event) => event.measure)])];
  for (const measure of measures) {
    const want = notes
      .filter((event) => String(event.measure) === measure)
      .sort((a, b) => a.beat - b.beat || a.pitches.join().localeCompare(b.pitches.join()));
    const got = recognized
      .filter((event) => event.measure === measure)
      .sort((a, b) => a.beat - b.beat || a.pitches.join().localeCompare(b.pitches.join()));

    // Dynamic programming alignment. Higher score is better: a note that
    // matches in pitch, beat and length is worth most.
    const rows = want.length + 1;
    const cols = got.length + 1;
    const score: number[][] = Array.from({ length: rows }, () => new Array(cols).fill(0));
    for (let i = 1; i < rows; i += 1) {
      for (let j = 1; j < cols; j += 1) {
        const pair = pairScore(want[i - 1], got[j - 1]);
        score[i][j] = Math.max(
          score[i - 1][j - 1] + pair,
          score[i - 1][j],
          score[i][j - 1],
        );
      }
    }

    let i = want.length;
    let j = got.length;
    const pairs: Array<{ want: ExpectedEvent; got: RecognizedEvent }> = [];
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0) {
        const pair = pairScore(want[i - 1], got[j - 1]);
        if (Math.abs(score[i][j] - (score[i - 1][j - 1] + pair)) < 1e-9 && pair > 0) {
          pairs.push({ want: want[i - 1], got: got[j - 1] });
          i -= 1;
          j -= 1;
          continue;
        }
      }
      if (i > 0 && (j === 0 || score[i][j] === score[i - 1][j])) {
        result.missing.push({ event: want[i - 1], why: "not read" });
        i -= 1;
      } else {
        result.extra.push({ event: got[j - 1], why: "not in the source" });
        j -= 1;
      }
    }

    for (const { want: wanted, got: read } of pairs) {
      const pitchOk = samePitches(read.pitches, wanted.pitches);
      const beatOk = Math.abs(read.beat - displayBeat(wanted.beat)) < 0.001;
      const durationOk = durationMatches(wanted.duration, read);
      const handOk = read.hand === wanted.hand;
      if (pitchOk) result.noteCorrect += wanted.pitches.length;
      if (beatOk && durationOk) result.timingCorrect += 1;
      if (pitchOk && beatOk && durationOk && handOk) result.fullCorrect += 1;
      if (!pitchOk || !beatOk || !durationOk || !handOk) {
        const why = !pitchOk ? "pitch" : !beatOk ? "timing" : !durationOk ? "duration" : "hand";
        result.mismatches.push({ expected: wanted, got: read, why });
      }
    }
  }

  // A card the source does not contain is a wrong answer too: it counts in the
  // denominator, so extra or duplicated cards cannot be "free".
  for (const entry of result.extra) {
    result.timingTotal += 1;
    result.noteTotal += entry.event.pitches.length;
  }

  return result;
}

function durationMatches(want: number, got: RecognizedEvent): boolean {
  if (Number.isFinite(got.duration)) return Math.abs(got.duration - want) <= EPS;
  // Tuplets and other odd lengths are printed as "short note"; the exact
  // length is not on the card, so only the onset can be checked.
  const standard = [4, 3, 2, 1.5, 1, 0.75, 0.5, 0.375, 0.25, 0.125];
  return (got.durationName === "short note" || got.durationName === "short") && !standard.some((value) => Math.abs(value - want) <= EPS);
}

function pairScore(want: ExpectedEvent, got: RecognizedEvent): number {
  const pitchOk = samePitches(got.pitches, want.pitches);
  const beatOk = Math.abs(got.beat - displayBeat(want.beat)) < 0.001;
  const durationOk = durationMatches(want.duration, got);
  const handOk = got.hand === want.hand;
  if (pitchOk && beatOk && durationOk && handOk) return 4;
  if (pitchOk && beatOk) return 3;
  if (pitchOk) return 1;
  if (beatOk) return 1;
  return 0;
}

function samePitches(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const normalize = (name: string) =>
    name.replace("♯", "#").replace("♭", "b").replace(/^([A-G])/, "$1").replace(/([A-G])(#|b)?(\d)/, "$1$2$3");
  return a.map(normalize).sort().join(",") === b.map(normalize).sort().join(",");
}

/** One line of plain language about how a case went. */
export function summarize(name: string, comparison: Comparison): string {
  const notePct = comparison.noteTotal ? (100 * comparison.noteCorrect) / comparison.noteTotal : 100;
  const timingPct = comparison.timingTotal ? (100 * comparison.timingCorrect) / comparison.timingTotal : 100;
  const fullPct = comparison.timingTotal ? (100 * comparison.fullCorrect) / comparison.timingTotal : 100;
  const extras = comparison.extra.length ? `, extra cards ${comparison.extra.length}` : "";
  return `${name}: notes ${comparison.noteCorrect}/${comparison.noteTotal} (${notePct.toFixed(1)}%), timing ${comparison.timingCorrect}/${comparison.timingTotal} (${timingPct.toFixed(1)}%), exact ${comparison.fullCorrect}/${comparison.timingTotal} (${fullPct.toFixed(1)}%)${extras}`;
}

export { writeFileSync };

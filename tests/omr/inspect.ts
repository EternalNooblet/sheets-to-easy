// Bun-only inspection tool for the OMR accuracy report.
//
//   bun tests/omr/inspect.ts report          totals, per aspect, per engraver
//   bun tests/omr/inspect.ts failures        only images with a wrong note
//   bun tests/omr/inspect.ts case <name>     one image, expected vs read
//   bun tests/omr/inspect.ts images          uploaded picture count
//   bun tests/omr/inspect.ts verify          recompute every case and the totals
//
// It only reads .omr-qa/report.json / .omr-qa/images; it never runs OMR.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { compare, expectedEvents, type RecognizedEvent, type ScoreSpec } from "./harness";

type Comparison = {
  noteTotal: number;
  noteCorrect: number;
  timingTotal: number;
  timingCorrect: number;
  fullCorrect: number;
  missing: Array<{ event: { measure: number; beat: number; pitches: string[]; duration: number } }>;
  extra: Array<{ event: { measure: string; beat: number; pitches: string[]; durationName: string } }>;
  mismatches: Array<{
    expected: { measure: number; beat: number; pitches: string[]; duration: number };
    got: { measure: string; beat: number; pitches: string[]; durationName: string };
    why: string;
  }>;
};

type Entry = {
  name: string;
  renderer: string;
  group: string;
  chips: string[];
  spec: ScoreSpec;
  expected: Array<{ measure: number; beat: number; pitches: string[]; duration: number; rest: boolean }>;
  recognized: RecognizedEvent[];
  comparison: Comparison;
  error: string | null;
};

const OUT = resolve(import.meta.dir, process.env.OMR_OUT ?? "../../.omr-qa");
const reportPath = resolve(OUT, "report.json");
const command = process.argv[2] ?? "report";

function loadReport(): Entry[] {
  if (!existsSync(reportPath)) {
    throw new Error(`No report yet. Run "bun tests/omr/run.ts" first (expected ${reportPath}).`);
  }
  return JSON.parse(readFileSync(reportPath, "utf8")) as Entry[];
}

function totals(items: Entry[]) {
  const sum = (pick: (entry: Entry) => number) => items.reduce((total, entry) => total + pick(entry), 0);
  const events = sum((entry) => entry.comparison.timingTotal);
  const exact = sum((entry) => entry.comparison.fullCorrect);
  const notes = sum((entry) => entry.comparison.noteTotal);
  const correct = sum((entry) => entry.comparison.noteCorrect);
  const timing = sum((entry) => entry.comparison.timingCorrect);
  const extras = items.reduce((total, entry) => total + entry.comparison.extra.length, 0);
  const pct = (value: number, total: number) => ((100 * value) / Math.max(1, total)).toFixed(2);
  return { images: items.length, events, exact, notes, correct, timing, extras, exactPct: pct(exact, events), notePct: pct(correct, notes), timingPct: pct(timing, events) };
}

function line(label: string, value: ReturnType<typeof totals>): string {
  return `${label.padEnd(30)} exact ${String(value.exact).padStart(4)}/${value.events} (${value.exactPct}%) · notes ${value.correct}/${value.notes} (${value.notePct}%) · timing ${value.timing}/${value.events} (${value.timingPct}%) · extra cards ${value.extras}`;
}

function report(): void {
  const entries = loadReport();
  const overall = totals(entries);
  console.log(`Images: ${overall.images}   note events (expected + extra): ${overall.events}   notes: ${overall.notes}   extra cards: ${overall.extras}`);
  console.log(line("OVERALL", overall));
  console.log("\nBy musical aspect");
  const groups = [...new Set(entries.map((entry) => entry.group))];
  for (const group of groups) {
    console.log("  " + line(group, totals(entries.filter((entry) => entry.group === group))));
  }
  console.log("\nBy engraver");
  for (const renderer of [...new Set(entries.map((entry) => entry.renderer))]) {
    console.log("  " + line(renderer, totals(entries.filter((entry) => entry.renderer === renderer))));
  }
  const failures = entries.filter((entry) => entry.comparison.fullCorrect !== entry.comparison.timingTotal);
  console.log(`\nImages with at least one wrong note: ${failures.length} of ${entries.length}`);
}

function failures(): void {
  const entries = loadReport().filter((entry) => entry.comparison.fullCorrect !== entry.comparison.timingTotal);
  if (!entries.length) {
    console.log("No image had a wrong note.");
    return;
  }
  for (const entry of entries) {
    const { comparison } = entry;
    console.log(`\n${entry.name} (${entry.renderer}): ${comparison.fullCorrect}/${comparison.timingTotal} exact`);
    for (const item of comparison.mismatches) {
      console.log(`  wanted m${item.expected.measure} beat ${item.expected.beat} ${item.expected.pitches.join("+")} (${item.expected.duration}) -> got beat ${item.got.beat} ${item.got.pitches.join("+")} (${item.got.durationName}) [${item.why}]`);
    }
    for (const item of comparison.missing) {
      console.log(`  missing m${item.event.measure} beat ${item.event.beat} ${item.event.pitches.join("+")} (${item.event.duration})`);
    }
    for (const item of comparison.extra) {
      console.log(`  extra m${item.event.measure} beat ${item.event.beat} ${item.event.pitches.join("+")} (${item.event.durationName})`);
    }
  }
}

function caseEntry(name: string | undefined): void {
  if (!name) throw new Error("Usage: bun tests/omr/inspect.ts case <part of the case name>");
  const entries = loadReport().filter((entry) => entry.name.includes(name));
  if (!entries.length) throw new Error(`No case name contains "${name}".`);
  for (const entry of entries) {
    console.log(`\n${entry.name} (${entry.renderer})`);
    console.log(`  app says: ${entry.chips.join(" | ")}`);
    if (entry.error) console.log(`  error: ${entry.error}`);
    console.log("  expected:");
    for (const event of entry.expected.filter((item) => !item.rest)) {
      console.log(`    m${event.measure} beat ${event.beat}: ${event.pitches.join("+")} (${event.duration} quarters)`);
    }
    console.log("  read back:");
    for (const event of entry.recognized) {
      console.log(`    m${event.measure} beat ${event.beat}: ${event.pitches.join("+")} (${event.durationName})`);
    }
    const { comparison } = entry;
    console.log(`  result: ${comparison.fullCorrect}/${comparison.timingTotal} exact, ${comparison.noteCorrect}/${comparison.noteTotal} notes, ${comparison.timingCorrect}/${comparison.timingTotal} timing`);
  }
}

function images(): void {
  const directory = resolve(OUT, "images");
  if (!existsSync(directory)) throw new Error("No .omr-qa/images directory; run the suite first.");
  const files = readdirSync(directory).filter((file) => file.endsWith(".png"));
  console.log(`Uploaded pictures available: ${files.length}`);
}

function verify(): void {
  const entries = loadReport();
  let problems = 0;
  const names = new Set<string>();
  let events = 0;
  let exact = 0;
  let notes = 0;
  let correct = 0;
  let timing = 0;
  let extras = 0;

  for (const entry of entries) {
    if (names.has(entry.name)) {
      console.log(`DUPLICATE case name: ${entry.name}`);
      problems += 1;
    }
    names.add(entry.name);

    // Recompute every comparison from the stored spec and the stored read-back,
    // using the same pure functions as the run.
    const fresh = compare(expectedEvents(entry.spec), entry.recognized);
    const stored = entry.comparison;
    const fields: Array<keyof Comparison> = ["noteTotal", "noteCorrect", "timingTotal", "timingCorrect", "fullCorrect"];
    for (const field of fields) {
      if (fresh[field] !== stored[field]) {
        console.log(`COUNT MISMATCH ${entry.name}.${field}: stored ${String(stored[field])}, recomputed ${String(fresh[field])}`);
        problems += 1;
      }
    }
    for (const list of ["missing", "extra", "mismatches"] as const) {
      if (fresh[list].length !== stored[list].length) {
        console.log(`LIST MISMATCH ${entry.name}.${list}: stored ${stored[list].length}, recomputed ${fresh[list].length}`);
        problems += 1;
      }
    }

    events += stored.timingTotal;
    exact += stored.fullCorrect;
    notes += stored.noteTotal;
    correct += stored.noteCorrect;
    timing += stored.timingCorrect;
    extras += stored.extra.length;
  }

  const ratio = exact / Math.max(1, events);
  const pct = (100 * ratio).toFixed(2);
  console.log(`Cases: ${entries.length}   unique names: ${names.size}`);
  console.log(`Events (expected + extra): ${events}   exact: ${exact} (${pct}%)`);
  console.log(`Notes: ${correct}/${notes}   timing: ${timing}/${events}   extra cards: ${extras}`);

  const metaPath = resolve(OUT, "meta.json");
  if (existsSync(metaPath)) {
    const meta = JSON.parse(readFileSync(metaPath, "utf8")) as Record<string, number>;
    for (const field of ["events", "notes", "exact", "timing", "extras", "images"] as const) {
      const fromReport = field === "images" ? entries.length : field === "events" ? events : field === "notes" ? notes : field === "exact" ? exact : field === "timing" ? timing : extras;
      if (meta[field] !== fromReport) {
        console.log(`META MISMATCH ${field}: meta ${meta[field]}, report ${fromReport}`);
        problems += 1;
      }
    }
    console.log(`Meta checked: seed ${meta.seed}, fuzz ${meta.fuzz}, font ${meta.verovioFont}, commit ${meta.commit}`);
  } else {
    console.log("No meta.json to compare against.");
  }

  if (ratio < 0.99) {
    console.log(`BELOW TARGET: ${pct}% is under 99%`);
    problems += 1;
  }
  if (problems) {
    console.log(`VERIFY FAILED: ${problems} problem(s)`);
    process.exitCode = 1;
  } else {
    console.log(`VERIFIED: every case and the ${pct}% total recompute exactly.`);
  }
}

switch (command) {
  case "report":
    report();
    break;
  case "failures":
    failures();
    break;
  case "case":
    caseEntry(process.argv[3]);
    break;
  case "images":
    images();
    break;
  case "verify":
    verify();
    break;
  default:
    throw new Error(`Unknown command "${command}". Use report, failures, case <name>, images or verify.`);
}

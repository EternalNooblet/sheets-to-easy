import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  APP_URL,
  closeBrowser,
  compare,
  expectedEvents,
  recognizeImage,
  renderScoreImage,
  summarize,
  validateSpec,
  type ScoreSpec,
} from "./harness";
import { cases as targeted } from "./cases";
import { randomCases } from "./fuzz";
import { renderScoreImageVerovio } from "./verovio";

const ROOT = resolve(import.meta.dir);
const OUT = resolve(ROOT, process.env.OMR_OUT ?? "../../.omr-qa");

// Build the small VexFlow renderer page once per run, so the harness always
// draws with the current renderer code.
await Bun.build({
  entrypoints: [resolve(ROOT, "renderer.ts")],
  outdir: ROOT,
  naming: "renderer.bundle.js",
  format: "iife",
  target: "browser",
});

function arg(name: string, fallback: number): number {
  const hit = process.argv.find((value) => value.startsWith(`--${name}=`));
  return hit ? Number(hit.split("=")[1]) : fallback;
}
function textArg(name: string): string | null {
  const hit = process.argv.find((value) => value.startsWith(`--${name}=`));
  return hit ? hit.split("=").slice(1).join("=") : null;
}

const only = textArg("only");
const fuzzCount = arg("fuzz", 20);
const repeats = Math.max(1, arg("repeat", 1));
const seed = arg("seed", 1);
const threshold = arg("threshold", 99);

/** Each handwritten case is drawn twice: by Verovio (a real engraver, with
 *  normal beaming) and by VexFlow (the app's own renderer, unbeamed). */
function expand(spec: ScoreSpec): ScoreSpec[] {
  if (spec.renderer) return [spec];
  return [
    { ...spec, name: `${spec.name}-verovio`, renderer: "verovio" },
    { ...spec, name: `${spec.name}-vexflow`, renderer: "vexflow", beams: false },
  ];
}

const all = [...targeted.flatMap(expand), ...randomCases(fuzzCount, seed)];
const selected = only ? all.filter((spec) => spec.name.includes(only)) : all;

async function runCase(spec: ScoreSpec) {
  const problems = validateSpec(spec);
  if (problems.length) throw new Error(`${spec.name} is not a valid score: ${problems.join("; ")}`);
  const imagePath = resolve(OUT, "images", `${spec.name}.png`);
  mkdirSync(resolve(OUT, "images"), { recursive: true });
  mkdirSync(resolve(OUT, "screens"), { recursive: true });
  if (spec.renderer === "verovio") await renderScoreImageVerovio(spec, imagePath);
  else await renderScoreImage(spec, imagePath);
  const expected = expectedEvents(spec);
  const result = await recognizeImage(imagePath, resolve(OUT, "screens"));
  const comparison = compare(expected, result.cards);
  return {
    name: spec.name,
    renderer: spec.renderer ?? "vexflow",
    spec,
    expected,
    recognized: result.cards,
    chips: result.chips,
    error: result.error,
    ms: result.ms,
    comparison,
    line: summarize(spec.name, comparison),
  };
}

function groupOf(name: string): string {
  if (name.startsWith("random")) return "random pieces";
  if (name.startsWith("pitch-")) return "pitches and accidentals";
  if (name.startsWith("key-")) return "key signatures and changes";
  if (name.startsWith("durations-")) return "note lengths";
  if (name.startsWith("time-")) return "time signatures";
  if (name.startsWith("chords-")) return "chords";
  if (name.startsWith("rests-")) return "rests";
  if (name.startsWith("ties-")) return "ties";
  if (name.startsWith("triplets")) return "triplets";
  if (name.startsWith("two-voices")) return "two voices on one staff";
  if (name.startsWith("bass-") || name.startsWith("clef-")) return "clefs";
  return "layout and grand staff";
}

const results: Array<Awaited<ReturnType<typeof runCase>> & { group: string }> = [];
for (const spec of selected) {
  for (let round = 1; round <= repeats; round += 1) {
    const label = repeats > 1 ? `${spec.name} (round ${round})` : spec.name;
    process.stdout.write(`\n${label}\n`);
    const result = await runCase(spec);
    results.push({ ...result, group: groupOf(spec.name) });
    console.log(result.line.replace(spec.name, label));
    if (result.error) console.log("  error:", result.error);
    if (result.chips.length) console.log("  app says:", result.chips.slice(0, 6).join(" | "));
    for (const mismatch of result.comparison.mismatches.slice(0, 8)) {
      console.log(
        `  m${mismatch.expected.measure} beat ${mismatch.expected.beat}: wanted ${mismatch.expected.pitches.join("+")} (${mismatch.expected.duration}) got ${mismatch.got.pitches.join("+")} (${mismatch.got.durationName}) at beat ${mismatch.got.beat} [${mismatch.why}]`,
      );
    }
    for (const missing of result.comparison.missing.slice(0, 8)) {
      console.log(`  missing m${missing.event.measure} beat ${missing.event.beat}: ${missing.event.pitches.join("+")} (${missing.event.duration})`);
    }
    for (const extra of result.comparison.extra.slice(0, 8)) {
      console.log(`  extra m${extra.event.measure} beat ${extra.event.beat}: ${extra.event.pitches.join("+")} (${extra.event.durationName})`);
    }
  }
}

await closeBrowser();
writeFileSync(resolve(OUT, "report.json"), JSON.stringify(results, null, 2));

function totals(items: Array<(typeof results)[number]>) {
  const notes = items.reduce((sum, item) => sum + item.comparison.noteTotal, 0);
  const correct = items.reduce((sum, item) => sum + item.comparison.noteCorrect, 0);
  const timing = items.reduce((sum, item) => sum + item.comparison.timingCorrect, 0);
  const events = items.reduce((sum, item) => sum + item.comparison.timingTotal, 0);
  const exact = items.reduce((sum, item) => sum + item.comparison.fullCorrect, 0);
  const extras = items.reduce((sum, item) => sum + item.comparison.extra.length, 0);
  const pct = (value: number, total: number) => ((100 * value) / Math.max(1, total)).toFixed(2);
  return {
    images: items.length,
    notes,
    correct,
    timing,
    events,
    exact,
    extras,
    notePct: pct(correct, notes),
    timingPct: pct(timing, events),
    exactPct: pct(exact, events),
  };
}

function line(label: string, t: ReturnType<typeof totals>): string {
  return `${label}: ${t.exact}/${t.events} exact (${t.exactPct}%) · notes ${t.correct}/${t.notes} (${t.notePct}%) · timing ${t.timing}/${t.events} (${t.timingPct}%) · extra cards ${t.extras} · ${t.images} images`;
}

const groups = [...new Set(results.map((item) => item.group))];
const groupRows = groups.map((group) => ({ group, totals: totals(results.filter((item) => item.group === group)) }));
const overall = totals(results);

console.log("\nBy musical aspect");
for (const row of groupRows.sort((a, b) => b.totals.events - a.totals.events)) {
  console.log("  " + line(row.group, row.totals));
}
for (const renderer of ["verovio", "vexflow"]) {
  const subset = results.filter((item) => item.renderer === renderer);
  if (subset.length) console.log("\n" + line(`engraver ${renderer}`, totals(subset)));
}
console.log("\n" + line("OVERALL", overall));

const failures = results.filter((item) => item.comparison.fullCorrect !== item.comparison.timingTotal);
const commit = (() => {
  try {
    const run = Bun.spawnSync(["git", "rev-parse", "--short", "HEAD"]);
    return run.exitCode === 0 ? run.stdout.toString().trim() : "unknown";
  } catch {
    return "unknown";
  }
})();
const dirty = (() => {
  try {
    const status = Bun.spawnSync(["git", "status", "--porcelain"]);
    return status.exitCode === 0 && status.stdout.toString().trim().length > 0;
  } catch {
    return true;
  }
})();
const meta = {
  when: new Date().toISOString(),
  app: APP_URL,
  commit,
  dirty,
  seed,
  fuzz: fuzzCount,
  repeats,
  threshold,
  verovioFont: process.env.VRV_FONT ?? "Gootville",
  verovioSpacing: Number(process.env.VRV_SPACING ?? 16),
  images: overall.images,
  events: overall.events,
  notes: overall.notes,
  exact: overall.exact,
  timing: overall.timing,
  extras: overall.extras,
};
writeFileSync(resolve(OUT, "meta.json"), JSON.stringify(meta, null, 2));

const markdown = [
  "# OMR accuracy report",
  "",
  `- When: ${meta.when}`,
  `- App: ${meta.app}`,
  `- App commit: ${meta.commit}${meta.dirty ? " (test files modified)" : ""}`,
  `- Random seed: ${meta.seed}; random pieces: ${meta.fuzz}; repeats: ${meta.repeats}`,
  `- Engraver: Verovio ${meta.verovioFont}, spacing ${meta.verovioSpacing}; plus VexFlow`,
  `- Images uploaded: ${overall.images}`,
  `- Note events checked (expected plus extra cards): ${overall.events}`,
  `- Notes checked (chord tones counted, extra cards included): ${overall.notes}`,
  `- Extra cards: ${overall.extras}`,
  "",
  "| Musical aspect | Images | Events | Exact notes with exact timing | Notes | Timing |",
  "| --- | ---: | ---: | ---: | ---: | ---: |",
  ...groupRows.map(
    (row) =>
      `| ${row.group} | ${row.totals.images} | ${row.totals.events} | ${row.totals.exact} (${row.totals.exactPct}%) | ${row.totals.correct}/${row.totals.notes} (${row.totals.notePct}%) | ${row.totals.timing}/${row.totals.events} (${row.totals.timingPct}%) |`,
  ),
  "",
  `**Overall:** ${overall.exact}/${overall.events} note events (${overall.exactPct}%) were read with the right pitch, onset and length; ${overall.correct}/${overall.notes} individual notes (${overall.notePct}%) had the right pitch; ${overall.timing}/${overall.events} (${overall.timingPct}%) had the right timing.`,
  "",
  failures.length ? "## Images with at least one wrong note" : "No image had a wrong note.",
  ...failures.map(
    (item) =>
      `- **${item.name}** (${item.renderer}): ${item.comparison.fullCorrect}/${item.comparison.timingTotal} exact; missing ${item.comparison.missing.length}, extra ${item.comparison.extra.length}, wrong ${item.comparison.mismatches.length}`,
  ),
  "",
].join("\n");
writeFileSync(resolve(OUT, "report.md"), markdown);
console.log(`\nReport written to ${OUT}/report.md and ${OUT}/report.json`);
const passed = overall.exact / Math.max(1, overall.events) >= threshold / 100;
console.log(`${passed ? "PASS" : "FAIL"}: ${overall.exactPct}% exact note events, target ${threshold}%`);
if (!passed) process.exitCode = 1;

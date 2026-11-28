import { readFile, writeFile } from "node:fs/promises";
import { recognizeFromBuffer } from "../src/server/omr";

const buffer = await readFile(new URL("../public/samples/minuet-sample.png", import.meta.url));
const score = await recognizeFromBuffer(buffer, "minuet-sample.png");
await writeFile(
  new URL("../public/samples/minuet-sample.score.json", import.meta.url),
  JSON.stringify({ ok: true, score }),
);
console.log(
  JSON.stringify({
    title: score.title,
    composer: score.composer,
    measures: score.measures.length,
    notes: score.noteCount,
    warnings: score.warnings,
  }),
);

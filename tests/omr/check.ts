// One bun-only entrypoint for the whole check:
//   bun tests/omr/check.ts            full suite, then arithmetic verify
//   bun tests/omr/check.ts --verify-only   only re-check the last report
//
// Both steps are ordinary Bun processes; no shell, python or sleep is used.
import { resolve } from "node:path";

const args = process.argv.slice(2);
const verifyOnly = args.includes("--verify-only");
const forwarded = args.filter((arg) => arg !== "--verify-only");
const root = import.meta.dir;

function step(name: string, argv: string[]): void {
  console.log(`\n== ${name} ==`);
  const result = Bun.spawnSync(argv, { stdout: "inherit", stderr: "inherit" });
  if (result.exitCode !== 0) {
    console.error(`\nFAILED: ${name}`);
    process.exit(result.exitCode ?? 1);
  }
}

if (!verifyOnly) {
  step("full suite", [process.execPath, resolve(root, "run.ts"), ...forwarded]);
}
step("verify report", [process.execPath, resolve(root, "inspect.ts"), "verify"]);
console.log("\nALL CHECKS PASSED");

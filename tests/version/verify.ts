import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bumpVersion, isSemver, parseVersion } from "../../scripts/version";

const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as {
  version?: string;
};
const packageVersion = pkg.version;
assert.equal(typeof packageVersion, "string", "package.json must have a version");
if (typeof packageVersion !== "string") throw new Error("package.json must have a version");
assert.ok(isSemver(packageVersion), `package.json version must be valid SemVer: ${packageVersion}`);

const bumps = [
  ["1.0.0", "patch", "1.0.1"],
  ["1.0.0", "minor", "1.1.0"],
  ["1.0.0", "major", "2.0.0"],
  ["1.2.3", "patch", "1.2.4"],
  ["1.2.3", "minor", "1.3.0"],
  ["1.2.3", "major", "2.0.0"],
  ["0.9.9", "patch", "0.9.10"],
  ["0.9.9", "minor", "0.10.0"],
  ["0.9.9", "major", "1.0.0"],
  ["1.2.3-beta.1", "patch", "1.2.3"],
  ["1.2.3-beta.1", "minor", "1.3.0"],
  ["1.2.3-beta.1", "major", "2.0.0"],
  ["1.0.0-beta.1", "patch", "1.0.0"],
  ["1.0.0-beta.1", "minor", "1.0.0"],
  ["1.0.0-beta.1", "major", "1.0.0"],
  ["1.2.0-beta.1", "patch", "1.2.0"],
  ["1.2.0-beta.1", "minor", "1.2.0"],
  ["1.2.0-beta.1", "major", "2.0.0"],
  ["0.1.0-beta.1", "minor", "0.1.0"],
  ["0.1.0-beta.1", "major", "1.0.0"],
  ["0.0.0-beta.1", "major", "0.0.0"],
  ["1.2.3+build.7", "patch", "1.2.4"],
] as const;

for (const [from, release, expected] of bumps) {
  assert.equal(bumpVersion(from, release), expected, `${from} ${release} should be ${expected}`);
  assert.ok(isSemver(expected), `${expected} must stay valid SemVer`);
}

assert.deepEqual(parseVersion("2.31.4"), {
  major: 2,
  minor: 31,
  patch: 4,
  prerelease: [],
});
assert.deepEqual(parseVersion("2.31.4-rc.2+build.9").prerelease, ["rc", "2"]);

for (const version of ["1.0.0", "0.0.1", "10.20.30", "1.0.0-rc.1", "1.0.0+build.5"]) {
  assert.ok(isSemver(version), `${version} should be accepted`);
}
for (const version of ["1.0", "1", "01.0.0", "1.0.0-", "1.0.0+", "v1.0.0", "1.0.0 "]) {
  assert.equal(isSemver(version), false, `${version} should be rejected`);
}

assert.throws(() => bumpVersion("1.0", "patch"), /Invalid semantic version/);
assert.throws(() => bumpVersion("1.0.0", "feature" as never), /Unknown release type/);

console.log("OK: semantic versions bump major, minor and patch correctly and reject invalid input");

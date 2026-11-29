// Semantic-version bumps for release builds. The app reads its version from
// package.json at build time, so updating that file updates the header badge,
// the JSON-LD softwareVersion and every generated artifact together.

import { readFileSync, writeFileSync } from "node:fs";

export type Release = "major" | "minor" | "patch";

type ParsedVersion = {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
};

// The official SemVer 2.0.0 grammar, with the core numbers captured separately.
const SEMVER =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

const PACKAGE_PATH = new URL("../package.json", import.meta.url);

type PackageJson = {
  name?: string;
  version?: string;
  [key: string]: unknown;
};

export function parseVersion(version: string): ParsedVersion {
  const match = SEMVER.exec(version);
  if (!match) {
    throw new Error(`Invalid semantic version: ${JSON.stringify(version)}`);
  }

  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split(".") : [],
  };
}

export function isSemver(version: string): boolean {
  return SEMVER.test(version);
}

export function bumpVersion(version: string, release: Release = "patch"): string {
  const parsed = parseVersion(version);
  const hasPrerelease = parsed.prerelease.length > 0;

  switch (release) {
    case "major":
      // A pre-major version (1.0.0-beta) is already before 1.0.0, so bumping
      // major would skip that release. This matches node-semver's `inc`.
      if (parsed.minor !== 0 || parsed.patch !== 0 || !hasPrerelease) {
        parsed.major += 1;
      }
      parsed.minor = 0;
      parsed.patch = 0;
      break;
    case "minor":
      // A pre-minor version (1.2.0-beta) is already before 1.2.0.
      if (parsed.patch !== 0 || !hasPrerelease) {
        parsed.minor += 1;
      }
      parsed.patch = 0;
      break;
    case "patch":
      if (!hasPrerelease) parsed.patch += 1;
      break;
    default: {
      const unreachable: never = release;
      throw new Error(`Unknown release type: ${String(unreachable)}`);
    }
  }

  return `${parsed.major}.${parsed.minor}.${parsed.patch}`;
}

function readPackage(): PackageJson {
  return JSON.parse(readFileSync(PACKAGE_PATH, "utf8")) as PackageJson;
}

function writePackage(pkg: PackageJson): void {
  writeFileSync(PACKAGE_PATH, `${JSON.stringify(pkg, null, 2)}\n`);
}

export function currentVersion(): string {
  const { version } = readPackage();
  if (typeof version !== "string") {
    throw new Error("package.json has no version");
  }
  return version;
}

export function bumpPackageVersion(release: Release = "patch"): { previous: string; next: string } {
  const pkg = readPackage();
  if (typeof pkg.version !== "string") {
    throw new Error("package.json has no version");
  }

  const previous = pkg.version;
  const next = bumpVersion(previous, release);
  pkg.version = next;
  writePackage(pkg);
  return { previous, next };
}

function usage(): never {
  console.error("Usage: bun scripts/version.ts <current|check|bump [major|minor|patch]>");
  process.exit(1);
}

function main(args: string[]): void {
  const [command = "current", releaseArg = "patch"] = args;

  switch (command) {
    case "current":
      console.log(currentVersion());
      return;
    case "check": {
      const version = currentVersion();
      if (!isSemver(version)) {
        throw new Error(`package.json version is not valid SemVer: ${version}`);
      }
      console.log(`OK: ${version} is valid SemVer`);
      return;
    }
    case "bump": {
      if (releaseArg !== "major" && releaseArg !== "minor" && releaseArg !== "patch") {
        usage();
      }
      const { previous, next } = bumpPackageVersion(releaseArg);
      console.log(`Version ${previous} -> ${next}`);
      return;
    }
    default:
      usage();
  }
}

if (import.meta.main) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

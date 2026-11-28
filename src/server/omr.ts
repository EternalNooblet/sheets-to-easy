import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import sharp from "sharp";
import { parseMusicXml } from "./musicxml";
import { SheetError } from "./errors";
import type { Score } from "../lib/score";

export { SheetError } from "./errors";

const execFileAsync = promisify(execFile);

const MAX_BYTES = 25 * 1024 * 1024;
const OMR_TIMEOUT_MS = 240_000;
const MAX_PAGES = 12;

export type InputKind = "pdf" | "image";

export function detectKind(buffer: Buffer): InputKind | null {
  if (buffer.length < 8) return null;
  if (buffer.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image";
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image";
  if (buffer.subarray(0, 4).toString("latin1") === "GIF8") return "image";
  if (buffer.subarray(0, 2).toString("latin1") === "BM") return "image";
  if (buffer.subarray(0, 4).toString("latin1") === "II*\0" || buffer.subarray(0, 4).toString("latin1") === "MM\0*") return "image";
  if (buffer.subarray(0, 4).toString("latin1") === "RIFF" && buffer.subarray(8, 12).toString("latin1") === "WEBP") return "image";
  return null;
}

export function audiverisBinary(): string | null {
  const candidates = [
    process.env.AUDIVERIS_BIN,
    path.join(process.cwd(), "vendor", "audiveris", "bin", "Audiveris"),
    "/opt/audiveris/bin/Audiveris",
    "/usr/bin/Audiveris",
    "/usr/local/bin/Audiveris",
  ].filter(Boolean) as string[];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

let running = 0;
const waiters: Array<() => void> = [];

async function acquireSlot(): Promise<void> {
  if (running < 2) {
    running += 1;
    return;
  }
  await new Promise<void>((resolve) => waiters.push(resolve));
  running += 1;
}

function releaseSlot(): void {
  running -= 1;
  const next = waiters.shift();
  if (next) next();
}

function safeName(name: string): string {
  return path.basename(name).replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 80) || "score";
}

function titleFromFileName(name: string): string {
  const base = path.basename(name).replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
  if (!base) return "Your sheet music";
  return base
    .toLowerCase()
    .replace(/(^|[\s\-_]+)(\p{L})/gu, (_match, prefix: string, letter: string) => `${prefix}${letter.toUpperCase()}`)
    .replace(/'S\b/g, "'s");
}

async function pdfPageCount(file: string): Promise<number | null> {
  try {
    const { stdout } = await execFileAsync("pdfinfo", [file], { timeout: 10_000 });
    const match = /Pages:\s+(\d+)/.exec(stdout);
    return match ? Number(match[1]) : null;
  } catch {
    return null;
  }
}

async function prepareImage(buffer: Buffer): Promise<Buffer> {
  const image = sharp(buffer, { limitInputPixels: 268_402_689 });
  const meta = await image.metadata();
  const width = meta.width ?? 0;
  let pipeline = image.rotate().flatten({ background: "#ffffff" }).grayscale();
  if (width > 0 && width < 2400) {
    pipeline = pipeline.resize({ width: 2400, kernel: "lanczos3" });
  } else if (width > 5200) {
    pipeline = pipeline.resize({ width: 5200, kernel: "lanczos3" });
  }
  return pipeline.normalise().png().toBuffer();
}

async function rasterizePdf(pdfPath: string, dir: string): Promise<string[]> {
  try {
    await execFileAsync(
      "pdftoppm",
      ["-r", "300", "-png", "-f", "1", "-l", String(MAX_PAGES), pdfPath, path.join(dir, "page")],
      { timeout: 120_000, maxBuffer: 8 * 1024 * 1024 },
    );
    const files = (await fs.readdir(dir))
      .filter((file) => /^page.*\.png$/i.test(file))
      .sort()
      .map((file) => path.join(dir, file));
    return files;
  } catch {
    return [];
  }
}

function friendlyOmrError(log: string): string {
  const lower = log.toLowerCase();
  if (lower.includes("no system found") || lower.includes("too few staff filaments")) {
    return "We could not find clear staff lines in that music. A sharper scan, a straight photo or a higher resolution file will work better.";
  }
  if (lower.includes("too low interline") || lower.includes("picture resolution is too low")) {
    return "That image is too small to read. Try a larger scan, around 300 DPI.";
  }
  if (lower.includes("no reliable") || lower.includes("sheet ignored")) {
    return "We could not read that page. Try a cleaner, flatter, higher resolution copy of the sheet music.";
  }
  return "We could not read the notes in that file. Try a clearer scan or a different page.";
}

async function findExportedXml(dir: string): Promise<string | null> {
  const files = await fs.readdir(dir);
  const mxl = files.find((file) => /\.mxl$/i.test(file));
  if (mxl) return path.join(dir, mxl);
  const xml = files.find((file) => /\.xml$/i.test(file) && file !== "book.xml");
  if (xml) return path.join(dir, xml);
  return null;
}

export type RecognizeInput = {
  buffer: Buffer;
  fileName: string;
  kind: InputKind;
};

export async function recognizeSheet(input: RecognizeInput): Promise<Score> {
  const bin = audiverisBinary();
  if (!bin) {
    throw new SheetError(
      "The sheet music reader is not installed on this server. Run npm run setup:audiveris and restart the app.",
      503,
    );
  }
  if (input.buffer.length > MAX_BYTES) {
    throw new SheetError("That file is larger than 25 MB. Try a smaller file or one page at a time.", 413);
  }

  await acquireSlot();
  const jobDir = await fs.mkdtemp(path.join(os.tmpdir(), "sheets-to-easy-"));
  try {
    let inputs: string[] = [];
    let displayName = input.fileName;

    if (input.kind === "pdf") {
      const pdfPath = path.join(jobDir, `${safeName(input.fileName).replace(/\.[^.]+$/, "")}.pdf`);
      await fs.writeFile(pdfPath, input.buffer);
      const pages = await pdfPageCount(pdfPath);
      if (pages !== null && pages > MAX_PAGES) {
        throw new SheetError(`That PDF has ${pages} pages. Please use a file with ${MAX_PAGES} pages or fewer.`, 422);
      }
      inputs = [pdfPath];
    } else {
      let prepared: Buffer;
      try {
        prepared = await prepareImage(input.buffer);
      } catch {
        throw new SheetError("That image could not be opened. Try a JPG, PNG or PDF exported from your scanner or phone.", 422);
      }
      const imagePath = path.join(jobDir, `${safeName(input.fileName).replace(/\.[^.]+$/, "")}.png`);
      await fs.writeFile(imagePath, prepared);
      inputs = [imagePath];
    }

    let attempt = await runAudiveris(bin, inputs, jobDir);
    let xmlPath = attempt.xmlPath;
    if (!xmlPath && input.kind === "pdf") {
      const pageDir = path.join(jobDir, "pages");
      await fs.mkdir(pageDir, { recursive: true });
      const pages = await rasterizePdf(inputs[0], pageDir);
      if (pages.length) {
        attempt = await runAudiveris(bin, pages, jobDir);
        xmlPath = attempt.xmlPath;
      }
    }
    if (!xmlPath) {
      throw new SheetError(friendlyOmrError(attempt.detail), 422, attempt.detail.slice(-4000));
    }

    const raw = await fs.readFile(xmlPath);
    const score = parseMusicXml(new Uint8Array(raw), path.basename(xmlPath), input.kind);
    if (!score.title || score.title === "Untitled score") {
      score.title = titleFromFileName(displayName);
    }
    score.source = { kind: input.kind, name: input.fileName };
    return score;
  } finally {
    await fs.rm(jobDir, { recursive: true, force: true }).catch(() => undefined);
    releaseSlot();
  }
}

async function runAudiveris(
  bin: string,
  inputs: string[],
  baseDir: string,
): Promise<{ xmlPath: string | null; detail: string }> {
  const outDir = await fs.mkdtemp(path.join(baseDir, "out-"));
  const jobHome = await fs.mkdtemp(path.join(baseDir, "home-"));
  let detail = "";
  try {
    await execFileAsync(bin, ["-batch", "-export", "-output", outDir, ...inputs], {
      timeout: OMR_TIMEOUT_MS,
      maxBuffer: 16 * 1024 * 1024,
      env: { ...process.env, HOME: jobHome, XDG_CACHE_HOME: path.join(jobHome, ".cache") },
    });
  } catch (error) {
    detail = [
      (error as { stderr?: string }).stderr,
      (error as { stdout?: string }).stdout,
      await readLogTail(outDir),
    ]
      .filter(Boolean)
      .join("\n");
  }
  const xmlPath = await findExportedXml(outDir);
  return { xmlPath, detail };
}

async function readLogTail(dir: string): Promise<string> {
  try {
    const files = (await fs.readdir(dir)).filter((file) => file.endsWith(".log"));
    if (!files.length) return "";
    const raw = await fs.readFile(path.join(dir, files[0]), "utf8");
    return raw.slice(-4000);
  } catch {
    return "";
  }
}

export async function recognizeFromUrl(url: string): Promise<Score> {
  const { fetchPublicUrl } = await import("./safe-fetch");
  const downloaded = await fetchPublicUrl(url, MAX_BYTES);
  const kind = detectKind(downloaded.buffer);
  if (!kind) {
    throw new SheetError("That link is not an image or a PDF. Use a direct link to a JPG, PNG or PDF file.", 415);
  }
  return recognizeSheet({
    buffer: downloaded.buffer,
    fileName: downloaded.fileName,
    kind,
  });
}

export async function recognizeFromBuffer(buffer: Buffer, fileName: string): Promise<Score> {
  const kind = detectKind(buffer);
  if (!kind) {
    throw new SheetError("That file is not an image or a PDF. Use a JPG, PNG, WEBP, GIF or PDF file.", 415);
  }
  return recognizeSheet({ buffer, fileName, kind });
}

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { unzipSync } from "fflate";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "..");
const PORT = process.env.E2E_PORT ? Number(process.env.E2E_PORT) : 4399;
const BASE = `http://127.0.0.1:${PORT}`;
const ARTIFACTS = path.join(ROOT, "artifacts");
const SAMPLE = path.join(ROOT, "public", "samples", "minuet-sample.png");

if (!fs.existsSync(path.join(ROOT, "dist", "server", "entry.mjs"))) {
  console.error("Build the app first: npm run build");
  process.exit(1);
}
fs.mkdirSync(ARTIFACTS, { recursive: true });

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS  ${message}`);
}

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(BASE);
      if (response.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("The test server did not start.");
}

const server = spawn(process.execPath, ["dist/server/entry.mjs"], {
  cwd: ROOT,
  env: {
    ...process.env,
    PORT: String(PORT),
    HOST: "127.0.0.1",
    NODE_ENV: "production",
  },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stdout.on("data", () => {});
server.stderr.on("data", (chunk) => process.stderr.write(chunk));

let browser;
try {
  await waitForServer();
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => consoleErrors.push(`pageerror: ${error.message}`));

  await page.goto(BASE, { waitUntil: "networkidle" });
  assert((await page.locator("h1").innerText()).includes("finger charts"), "home page renders the main heading");

  const themeState = () =>
    page.evaluate(() => ({
      dark: document.documentElement.classList.contains("dark"),
      stored: window.localStorage.getItem("sheets-to-easy-theme"),
      background: getComputedStyle(document.documentElement).backgroundColor,
      meta: document.querySelector('meta[name="theme-color"]')?.content,
    }));

  assert((await themeState()).dark === false, "system theme starts in light mode");
  await page.getByRole("button", { name: "Use the dark theme" }).click();
  await page.waitForTimeout(200);
  const manualDark = await themeState();
  assert(manualDark.dark && manualDark.stored === "dark", "the dark theme can be picked and is saved");
  assert(manualDark.background === "rgb(18, 16, 13)", "the dark theme changes the page background");
  assert(manualDark.meta === "#12100d", "the browser theme colour follows the theme");
  await page.screenshot({ path: path.join(ARTIFACTS, "e2e-theme-dark.png"), fullPage: false });

  await page.reload({ waitUntil: "networkidle" });
  assert((await themeState()).dark, "the picked theme survives a reload");
  await page.getByRole("button", { name: "Use the light theme" }).click();
  await page.waitForTimeout(200);
  assert((await themeState()).dark === false, "the light theme can be picked");

  await page.emulateMedia({ colorScheme: "dark" });
  await page.getByRole("button", { name: "Use the system theme" }).click();
  await page.waitForTimeout(250);
  assert((await themeState()).dark, "system mode follows a dark system preference");
  await page.emulateMedia({ colorScheme: "light" });
  await page.waitForTimeout(250);
  assert((await themeState()).dark === false, "system mode follows a light system preference");

  await page.setInputFiles('input[type="file"]', SAMPLE);
  await page.waitForSelector("#results", { timeout: 240_000 });
  await page.waitForTimeout(800);
  const title = await page.locator("#results h2").innerText();
  const cardCount = await page.locator("#results article").count();
  const leftHandCards = await page.getByText("L.H.", { exact: true }).count();
  assert(title.length > 0, `a score was read (${title})`);
  assert(cardCount > 40, `finger charts rendered (${cardCount} cards)`);
  assert(leftHandCards > 0, `both hands appear in the charts (${leftHandCards} left-hand cards)`);
  await page.locator("#results").screenshot({ path: path.join(ARTIFACTS, "e2e-charts.png") });

  await page.getByRole("button", { name: "Use the dark theme" }).click();
  await page.waitForTimeout(250);
  const darkCard = await page.locator("#results article").first().evaluate((element) => getComputedStyle(element).backgroundColor);
  assert(darkCard === "rgb(43, 26, 16)", "finger charts switch to their dark palette");
  await page.locator("#results").screenshot({ path: path.join(ARTIFACTS, "e2e-charts-dark.png") });

  await page.getByRole("tab", { name: "Sheet music" }).click();
  await page.waitForTimeout(700);
  const sheetBox = await page.locator(".sheet-render svg").first().boundingBox();
  assert(sheetBox !== null && sheetBox.height > 300, "the sheet music is drawn from the read notes");
  const sheetPaper = await page.locator(".sheet-render").first().evaluate((element) => getComputedStyle(element).backgroundColor);
  assert(sheetPaper === "rgb(255, 253, 248)", "sheet music stays on light paper in the dark theme");
  await page.locator("#results").screenshot({ path: path.join(ARTIFACTS, "e2e-sheet-dark.png") });

  await page.getByRole("tab", { name: "Side by side" }).click();
  await page.waitForTimeout(700);
  assert((await page.locator(".sheet-render svg").count()) > 1, "the side-by-side view pairs charts with sheet music");

  await page.getByRole("button", { name: "Export" }).click();
  await page.waitForTimeout(300);
  await page.getByText("Finger charts + sheet music").click();
  const pdfPromise = page.waitForEvent("download", { timeout: 300_000 });
  await page.getByRole("button", { name: /Export PDF/ }).click();
  await page.waitForSelector("[data-export-page]", { state: "attached", timeout: 10_000 });
  await page.waitForTimeout(800);
  const exportTheme = await page.evaluate(() => {
    const pageNode = document.querySelector("[data-export-page]");
    const card = pageNode?.querySelector("article");
    const sheet = pageNode?.querySelector(".sheet-render");
    return {
      page: pageNode ? getComputedStyle(pageNode).backgroundColor : null,
      card: card ? getComputedStyle(card).backgroundColor : null,
      sheet: sheet ? getComputedStyle(sheet).backgroundColor : null,
      color: pageNode ? getComputedStyle(pageNode).color : null,
    };
  });
  assert(exportTheme.page === "rgb(251, 248, 241)", "PDF pages stay on light paper in the dark theme");
  assert(exportTheme.card === "rgb(255, 247, 237)", "exported charts keep their light palette");
  assert(exportTheme.sheet === "rgb(255, 253, 248)", "exported sheet music stays on light paper");
  assert(exportTheme.color === "rgb(23, 21, 18)", "exported text stays dark for print");
  const pdf = await pdfPromise;
  const pdfPath = path.join(ARTIFACTS, "e2e-charts-and-sheet.pdf");
  await pdf.saveAs(pdfPath);
  const pdfBytes = fs.readFileSync(pdfPath);
  assert(pdfBytes.subarray(0, 5).toString() === "%PDF-", "PDF export downloads a PDF file");
  assert(pdfBytes.length > 50_000, `PDF export has real content (${Math.round(pdfBytes.length / 1024)} KB)`);
  await page.waitForTimeout(1600);

  await page.getByRole("button", { name: "Use the light theme" }).click();
  await page.waitForTimeout(150);

  await page.getByRole("button", { name: "Export" }).click();
  await page.waitForTimeout(300);
  await page.getByText("Finger charts only").click();
  await page.getByText("PNG", { exact: true }).click();
  const zipPromise = page.waitForEvent("download", { timeout: 300_000 });
  await page.getByRole("button", { name: /Export PNG/ }).click();
  const zip = await zipPromise;
  const zipPath = path.join(ARTIFACTS, "e2e-charts.zip");
  await zip.saveAs(zipPath);
  const zipEntries = unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
  const pngNames = Object.keys(zipEntries).filter((name) => name.endsWith(".png"));
  assert(pngNames.length > 1, `multi-page PNG export is bundled (${pngNames.length} pages)`);
  assert(Buffer.from(zipEntries[pngNames[0]]).subarray(0, 4).toString("hex") === "89504e47", "exported pages are PNG images");
  await page.waitForTimeout(1400);

  await page.getByRole("button", { name: "New sheet" }).click();
  const pasted = fs.readFileSync(SAMPLE).toString("base64");
  await page.evaluate(async (payload) => {
    const response = await fetch(`data:image/png;base64,${payload}`);
    const blob = await response.blob();
    const data = new DataTransfer();
    data.items.add(new File([blob], "pasted-sheet.png", { type: "image/png" }));
    window.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, pasted);
  await page.waitForSelector("#results", { timeout: 240_000 });
  assert((await page.locator("#results h2").innerText()).length > 0, "pasting an image starts the same reading flow");
  await page.waitForTimeout(600);

  const smallPath = path.join(ARTIFACTS, "e2e-small-input.png");
  await sharp(SAMPLE).extract({ left: 30, top: 160, width: 420, height: 320 }).resize({ width: 1680 }).png().toFile(smallPath);
  await page.getByRole("button", { name: "New sheet" }).click();
  await page.setInputFiles('input[type="file"]', smallPath);
  await page.waitForSelector("#results", { timeout: 240_000 });
  await page.waitForTimeout(700);
  const smallCards = await page.locator("#results article").count();
  await page.getByRole("button", { name: "Export" }).click();
  await page.waitForTimeout(300);
  await page.getByText("PNG", { exact: true }).click();
  const singlePromise = page.waitForEvent("download", { timeout: 240_000 });
  await page.getByRole("button", { name: /Export PNG/ }).click();
  const single = await singlePromise;
  const singlePath = path.join(ARTIFACTS, "e2e-one-page.png");
  await single.saveAs(singlePath);
  assert(single.suggestedFilename().endsWith(".png"), "a single-page PNG export downloads as one image");
  const metadata = await sharp(singlePath).metadata();
  assert((metadata.width ?? 0) >= 2000 && (metadata.height ?? 0) >= 1500, `PNG export is high resolution (${metadata.width}x${metadata.height})`);
  assert(smallCards > 0, `the short excerpt was read (${smallCards} cards)`);
  await page.waitForTimeout(1400);

  await page.getByRole("button", { name: "New sheet" }).click();
  await page.getByLabel("Link to a sheet music image or PDF").fill("https://example.com/");
  await page.getByRole("button", { name: "Read link" }).click();
  const alert = page.getByRole("alert");
  await alert.waitFor({ timeout: 60_000 });
  assert((await alert.innerText()).toLowerCase().includes("web page"), "a non-file link shows a clear error");

  const unexpectedErrors = consoleErrors.filter((message) => !message.includes("415 (Unsupported Media Type)"));
  assert(unexpectedErrors.length === 0, `no unexpected browser console errors${unexpectedErrors.length ? `: ${unexpectedErrors.join(" | ")}` : ""}`);
  console.log("\nAll end-to-end checks passed.");
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}

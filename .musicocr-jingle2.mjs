import { chromium } from "playwright";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
const start = Date.now();
await page.goto("https://pauldubois98.github.io/OpticalMusicRecognition/", { waitUntil: "networkidle", timeout: 120000 });
await page.locator('input[type="file"]').setInputFiles("/tmp/opencode/jingle.jpg");
let last = "";
for (let i = 0; i < 50; i++) {
  await page.waitForTimeout(6000);
  const body = await page.locator("body").innerText();
  const excerpt = body.slice(0, 300).replace(/\n+/g, " | ");
  if (excerpt !== last) { console.log(((Date.now()-start)/1000).toFixed(0)+"s", excerpt); last = excerpt; }
  if (/MusicXML|Download|Score/i.test(body) && body.length > 600 && i > 2) break;
}
console.log("elapsed", ((Date.now()-start)/1000).toFixed(0)+"s");
console.log("BODY:", (await page.locator("body").innerText()).slice(-1500));
console.log("links:", await page.locator("a").evaluateAll((as) => as.map((a) => [a.textContent?.trim(), a.getAttribute("href")]).filter(([t]) => t)));
console.log("errors:", errors.slice(0, 5));
await page.screenshot({ path: "/tmp/opencode/musicocr-jingle2.png", fullPage: true });
await browser.close();

import { chromium } from "playwright";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
const start = Date.now();
await page.goto("https://pauldubois98.github.io/OpticalMusicRecognition/", { waitUntil: "networkidle", timeout: 120000 });
await page.locator('input[type="file"]').setInputFiles("/tmp/opencode/jingle.jpg");
for (let i = 0; i < 60; i++) {
  await page.waitForTimeout(5000);
  const body = await page.locator("body").innerText();
  if (i % 3 === 0) console.log(((Date.now()-start)/1000).toFixed(0)+"s", body.slice(0, 200).replace(/\n/g, " | "));
  if (/MusicXML/i.test(body) && (await page.locator("a[download], button").count()) > 0) {
    const hasScore = /Score/i.test(body);
    if (hasScore && body.length > 500) break;
  }
  if (/error|failed/i.test(body) && body.length < 800) { console.log("possible error"); break; }
}
console.log("elapsed", ((Date.now()-start)/1000).toFixed(0)+"s");
console.log("body tail:", (await page.locator("body").innerText()).slice(-1200));
console.log("errors:", errors.length ? errors.slice(0,5) : "none");
await page.screenshot({ path: "/tmp/opencode/musicocr-jingle.png", fullPage: true });
await browser.close();

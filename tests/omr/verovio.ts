// Typeset the known score with Verovio (MusicXML import) and screenshot it.
// This is the "real engraver" path: normal beaming, spacing and glyphs.
import createVerovioModule from "verovio/wasm";
import { VerovioToolkit } from "verovio/esm";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { getBrowser } from "./harness";
import { specToMusicXml } from "./xml";
import type { ScoreSpec } from "./harness";

let toolkit: VerovioToolkit | null = null;

async function getToolkit(): Promise<VerovioToolkit> {
  if (toolkit) return toolkit;
  const module = await createVerovioModule();
  toolkit = new VerovioToolkit(module);
  toolkit.setOptions({
    scale: 140,
    pageWidth: 1400,
    pageHeight: 4000,
    adjustPageHeight: true,
    footer: "none",
    header: "none",
    breaks: "auto",
    spacingStaff: Number(process.env.VRV_SPACING ?? 16),
    font: process.env.VRV_FONT ?? "Gootville",
  });
  return toolkit;
}

export async function renderScoreImageVerovio(spec: ScoreSpec, outPath: string): Promise<string> {
  const vrv = await getToolkit();
  const loaded = vrv.loadData(specToMusicXml(spec));
  if (!loaded) throw new Error(`Verovio could not load ${spec.name}: ${vrv.getLog()}`);
  const pages = vrv.getPageCount();
  const svgs: string[] = [];
  for (let page = 1; page <= pages; page += 1) svgs.push(vrv.renderToSVG(page));

  const page = await (await getBrowser()).newPage({ viewport: { width: 800, height: 600 } });
  try {
    await page.setContent(
      `<!doctype html><html><head><meta charset="utf-8"><style>
        html,body{margin:0;padding:0;background:#fff}
        #sheet{background:#fff;width:max-content}
        .page{padding:24px 0}
        .page svg{display:block}
      </style></head><body><div id="sheet">${svgs
        .map((svg) => `<div class="page">${svg}</div>`)
        .join("")}</div></body></html>`,
      { waitUntil: "load" },
    );
    await page.waitForTimeout(200);
    // All pages go into one image, so a piece that paginates is not silently
    // cut in half while its later measures stay in the expected sequence.
    const target = page.locator("#sheet");
    const box = await target.boundingBox();
    if (!box) throw new Error("Verovio produced no page");
    mkdirSync(dirname(outPath), { recursive: true });
    await page.setViewportSize({ width: Math.ceil(box.width), height: Math.ceil(box.height) });
    await target.screenshot({ path: outPath });
    return outPath;
  } finally {
    await page.close();
  }
}

import { parseMusicXml } from "./musicxml";
import { renderPdfPages } from "./pdf";
import type { Score } from "./score";

export type SheetKind = "pdf" | "image";
export type OmrProgress = (progress: { stage: string; fraction: number; page?: number }) => void;

const MAX_PAGES = 12;

/** Sniff the first bytes so pasted blobs work without a filename. */
export function detectSheetKind(bytes: Uint8Array): SheetKind | null {
  if (bytes.length < 4) return null;
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return "pdf";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image";
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return "image";
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) return "image";
  if ((bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a) || (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00)) {
    return "image";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image";
  }
  return null;
}

type PageImage = { data: Uint8ClampedArray; width: number; height: number };
type Pending = {
  resolve: (musicXml: string) => void;
  reject: (error: Error) => void;
  onProgress?: OmrProgress;
};

let worker: Worker | null = null;
let nextRun = 0;
const pending = new Map<number, Pending>();

function ensureWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("../vendor/musicocr/worker.js", import.meta.url), { type: "module" });
  worker.onmessage = (event: MessageEvent) => {
    const data = event.data as {
      id?: number;
      type?: string;
      result?: { musicXml?: string };
      progress?: { stage: string; ratio: number };
      message?: string;
    };
    if (typeof data.id !== "number") return;
    const entry = pending.get(data.id);
    if (!entry) return;
    if (data.type === "progress" && data.progress) {
      entry.onProgress?.({ stage: data.progress.stage, fraction: data.progress.ratio });
      return;
    }
    pending.delete(data.id);
    if (data.type === "result" && data.result?.musicXml) entry.resolve(data.result.musicXml);
    else entry.reject(new Error(data.message || "The music reader failed."));
  };
  worker.onerror = (event) => {
    const error = new Error(event.message || "The music reader crashed.");
    for (const entry of pending.values()) entry.reject(error);
    pending.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

function recognizePage(image: PageImage, page: number, count: number, onProgress?: OmrProgress): Promise<string> {
  const active = ensureWorker();
  const id = ++nextRun;
  return new Promise<string>((resolve, reject) => {
    pending.set(id, { resolve, reject, onProgress });
    active.postMessage({ id, task: "recognize", image, page, count });
  });
}

function imageFromSource(source: CanvasImageSource, width: number, height: number): PageImage {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context is not available");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);
  return { data, width, height };
}

/**
 * Read PDFs and images entirely in the browser with MusicOCR's copista-2m
 * pipeline (ONNX Runtime Web). Returns MusicXML parsed into this app's score.
 */
export async function recognizeSheet(
  blob: Blob,
  name: string,
  kind: SheetKind,
  onProgress?: OmrProgress,
): Promise<Score> {
  const pages: PageImage[] = [];
  if (kind === "pdf") {
    onProgress?.({ stage: "Opening the PDF…", fraction: 0 });
    const canvases = (await renderPdfPages(await blob.arrayBuffer(), 2.5)).slice(0, MAX_PAGES);
    if (!canvases.length) throw new Error("That PDF has no pages to read.");
    for (const canvas of canvases) pages.push(imageFromSource(canvas, canvas.width, canvas.height));
  } else {
    onProgress?.({ stage: "Opening the image…", fraction: 0 });
    const bitmap = await createImageBitmap(blob);
    try {
      pages.push(imageFromSource(bitmap, bitmap.width, bitmap.height));
    } finally {
      bitmap.close();
    }
  }

  let musicXml = "";
  for (let index = 0; index < pages.length; index += 1) {
    musicXml = await recognizePage(pages[index], index, pages.length, (progress) => {
      const prefix = pages.length > 1 ? `Page ${index + 1}/${pages.length} · ` : "";
      onProgress?.({
        stage: `${prefix}${progress.stage}`,
        fraction: (index + progress.fraction) / pages.length,
        page: index,
      });
    });
  }
  if (!musicXml) throw new Error("No notes were found in that sheet music.");
  return parseMusicXml(new TextEncoder().encode(musicXml), name, kind);
}

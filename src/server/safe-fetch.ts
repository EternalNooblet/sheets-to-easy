import { lookup } from "node:dns/promises";
import { SheetError } from "./errors";

const PRIVATE_V4 = [
  /^0\./,
  /^10\./,
  /^127\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^192\.168\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,
  /^198\.1[89]\./,
  /^22[4-9]\./,
  /^23\d\./,
  /^24\d\./,
  /^255\./,
];

function isPrivateAddress(address: string): boolean {
  if (address.includes(":")) {
    const lower = address.toLowerCase();
    if (lower === "::1" || lower === "::" || lower.startsWith("fe80:") || lower.startsWith("fc") || lower.startsWith("fd")) {
      return true;
    }
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(lower);
    if (mapped) return isPrivateAddress(mapped[1]);
    return false;
  }
  return PRIVATE_V4.some((pattern) => pattern.test(address));
}

async function assertPublicHost(hostname: string): Promise<void> {
  const lower = hostname.toLowerCase();
  if (lower === "localhost" || lower.endsWith(".localhost") || lower.endsWith(".local") || lower.endsWith(".internal")) {
    throw new SheetError("That link points to a local address. Use a public image or PDF link.", 400);
  }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(lower) || lower.includes(":")) {
    if (isPrivateAddress(lower)) {
      throw new SheetError("That link points to a private address. Use a public image or PDF link.", 400);
    }
    return;
  }
  let addresses: Array<{ address: string }> = [];
  try {
    addresses = await lookup(lower, { all: true });
  } catch {
    throw new SheetError("We could not find that website. Check the link and try again.", 400);
  }
  if (!addresses.length || addresses.some((entry) => isPrivateAddress(entry.address))) {
    throw new SheetError("That link is not reachable publicly. Use a public image or PDF link.", 400);
  }
}

function fileNameFrom(url: URL, contentDisposition: string | null, contentType: string): string {
  const disposition = contentDisposition ?? "";
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  const plain = /filename="?([^";]+)"?/i.exec(disposition);
  let name = utf8 ? decodeURIComponent(utf8[1]) : plain ? plain[1] : "";
  if (!name) {
    name = decodeURIComponent(url.pathname.split("/").filter(Boolean).pop() ?? "");
  }
  name = name.replace(/[\\/:*?"<>|]+/g, "-").slice(0, 120);
  if (!name || !/\.[a-z0-9]{2,5}$/i.test(name)) {
    const ext = contentType.includes("pdf") ? "pdf" : "png";
    name = `${name || "sheet-music"}.${ext}`;
  }
  return name;
}

export async function fetchPublicUrl(
  input: string,
  maxBytes: number,
): Promise<{ buffer: Buffer; fileName: string; contentType: string }> {
  let current: URL;
  try {
    current = new URL(input.trim());
  } catch {
    throw new SheetError("That does not look like a web address. Paste a full link starting with http:// or https://.", 400);
  }

  for (let hop = 0; hop < 4; hop += 1) {
    if (current.protocol !== "http:" && current.protocol !== "https:") {
      throw new SheetError("Only http and https links are supported.", 400);
    }
    if (current.port && !["80", "443", "8080", "8443"].includes(current.port)) {
      throw new SheetError("That link uses an unusual port. Use a standard web link.", 400);
    }
    await assertPublicHost(current.hostname);

    let response: Response;
    try {
      response = await fetch(current, {
        redirect: "manual",
        signal: AbortSignal.timeout(25_000),
        headers: {
          "user-agent": "SheetsToEasy/1.0 (sheet music to piano charts)",
          accept: "application/pdf,image/*,*/*;q=0.8",
        },
      });
    } catch {
      throw new SheetError("We could not download that link. Check that it is a public, direct link.", 502);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        throw new SheetError("That link redirected without a destination. Use a direct link to the file.", 400);
      }
      current = new URL(location, current);
      continue;
    }

    if (!response.ok) {
      throw new SheetError(`That link returned an error (${response.status}). Use a direct link to an image or PDF.`, 502);
    }

    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.toLowerCase().includes("text/html")) {
      throw new SheetError("That link is a web page, not a file. Use a direct link that ends in .jpg, .png or .pdf.", 415);
    }

    const declared = Number(response.headers.get("content-length") ?? 0);
    if (declared > maxBytes) {
      throw new SheetError("That file is larger than 25 MB. Try a smaller file or one page at a time.", 413);
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length > maxBytes) {
      throw new SheetError("That file is larger than 25 MB. Try a smaller file or one page at a time.", 413);
    }
    if (!buffer.length) {
      throw new SheetError("That link returned an empty file.", 422);
    }

    return {
      buffer,
      fileName: fileNameFrom(current, response.headers.get("content-disposition"), contentType),
      contentType,
    };
  }

  throw new SheetError("That link redirected too many times. Use a direct link to the file.", 400);
}

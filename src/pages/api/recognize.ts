import type { APIRoute } from "astro";
import { recognizeFromBuffer, recognizeFromUrl, SheetError } from "../../server/omr";

export const prerender = false;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

export const POST: APIRoute = async ({ request }) => {
  try {
    const contentType = request.headers.get("content-type") ?? "";

    if (contentType.includes("application/json")) {
      const body = (await request.json().catch(() => null)) as { url?: unknown } | null;
      const url = typeof body?.url === "string" ? body.url.trim() : "";
      if (!url) {
        return json({ ok: false, error: "Paste a link to an image or a PDF first." }, 400);
      }
      const score = await recognizeFromUrl(url);
      return json({ ok: true, score });
    }

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      if (!(file instanceof File)) {
        return json({ ok: false, error: "Choose an image or PDF of sheet music first." }, 400);
      }
      const buffer = Buffer.from(await file.arrayBuffer());
      const score = await recognizeFromBuffer(buffer, file.name || "sheet-music");
      return json({ ok: true, score });
    }

    return json({ ok: false, error: "Send a file or a link to sheet music." }, 415);
  } catch (error) {
    if (error instanceof SheetError) {
      return json(
        {
          ok: false,
          error: error.message,
          ...(import.meta.env.DEV && error.detail ? { detail: error.detail } : {}),
        },
        error.status,
      );
    }
    console.error("[recognize]", error);
    return json({ ok: false, error: "Something went wrong while reading the sheet music. Please try again." }, 500);
  }
};

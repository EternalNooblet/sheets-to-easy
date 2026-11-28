// Everything that describes the site to browsers, crawlers and link previews
// lives here, so the document head, the Open Graph tags and the structured
// data cannot drift apart.
const site = import.meta.env.SITE;
const base = import.meta.env.BASE_URL;

export const SITE_NAME = "Sheets to Easy";
export const TAGLINE = "Sheet music to piano finger charts";
export const TITLE = `${SITE_NAME} — ${TAGLINE[0].toLowerCase()}${TAGLINE.slice(1)}`;
export const DESCRIPTION =
  "Upload or paste any sheet music. Get easy-to-read piano finger charts and export them as a PDF or images, with or without the sheet music.";
export const LOCALE = "en_US";
export const LANGUAGE = "en-US";

export const OG_IMAGE = {
  path: "og/og-image-1200x630.png",
  width: 1200,
  height: 630,
  type: "image/png",
  alt: "Sheet music in black ink on a white page, beside dark piano-roll finger charts for the right and left hands.",
} as const;

// Resolves a path from the site root (never from the domain root) so the
// GitHub Pages subpath is included. BASE_URL may lack a trailing slash, but the
// canonical page URL must be the directory that GitHub Pages actually serves.
const siteRoot = new URL(base.endsWith("/") ? base : `${base}/`, site);

export function absoluteUrl(path: string): string {
  return new URL(path.replace(/^\//, ""), siteRoot).toString();
}

export const CANONICAL_URL = siteRoot.toString();
export const OG_IMAGE_URL = absoluteUrl(OG_IMAGE.path);

export function appJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: SITE_NAME,
    url: CANONICAL_URL,
    description: DESCRIPTION,
    inLanguage: LANGUAGE,
    applicationCategory: "MultimediaApplication",
    applicationSubCategory: "Music education",
    operatingSystem: "Any",
    browserRequirements:
      "Requires JavaScript and WebAssembly; best in a current Chrome, Edge, Firefox or Safari.",
    isAccessibleForFree: true,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    license: `${__REPO_URL__}/blob/main/LICENSE`,
    codeRepository: __REPO_URL__,
    softwareVersion: __APP_VERSION__,
    featureList: [
      "PDF, photo and clipboard input",
      "On-device optical music recognition",
      "Right- and left-hand fingering",
      "PDF, PNG and MIDI export",
      "Sheet music redrawn beside the charts",
    ],
    screenshot: OG_IMAGE_URL,
  };
}

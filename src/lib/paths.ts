// Astro serves the app from a subpath on GitHub Pages (e.g. /sheets-to-easy/),
// so runtime asset and API URLs have to be built from BASE_URL instead of "/".
const base = import.meta.env.BASE_URL;

export function assetPath(path: string): string {
  return `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
}

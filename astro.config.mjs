import { readFileSync } from "node:fs";
import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";

// Everything in this app runs in the browser. The GitHub Pages build is served
// from the repository subpath, so site/base are only set for that build.
const onGitHubPages = process.env.GITHUB_PAGES === "true";
const owner = process.env.GITHUB_REPOSITORY_OWNER ?? "EternalNooblet";
const repoName = process.env.GITHUB_REPOSITORY?.split("/")[1] ?? "sheets-to-easy";
const base = repoName.endsWith(".github.io") ? "/" : `/${repoName}`;

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
const repoUrl = `https://github.com/${owner}/${repoName}`;

export default defineConfig({
  ...(onGitHubPages && {
    site: `https://${owner}.github.io`,
    base,
  }),
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
      __REPO_URL__: JSON.stringify(repoUrl),
    },
  },
  server: {
    host: true,
    port: 4321,
  },
  devToolbar: { enabled: false },
});

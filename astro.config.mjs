import { defineConfig } from "astro/config";
import node from "@astrojs/node";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";

// The app normally runs as a Node server (sheet music recognition needs
// Audiveris). GitHub Pages can only host static files, so the CI build sets
// GITHUB_PAGES=true to emit a static site under the repository subpath.
const onGitHubPages = process.env.GITHUB_PAGES === "true";
const owner = process.env.GITHUB_REPOSITORY_OWNER ?? "EternalNooblet";
const repoName = process.env.GITHUB_REPOSITORY?.split("/")[1] ?? "sheets-to-easy";
const base = repoName.endsWith(".github.io") ? "/" : `/${repoName}`;

export default defineConfig({
  ...(onGitHubPages && {
    site: `https://${owner}.github.io`,
    base,
  }),
  output: onGitHubPages ? "static" : "server",
  adapter: node({ mode: "standalone" }),
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
  },
  server: {
    host: true,
    port: 4321,
  },
  devToolbar: { enabled: false },
});

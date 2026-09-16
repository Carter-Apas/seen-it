import { build } from "esbuild";

await build({
  entryPoints: {
    background: "src/background/index.js",
    content: "src/content/index.js",
    popup: "src/popup/index.js",
  },
  outdir: "dist",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome105",
  loader: { ".css": "text" },
  legalComments: "none",
});

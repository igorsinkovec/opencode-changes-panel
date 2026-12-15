import { fileURLToPath } from "node:url"
import { defineConfig } from "vite"
import { gui } from "@opencode/plugin/gui/vite"

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  plugins: [gui()],
  resolve: {
    alias: [
      // Shiki's full grammar registry is one dynamic import per language; the plugin bundles a curated set instead.
      { find: /^shiki\/langs$/, replacement: here("./src/langs.ts") },
      // Both of these are reachable only through a tokenizer the plugin never selects, and each inlines megabytes.
      { find: /^@pierre\/highlights$/, replacement: here("./src/stub-highlights.ts") },
      { find: /^shiki\/engine\/oniguruma$/, replacement: here("./src/stub-oniguruma.ts") },
      { find: /^shiki\/wasm$/, replacement: here("./src/stub-oniguruma.ts") },
      // The panel uses Pierre's own themes, so Shiki's bundled theme files are dead weight.
      { find: /^@shikijs\/themes\/.*$/, replacement: here("./src/stub-theme.ts") },
    ],
  },
})

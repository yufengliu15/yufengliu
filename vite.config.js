import { cpSync } from "node:fs";
import { defineConfig } from "vite";
import { readPost } from "./scripts/read-post.mjs";

const OUT = "build";

export default defineConfig(({ command }) => {
  const pages = ["projects", "gallery", "blog"];
  return {
    build: { outDir: OUT, target: "es2022", chunkSizeWarningLimit: 800 },
    server: { port: 8000, strictPort: true }, // the local human check only accepts this address
    preview: { port: 8000, strictPort: true },
    plugins: [{
      name: "site",
      // import a .md file, get the post
      transform(code, id) {
        if (!id.endsWith(".md")) return;
        const post = readPost(code, id);
        const skip = command === "build" && post.draft;
        if (!skip) pages.push(`blog/${post.title}`);
        return { code: `export default ${JSON.stringify(skip ? null : post)}`, map: null, moduleType: "js" };
      },
      // GitHub Pages serves files, so every address needs its own copy of the page
      closeBundle() {
        if (command !== "build") return;
        for (const page of pages) cpSync(`${OUT}/index.html`, `${OUT}/${page}/index.html`);
        cpSync(`${OUT}/index.html`, `${OUT}/404.html`);
      },
    }],
  };
});

import { defineConfig } from "vite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
export default defineConfig({
  base: "./",
  plugins: [
    {
      name: "version-offline-shell",
      apply: "build",
      generateBundle(_options, bundle) {
        const source = readFileSync(
          new URL("./public/sw.js", import.meta.url),
          "utf8",
        );
        const fingerprint = createHash("sha256")
          .update(
            Object.keys(bundle).sort().join("|") +
              source +
              readFileSync(new URL("./index.html", import.meta.url), "utf8") +
              readFileSync(
                new URL("./public/manifest.webmanifest", import.meta.url),
                "utf8",
              ) +
              createHash("sha256")
                .update(
                  readFileSync(
                    new URL(
                      "./public/assets/lounge-cover.webp",
                      import.meta.url,
                    ),
                  ),
                )
                .digest("hex") +
              ["icon-192.png", "icon-512.png", "apple-touch-icon.png"]
                .map((name) =>
                  createHash("sha256")
                    .update(
                      readFileSync(
                        new URL(`./public/icons/${name}`, import.meta.url),
                      ),
                    )
                    .digest("hex"),
                )
                .join("|"),
          )
          .digest("hex")
          .slice(0, 12);
        this.emitFile({
          type: "asset",
          fileName: "sw.js",
          source: source.replace(
            "ardy-chat-web-shell-v1.0.0",
            `ardy-chat-web-shell-${fingerprint}`,
          ),
        });
      },
    },
  ],
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/node_modules\/(?:@firebase|firebase)\//.test(id))
            return "firebase";
          if (id.includes("node_modules/lucide/")) return "icons";
        },
      },
    },
  },
  server: { host: "0.0.0.0", port: 3000 },
});

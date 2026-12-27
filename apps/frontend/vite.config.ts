import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

export default defineConfig({
  // The backend only accepts this address, so another free port wouldn't do.
  // Not 3000: whatever else ran there may have left a service worker in the
  // browser, which answers with its own old copies of our files.
  server: { port: 3030, strictPort: true },
  resolve: { tsconfigPaths: true },
  plugins: [
    tanstackStart({ srcDirectory: "src" }),
    // Bundles the server with its dependencies and the static files into
    // .output. The preset is pinned because Nitro otherwise picks one from the
    // runtime or host that runs the build.
    nitro({ preset: "node-server" }),
    react(),
  ],
});

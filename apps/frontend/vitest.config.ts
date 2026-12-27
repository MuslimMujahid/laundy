import { defineConfig } from "vitest/config";

// Separate from vite.config.ts, whose Start and Nitro plugins build a server
// that tests don't need.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "jsdom",
    include: ["src/**/*.spec.{ts,tsx}"],
    // Vitest leaves stylesheets empty, but styles.spec.ts checks the colours.
    css: { include: [/globals\.css/] },
    setupFiles: ["./vitest.setup.ts"],
    env: { VITE_API_URL: "http://backend.test" },
  },
});

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": import.meta.dirname } },
  test: {
    environment: "node",
    include: ["**/*.test.ts", "**/*.test.tsx"],
    exclude: ["node_modules", ".next", "tests/e2e/**"],
    // Every DB test file boots its own PGlite (a WASM Postgres) and applies the migrations,
    // which is slow on a busy machine or a CI runner.
    hookTimeout: 90_000,
    testTimeout: 30_000,
  },
});

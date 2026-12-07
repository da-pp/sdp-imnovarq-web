import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    environment: "node",
    // Los e2e de Playwright (tests/*.spec.ts, T036) quedan fuera de Vitest.
    include: ["tests/unit/**/*.test.ts"],
  },
});

import { defineConfig, devices } from "@playwright/test";

// e2e de la web contra el backend real (T036). Requiere Postgres y Redis del
// backend levantados (`npm run db:levantar` en sdp-imnovarq-backend).
const BACKEND_DIR = process.env.BACKEND_DIR ?? "../sdp-imnovarq-backend";

export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  globalSetup: "./tests/e2e/preparar.ts",
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
    locale: "es-AR",
  },
  projects: [
    { name: "movil", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      command: "npm run start",
      cwd: BACKEND_DIR,
      url: "http://localhost:3001/api/v1/salud",
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      command: "npm run dev",
      url: "http://localhost:3000",
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
});

import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT || 3000);
const baseURL = `http://localhost:${port}`;

// End-to-end tests run against the local Supabase stack (`supabase start`) and
// its seed data. The dev server is started for you unless one is already up.
export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `yarn dev --port ${port}`,
    url: `${baseURL}/auth/login/password`,
    reuseExistingServer: true,
    timeout: 180_000,
  },
});

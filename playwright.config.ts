import { defineConfig } from "@playwright/test";

const PORT = 3100;
// Members tests use a throwaway PostgreSQL (same as the integration tests). Emails go to an outbox folder.
const db = process.env.TEST_DATABASE_URL;

export default defineConfig({
  testDir: "./tests/visual",
  globalSetup: "./tests/visual/global-setup.ts",
  snapshotPathTemplate: "{testDir}/__screenshots__/{arg}{ext}",
  fullyParallel: true,
  reporter: [["list"]],
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: "disabled" } },
  use: { baseURL: `http://localhost:${PORT}`, trace: "off" },
  projects: [
    { name: "site", testIgnore: /free-access\.spec\.ts/ },
    // Changes what is free for the whole site: runs alone, after everything else.
    { name: "free-access", testMatch: /free-access\.spec\.ts/, dependencies: ["site"] },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    // Breathing audio served from tiny silent fixtures (no real media in tests).
    env: {
      VIDEO_PROVIDER: "local",
      MEDIA_LOCAL_DIR: "tests/fixtures/media",
      EMAIL_OUTBOX_DIR: "tests/.outbox-e2e",
      APP_URL: `http://localhost:${PORT}`,
      ADMIN_EMAILS: "admin-e2e@prueba.test,admin-dos@prueba.test,admin-sesion@prueba.test",
      BRIEF_NOTICE_EMAILS: "ventas-e2e@prueba.test",
      ...(db ? { DATABASE_URL: db } : {}),
    },
    url: `http://localhost:${PORT}`,
    // Always start a fresh server: a stale one (other env vars) would give misleading results.
    reuseExistingServer: false,
    timeout: 60_000,
  },
});

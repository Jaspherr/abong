import { defineConfig, devices } from "@playwright/test"

const PORT = 4317
const RULES = /[\\/]rules[\\/]/
const SCENE = /hero-keys\.spec\.ts$/
// The 3D scene is only drawn with a graphics card, which a browser without a window doesn't use by itself.
const GPU = ["--enable-gpu", "--ignore-gpu-blocklist", ...(process.platform === "win32" ? ["--use-angle=d3d11"] : [])]

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  expect: { timeout: 8_000 },
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    // Uses the locally installed Chrome; run `npx playwright install chromium` to use the bundled browser instead.
    channel: process.env.PW_CHANNEL ?? "chrome",
  },
  projects: [
    // Date, availability and house-rule logic, tested directly without a page.
    { name: "rules", testMatch: RULES },
    { name: "desktop", testIgnore: [RULES, SCENE], use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", testIgnore: [RULES, SCENE], use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } } },
    // One at a time: they watch things move, and share one graphics card.
    {
      name: "scene",
      testMatch: SCENE,
      fullyParallel: false,
      workers: 1,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, launchOptions: { args: GPU } },
    },
  ],
  webServer: {
    // Tests run against the production build: closer to what ships and free of dev-compile latency.
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    timeout: 120_000,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
})

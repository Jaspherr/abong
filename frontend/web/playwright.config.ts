import { defineConfig, devices } from "@playwright/test"

const PORT = 4317
const RULES = /[\\/]rules[\\/]/
const SCENE = /(hero-keys|scroll-story)\.spec\.ts$/
// The landing page has a flat version and one with 3D, and its tests run on both.
const LANDING = /landing\.spec\.ts$/
// The 3D scene is only drawn with a graphics card. Not every browser without a window uses one, so it's always said.
const NO_GPU = { args: ["--disable-gpu"] }
const GPU = { args: ["--enable-gpu", "--ignore-gpu-blocklist", ...(process.platform === "win32" ? ["--use-angle=d3d11"] : [])] }
const DESKTOP = { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } }
const PHONE = { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } }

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
    { name: "desktop", testIgnore: [RULES, SCENE, LANDING], use: DESKTOP },
    { name: "mobile", testIgnore: [RULES, SCENE, LANDING], use: PHONE },
    { name: "flat", testMatch: LANDING, use: { ...DESKTOP, launchOptions: NO_GPU } },
    { name: "flat-phone", testMatch: LANDING, use: { ...PHONE, launchOptions: NO_GPU } },
    // One at a time: they watch things move, and share one graphics card.
    { name: "scene", testMatch: [SCENE, LANDING], fullyParallel: false, workers: 1, use: { ...DESKTOP, launchOptions: GPU } },
    { name: "scene-phone", testMatch: LANDING, fullyParallel: false, workers: 1, use: { ...PHONE, launchOptions: GPU } },
  ],
  webServer: {
    // Tests run against the production build: closer to what ships and free of dev-compile latency.
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    timeout: 120_000,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
})

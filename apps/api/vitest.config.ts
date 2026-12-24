import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globalSetup: "./test/global-setup.ts",
    fileParallelism: false,
    // The mobile app's scheme, as a deployment lists it.
    env: { TRUSTED_ORIGINS: "meditime://" },
    // Files share one database: a random order exposes a test that relies on another file's rows.
    sequence: { shuffle: { files: true } },
  },
});

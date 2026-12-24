import { defineConfig } from "vitest/config";

// The client is tested against the real API and database, not a copy of its answers.
export default defineConfig({
  test: { globalSetup: "../../apps/api/test/global-setup.ts", fileParallelism: false },
});

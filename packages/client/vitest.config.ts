import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const native = fileURLToPath(new URL("test/native.ts", import.meta.url));

// The client is tested against the real API and database, not a copy of its answers.
export default defineConfig({
  resolve: { alias: Object.fromEntries(["react-native", "expo-constants", "expo-linking", "expo-network"].map((name) => [name, native])) },
  test: {
    globalSetup: "../../apps/api/test/global-setup.ts",
    fileParallelism: false,
    env: { TRUSTED_ORIGINS: "meditime://" },
    // Transformed too, so that the aliases above apply to it.
    server: { deps: { inline: ["@better-auth/expo"] } },
  },
});

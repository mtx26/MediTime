import js from "@eslint/js";
import tseslint from "typescript-eslint";

// Only apps/api and packages/client are linted for now. The other packages,
// apps/web and apps/mobile with their rewrite (#267, #268): linting code about to be
// replaced would only produce noise.
export default tseslint.config(
  { ignores: ["**/node_modules/", "apps/web/", "apps/mobile/", "apps/backend/", "packages/!(client)/", "scripts/"] },
  {
    files: ["apps/api/**/*.ts", "packages/client/**/*.ts"],
    extends: [js.configs.recommended, tseslint.configs.recommendedTypeChecked],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      // Input validation rejects control characters on purpose.
      "no-control-regex": "off",
      // Callbacks typed as async by Hono and Better Auth do not always await.
      "@typescript-eslint/require-await": "off",
    },
  },
  {
    // Tests read JSON responses, which are `any`.
    files: ["apps/api/test/**"],
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
      "@typescript-eslint/no-unsafe-call": "off",
      "@typescript-eslint/no-unsafe-return": "off",
      "@typescript-eslint/no-unsafe-argument": "off",
    },
  },
);

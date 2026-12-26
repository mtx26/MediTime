import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/node_modules/", "apps/web/dist/", "apps/web/dist-pages/", "apps/web/src/components/ui/", "apps/mobile/*.js", "apps/mobile/scripts/", "apps/mobile/.expo/", "apps/backend/", "packages/!(client)/", "scripts/"] },
  {
    files: ["apps/api/**/*.ts", "apps/{web,mobile}/**/*.{ts,tsx}", "packages/client/**/*.ts"],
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
    files: ["apps/web/src/**/*.{ts,tsx}", "apps/mobile/{app,src}/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      // Its other rules prepare the code for React Compiler, which is not used here.
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
      // `onClick={() => navigate(…)}`: React ignores what a handler returns.
      "@typescript-eslint/no-misused-promises": ["error", { checksVoidReturn: { attributes: false, properties: false } }],
    },
  },
  {
    // How React Native names an image of the application.
    files: ["apps/mobile/**/*.tsx"],
    rules: { "@typescript-eslint/no-require-imports": ["error", { allow: ["\\.png$"] }] },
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

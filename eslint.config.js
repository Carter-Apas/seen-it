import carter from "@cartercree/eslint-config/configs/js.js";

export default [
  {
    ignores: [
      "dist/**",
      "node_modules/**",
      "test-results/**",
      "playwright-report/**",
    ],
  },
  ...carter,
  { languageOptions: { globals: { chrome: "readonly" } } },
];

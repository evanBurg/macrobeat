import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["dist/**", "dev-dist/**", "data/**", "android-tv/**", "node_modules/**"] },
  js.configs.recommended,
  {
    files: ["src/server/**/*.js", "scripts/**/*.mjs", "*.js"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: globals.node }
  },
  {
    files: ["src/client/**/*.{js,jsx}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } }
    },
    rules: { "no-unused-vars": "off", "no-prototype-builtins": "off", "no-dupe-keys": "warn" }
  }
];

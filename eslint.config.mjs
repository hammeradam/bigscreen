import babelParser from "@babel/eslint-parser";
import reactHooks from "eslint-plugin-react-hooks";
import query from "@tanstack/eslint-plugin-query";

const correctness = {
  "no-constant-condition": ["error", { checkLoops: false }],
  "no-dupe-args": "error",
  "no-duplicate-case": "error",
  "no-fallthrough": "error",
  "no-unreachable": "error",
  "no-unsafe-finally": "error",
  "use-isnan": "error",
  "valid-typeof": "error",
};
export default [
  {
    ignores: [
      "node_modules/**",
      "dist/**",
      "dist-phone/**",
      ".turbo/**",
      "artifacts/**",
      ".local/**",
      ".worktrees/**",
      ".superpowers/**",
      "native/**/bin/**",
      "native/**/obj/**",
      "native/**/res/app/**",
      "native/**/res/phone/**",
    ],
  },
  {
    files: [
      "src/**/*.{ts,tsx}",
      "tests/**/*.{ts,tsx}",
      "server/**/*.ts",
      "*.ts",
    ],
    languageOptions: {
      parser: babelParser,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: { plugins: ["@babel/plugin-syntax-typescript"] },
      },
    },
    plugins: { "react-hooks": reactHooks, "@tanstack/query": query },
    rules: {
      ...correctness,
      ...query.configs.recommended.rules,
    },
  },
  {
    files: [
      "scripts/**/*.mjs",
      "*.mjs",
      "native/CineSphere.Direct/res/provider-input.js",
    ],
    rules: correctness,
  },
  {
    files: ["**/*.tsx"],
    languageOptions: {
      parserOptions: {
        babelOptions: {
          plugins: [
            "@babel/plugin-syntax-jsx",
            ["@babel/plugin-syntax-typescript", { isTSX: true }],
          ],
        },
      },
    },
  },
  {
    files: ["src/**/*.{ts,tsx}", "tests/compatibility/**/*.tsx"],
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
    },
  },
];

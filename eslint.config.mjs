import babelParser from "@babel/eslint-parser";
import reactHooks from "eslint-plugin-react-hooks";
import query from "@tanstack/eslint-plugin-query";

export default [
  {
    ignores: [
      "node_modules/**",
      "dist/**",
      "dist-phone/**",
      ".turbo/**",
      "artifacts/**",
      ".local/**",
      ".superpowers/**",
      "native/**",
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
      ...query.configs.recommended.rules,
    },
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

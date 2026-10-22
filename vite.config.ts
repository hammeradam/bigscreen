import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
export default defineConfig({
  base: "./",
  plugins: [react()],
  server: { host: "127.0.0.1" },
  build: {
    target: "chrome76",
    modulePreload: false,
    cssTarget: "chrome76",
    rolldownOptions: { output: { format: "iife" } },
  },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});

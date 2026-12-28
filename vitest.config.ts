import { defineConfig } from "vitest/config";

// One file at a time: the export and clean-check suites both work on the real `content/`, and one
// dirties it while the other asserts it is clean.
export default defineConfig({ test: { include: ["src/**/*.test.ts"], fileParallelism: false } });

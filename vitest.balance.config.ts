import { defineConfig } from "vitest/config";

// The balance measurement, run by `npm run balance` and never as part of the tests.
export default defineConfig({ test: { include: ["tools/balance/*.balance.ts"] } });

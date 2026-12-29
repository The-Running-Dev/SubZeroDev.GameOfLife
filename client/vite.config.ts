import { defineConfig } from "vite";

// Relative base: the same build is served by a web host and by the Windows host's virtual host.
export default defineConfig({
  base: "./",
  server: { fs: { allow: [".."] } },
  build: { outDir: "dist", target: "es2022", sourcemap: false },
  test: { include: ["test/**/*.test.ts"] },
} as Parameters<typeof defineConfig>[0]);

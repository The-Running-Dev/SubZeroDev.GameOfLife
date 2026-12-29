/**
 * The storage suite as one script, to run inside a page that has no module loader for it. It is
 * evaluated through the debugging protocol, so the page's content policy stays on.
 */
import { fileURLToPath } from "node:url";
import { build } from "vite";

/** `call` is evaluated in the page, naming the bundle `suite`. */
export async function suiteScript(call: string): Promise<string> {
  const built = await build({
    configFile: false,
    logLevel: "silent",
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL("./suite-entry.ts", import.meta.url)), formats: ["iife"], name: "suite" },
    },
  });
  const output = (Array.isArray(built) ? built[0]! : built) as { output: { code: string }[] };
  return `(async () => { ${output.output[0]!.code}; return ${call}; })()`;
}

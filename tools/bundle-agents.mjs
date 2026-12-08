// Build the agent service as one Vercel function (Build Output API), so a normal Git deploy works:
// Vercel project settings: root directory = repo root, framework = Other, build command = node tools/bundle-agents.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

// esbuild comes with tsx, which the agents package already depends on.
const fromAgents = createRequire(resolve("agents/package.json"));
const esbuild = createRequire(fromAgents.resolve("tsx/package.json"))("esbuild");

const out = ".vercel/output";
const fn = `${out}/functions/index.func`;
mkdirSync(fn, { recursive: true });
await esbuild.build({
  entryPoints: ["agents/src/vercel.ts"],
  outfile: `${fn}/index.mjs`,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  // grammY checks signal.constructor.name === "AbortSignal"; without this the bundler renames it and every
  // Telegram call fails silently.
  keepNames: true,
  // Some dependencies are CommonJS and call require() at run time.
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  logLevel: "warning",
});

const json = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2));
json(`${fn}/package.json`, { type: "module" });
json(`${fn}/.vc-config.json`, { runtime: "nodejs22.x", handler: "index.mjs", launcherType: "Nodejs", shouldAddHelpers: false, maxDuration: 120 });
json(`${out}/config.json`, { version: 3, routes: [{ src: "/(.*)", dest: "/index" }] });
console.log("function ready in", fn);

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build as esbuild } from "esbuild";

// Produces the deployable Vercel output (Build Output API v3) for the whole app:
//   .vercel/output/static              the built Vite frontend
//   .vercel/output/functions/api.func  the Express API, bundled into a single file
//   .vercel/output/config.json         routing: /api/* -> the function, anything else -> the SPA
//
// Vercel's own TypeScript compiler can't build this workspace: it treats the API
// package as ES modules, which need a .js extension on every relative import, and
// the workspace packages ship as TypeScript sources. So the API is bundled here with
// esbuild and handed to Vercel as ready-to-run JavaScript.
//
// Run it after the frontend build; it copies artifacts/university-ms/dist/public.

const apiDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(apiDir, "../..");
const frontendDist = path.join(repoRoot, "artifacts/university-ms/dist/public");
const outputDir = path.join(repoRoot, ".vercel/output");
const functionDir = path.join(outputDir, "functions/api.func");

if (!existsSync(path.join(frontendDist, "index.html"))) {
  throw new Error(`No frontend build at ${frontendDist}. Build @workspace/university-ms first.`);
}

rmSync(outputDir, { recursive: true, force: true });
mkdirSync(functionDir, { recursive: true });

await esbuild({
  stdin: {
    // Vercel's Node launcher expects the Express app itself, a (req, res) handler, as the module's export.
    contents: 'const mod = require("./src/app.ts");\nmodule.exports = mod.default ?? mod;\n',
    resolveDir: apiDir,
    sourcefile: "vercel-entry.js",
    loader: "js",
  },
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  outfile: path.join(functionDir, "index.js"),
  // Optional add-ons the MongoDB driver only loads when they're configured (inside try/catch).
  external: [
    "*.node",
    "mongodb-client-encryption",
    "kerberos",
    "snappy",
    "@mongodb-js/zstd",
    "socks",
    "aws4",
    "gcp-metadata",
    "@aws-sdk/*",
  ],
  logLevel: "info",
});

writeFileSync(
  path.join(functionDir, ".vc-config.json"),
  JSON.stringify(
    {
      runtime: "nodejs22.x",
      handler: "index.js",
      launcherType: "Nodejs",
      // Express parses the request itself; Vercel's request helpers would only get in its way.
      shouldAddHelpers: false,
      maxDuration: 30,
      // Same AWS region as the Atlas cluster (ap-south-1, Mumbai).
      regions: ["bom1"],
    },
    null,
    2,
  ),
);

cpSync(frontendDist, path.join(outputDir, "static"), { recursive: true });

writeFileSync(
  path.join(outputDir, "config.json"),
  JSON.stringify(
    {
      version: 3,
      routes: [
        // Every API path goes to the one function; Express does the routing from the original URL.
        { src: "^/api/(.*)$", dest: "/api" },
        // Real files (assets, favicon, ...) are served as they are...
        { handle: "filesystem" },
        // ...and any other path is a client-side route of the single-page app.
        { src: "^/(.*)$", dest: "/index.html" },
      ],
    },
    null,
    2,
  ),
);

console.log(`Vercel output written to ${path.relative(repoRoot, outputDir)}`);

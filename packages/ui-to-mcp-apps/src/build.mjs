// ui-to-mcp-apps build: bundle an app entry (component + config) into ONE self-contained HTML file.
// POC uses esbuild directly; the real package would ship a Vite plugin.
import fs from "node:fs/promises";
import path from "node:path";

// Use the project's esbuild when installed; fall back to the workspace copy.
const { build } = await import("esbuild").catch(() => import("/opt/npm-tools/node_modules/esbuild/lib/main.js"));
const GLOBAL_MODULES = process.env.EXTRA_NODE_PATH ?? "/home/claude/.npm-global/lib/node_modules";

export async function buildMcpApp(entry, outFile, title = "MCP App") {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: "iife",
    minify: true,
    jsx: "automatic",
    loader: { ".css": "text" },
    nodePaths: [GLOBAL_MODULES],
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "warning",
  });
  const js = result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="color-scheme" content="light dark"><title>${title}</title>
<style>html,body{margin:0;background:transparent;font-family:var(--font-sans,system-ui,sans-serif)}</style></head>
<body><div id="root"></div><script>${js}</script></body></html>`;
  await fs.mkdir(path.dirname(outFile), { recursive: true });
  await fs.writeFile(outFile, html);
  return { bytes: Buffer.byteLength(html) };
}

if (process.argv[2]) {
  const [entry, out] = process.argv.slice(2);
  const { bytes } = await buildMcpApp(entry, out);
  console.log(`built ${out} (${(bytes / 1024).toFixed(1)} KB)`);
}

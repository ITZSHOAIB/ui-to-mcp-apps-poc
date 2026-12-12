# ui-to-mcp-apps — proof of concept

An unmodified React component (`example/components/ProductCard.tsx`) runs as an MCP App
through ~25 lines of config (`example/apps/product-card.app.tsx`).

- `packages/ui-to-mcp-apps/src/runtime.tsx` — wrapper: tool result -> props, callbacks -> app-only tool calls or `ui/message`, host theme -> CSS vars (+ shadcn aliases), height reporting.
- `packages/ui-to-mcp-apps/src/server.ts` — `defineUiApp()`: ui:// resource + model-visible tool + app-only action tools; tiny MCP HTTP server.
- `packages/ui-to-mcp-apps/src/build.mjs` — bundles a component into one self-contained HTML file (esbuild).
- `host/host.html` — test host standing in for Claude: sandboxed iframe, strict CSP, protocol handling, visibility enforcement.
- `test/e2e.mjs` — headless Chrome check (13 checks).

POC limits: the postMessage bridge and MCP server are hand-written (no package installs were possible),
so they are not checked against the official SDK or a real host. The real package should build on
`@modelcontextprotocol/ext-apps` (App class, registerAppTool/registerAppResource).

## Try it in Claude

1. `npm install && npm run build && npm start` (server on http://localhost:3001)
2. In a second terminal: `npm run tunnel`, then copy the `https://….trycloudflare.com` URL it prints.
3. In Claude: Settings > Connectors > Add custom connector, URL = `https://….trycloudflare.com/mcp` (paid plan needed).
4. New chat: "Use the shop connector to show product p1." Allow the app when asked.
5. Click **Add to cart** and **Compare similar**. The server terminal logs every request Claude makes.

Local check without Claude: open http://localhost:3001/host.

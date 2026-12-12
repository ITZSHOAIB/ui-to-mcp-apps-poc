# ui-to-mcp-apps — proof of concept (official SDK build)

An unmodified React component (`example/components/ProductCard.tsx`) runs as an MCP App
through ~25 lines of config (`example/apps/product-card.app.tsx`).

This branch is built on the official SDKs:
- View: `useApp` + `useHostStyles` from `@modelcontextprotocol/ext-apps/react`; actions use
  `app.callServerTool`, `app.updateModelContext`, `app.sendMessage`.
- Server: `McpServer` from `@modelcontextprotocol/server`, `registerAppTool` / `registerAppResource`
  from `@modelcontextprotocol/ext-apps/server`, stateless Streamable HTTP as in the official starter.
- Build: Vite + `vite-plugin-singlefile`.

Files:
- `packages/ui-to-mcp-apps/src/runtime.tsx` — `toMcpApp(Component, config)`
- `packages/ui-to-mcp-apps/src/server.ts` — `defineUiApp(server, def)`
- `example/` — component, app config, server

Run: `npm install && npm run build && npm start` → MCP endpoint at http://localhost:3001/mcp.

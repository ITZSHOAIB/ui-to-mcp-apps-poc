// ui-to-mcp-apps server side.
// defineUiApp() turns one bundled component into: a ui:// resource, a model-visible tool
// that opens it, and app-only tools for its actions.
// POC note: a tiny hand-written MCP server (JSON responses over HTTP) stands in for
// @modelcontextprotocol/sdk + registerAppTool/registerAppResource from ext-apps.
import http from "node:http";

export const RESOURCE_MIME_TYPE = "text/html;profile=mcp-app";

type ToolResult = {
  content: { type: "text"; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};
type Handler = (args: any) => Promise<ToolResult> | ToolResult;

type Tool = {
  name: string;
  title?: string;
  description: string;
  inputSchema: object;
  _meta?: { ui?: { resourceUri?: string; visibility?: ("model" | "app")[] } };
  handler: Handler;
};
type Resource = { uri: string; name: string; mimeType: string; text: string; _meta?: object };

export type UiAppDefinition = {
  /** Model-visible tool that opens the view. */
  tool: { name: string; title: string; description: string; inputSchema: object; handler: Handler };
  /** Bundled single-file HTML of the component. */
  html: string;
  /** App-only tools the view's callbacks call. Hidden from the model. */
  actions?: Record<string, { description: string; inputSchema: object; handler: Handler }>;
  /** CSP domains the view needs; empty = no network at all. */
  csp?: { connectDomains?: string[]; resourceDomains?: string[] };
};

export function createServer(info: { name: string; version: string }) {
  const tools: Tool[] = [];
  const resources: Resource[] = [];
  const log: { method: string; params: any }[] = [];

  function defineUiApp(def: UiAppDefinition) {
    const uri = `ui://${info.name}/${def.tool.name}.html`;
    resources.push({
      uri,
      name: def.tool.title,
      mimeType: RESOURCE_MIME_TYPE,
      text: def.html,
      _meta: { ui: { csp: def.csp ?? {}, prefersBorder: false } },
    });
    tools.push({
      ...def.tool,
      // `ui/resourceUri` is the older flat key some hosts still read
      _meta: { ui: { resourceUri: uri, visibility: ["model", "app"] }, "ui/resourceUri": uri } as any,
    });
    for (const [name, a] of Object.entries(def.actions ?? {})) {
      tools.push({ name, description: a.description, inputSchema: a.inputSchema, handler: a.handler, _meta: { ui: { visibility: ["app"] } } });
    }
  }

  async function handle(method: string, params: any) {
    log.push({ method, params });
    switch (method) {
      case "initialize":
        return {
          protocolVersion: params?.protocolVersion ?? "2025-06-18",
          serverInfo: info,
          capabilities: { tools: {}, resources: {}, extensions: { "io.modelcontextprotocol/ui": {} } },
        };
      case "tools/list":
        return { tools: tools.map(({ handler, ...t }) => t) };
      case "tools/call": {
        const t = tools.find((x) => x.name === params?.name);
        if (!t) throw { code: -32602, message: `Unknown tool ${params?.name}` };
        return await t.handler(params.arguments ?? {});
      }
      case "resources/list":
        return { resources: resources.map(({ text, ...r }) => r) };
      case "resources/read": {
        const r = resources.find((x) => x.uri === params?.uri);
        if (!r) throw { code: -32002, message: `Unknown resource ${params?.uri}` };
        return { contents: [{ uri: r.uri, mimeType: r.mimeType, text: r.text, _meta: r._meta }] };
      }
      case "ping":
        return {};
      case "prompts/list":
        return { prompts: [] };
      case "resources/templates/list":
        return { resourceTemplates: [] };
      default:
        throw { code: -32601, message: `Method not found: ${method}` };
    }
  }

  function listen(port: number, extra?: (req: http.IncomingMessage, res: http.ServerResponse) => boolean) {
    const server = http.createServer(async (req, res) => {
      if (extra?.(req, res)) return;
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Headers", "content-type, mcp-protocol-version, mcp-session-id");
      if (req.method === "OPTIONS") return res.writeHead(204).end();
      const url = (req.url ?? "").split("?")[0];
      if (url === "/mcp" && req.method !== "POST") return res.writeHead(405, { allow: "POST" }).end(); // no SSE stream in this POC
      if (req.method !== "POST" || url !== "/mcp") return res.writeHead(404).end();
      let body = "";
      for await (const chunk of req) body += chunk;
      const msg = JSON.parse(body);
      console.log("<-", msg.method ?? "(response)");
      if (msg.id == null) return res.writeHead(202).end(); // notification
      try {
        const result = await handle(msg.method, msg.params);
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result }));
      } catch (e: any) {
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, error: { code: e.code ?? -32603, message: e.message ?? String(e) } }));
      }
    });
    server.listen(port);
    return server;
  }

  return { defineUiApp, listen, log };
}

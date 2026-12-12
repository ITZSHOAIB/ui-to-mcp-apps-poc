// ui-to-mcp-apps server side, built on the official MCP Apps SDK.
// defineUiApp() turns one bundled component into: a ui:// resource, a model-visible
// tool that opens it, and app-only tools for its actions.
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import type { McpServer } from "@modelcontextprotocol/server";

type Handler = (args: any) => Promise<any> | any;

export type UiAppDefinition = {
  /** Model-visible tool that opens the view. inputSchema = a zod object. */
  tool: { name: string; title: string; description: string; inputSchema: any; handler: Handler };
  /** Returns the bundled single-file HTML of the component. */
  html: () => Promise<string> | string;
  /** App-only tools the view's callbacks call. Hidden from the model. */
  actions?: Record<string, { title?: string; description: string; inputSchema: any; handler: Handler }>;
  /** CSP domains the view needs; omitted = no network at all. */
  csp?: { connectDomains?: string[]; resourceDomains?: string[] };
};

export function defineUiApp(server: McpServer, def: UiAppDefinition) {
  const uri = `ui://${def.tool.name}/app.html`;

  registerAppResource(server, def.tool.title, uri, { mimeType: RESOURCE_MIME_TYPE }, async () => ({
    contents: [
      {
        uri,
        mimeType: RESOURCE_MIME_TYPE,
        text: await def.html(),
        _meta: { ui: { csp: def.csp ?? {}, prefersBorder: false } },
      },
    ],
  }));

  registerAppTool(
    server,
    def.tool.name,
    {
      title: def.tool.title,
      description: def.tool.description,
      inputSchema: def.tool.inputSchema,
      _meta: { ui: { resourceUri: uri } },
    },
    def.tool.handler as any,
  );

  for (const [name, action] of Object.entries(def.actions ?? {})) {
    registerAppTool(
      server,
      name,
      {
        title: action.title ?? name,
        description: action.description,
        inputSchema: action.inputSchema,
        _meta: { ui: { visibility: ["app"] } },
      },
      action.handler as any,
    );
  }
}

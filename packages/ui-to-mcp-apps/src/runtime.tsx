// ui-to-mcp-apps runtime (browser side), built on the official MCP Apps SDK.
// Wraps an unmodified React component so it runs as an MCP App view:
// tool results -> props, callbacks -> app-only tool calls / chat messages,
// host theme -> CSS variables (+ shadcn-style aliases).
import type { App } from "@modelcontextprotocol/ext-apps";
import { useApp, useHostStyles } from "@modelcontextprotocol/ext-apps/react";
import React, { useRef, useState, type ComponentType, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

type CallToolResult = Awaited<ReturnType<App["callServerTool"]>>;

type ActionConfig =
  | {
      kind?: "tool";
      /** App-only server tool to call. */
      tool: string;
      args?: (...callbackArgs: any[]) => Record<string, unknown>;
      /** Text for ui/update-model-context after the call. */
      notifyModel?: (result: CallToolResult, ...callbackArgs: any[]) => string;
    }
  | {
      kind: "message";
      /** Text for ui/message; the host asks the user before sending. */
      text: (...callbackArgs: any[]) => string;
    };

export type McpAppConfig<P> = {
  name: string;
  version?: string;
  /** Turn the tool result (and tool input) into the component's props. */
  props: (result: CallToolResult, input: Record<string, unknown>) => Partial<P>;
  /** Callback props mapped to tool calls or chat messages. */
  actions?: Record<string, ActionConfig>;
  /** Stand-in app shell: providers the component expects. */
  wrapper?: ComponentType<{ children: ReactNode }>;
  /** Shown until the first tool result arrives. */
  loading?: ReactNode;
};

// Theme bridge: the SDK writes host tokens (--color-*, --font-*, --border-radius-*)
// onto :root; these aliases expose them under shadcn-style names.
const THEME_BRIDGE_CSS = `
:root {
  --background: var(--color-background-primary, #fff);
  --foreground: var(--color-text-primary, #111);
  --muted: var(--color-background-secondary, #f5f5f5);
  --muted-foreground: var(--color-text-secondary, #666);
  --border: var(--color-border-primary, #ddd);
  --primary: var(--color-background-inverse, #111);
  --primary-foreground: var(--color-text-inverse, #fff);
  --radius: var(--border-radius-md, 8px);
}
html, body { margin: 0; background: transparent; font-family: var(--font-sans, system-ui, sans-serif); }
`;

export function toMcpApp<P extends object>(Component: ComponentType<P>, config: McpAppConfig<P>) {
  const style = document.createElement("style");
  style.textContent = THEME_BRIDGE_CSS;
  document.head.appendChild(style);

  function Host() {
    const input = useRef<Record<string, unknown>>({});
    const [props, setProps] = useState<Partial<P> | null>(null);

    // Official SDK: creates the App, registers handlers BEFORE connect, connects.
    const { app, error } = useApp({
      appInfo: { name: config.name, version: config.version ?? "0.0.1" },
      capabilities: {},
      onAppCreated: (app) => {
        app.ontoolinput = (params) => {
          input.current = (params.arguments ?? {}) as Record<string, unknown>;
        };
        app.ontoolresult = (result) => {
          setProps((prev) => ({ ...(prev ?? {}), ...config.props(result as CallToolResult, input.current) }));
        };
        app.onerror = console.error;
      },
    });

    // Official SDK: theme, style variables and fonts, re-applied on host context changes.
    useHostStyles(app, app?.getHostContext());

    if (error) return <div style={{ padding: 16 }}>Could not connect: {error.message}</div>;
    if (!app || !props) return <>{config.loading ?? null}</>;

    const callbacks: Record<string, (...a: any[]) => Promise<void>> = {};
    for (const [prop, action] of Object.entries(config.actions ?? {})) {
      callbacks[prop] = async (...args: any[]) => {
        if (action.kind === "message") {
          await app.sendMessage({ role: "user", content: [{ type: "text", text: action.text(...args) }] });
          return;
        }
        const result = await app.callServerTool({
          name: action.tool,
          arguments: action.args ? action.args(...args) : {},
        });
        // fresh data from the tool flows back into props, so the UI updates
        if (result.structuredContent) {
          setProps((prev) => ({ ...prev!, ...(result.structuredContent as Partial<P>) }));
        }
        if (action.notifyModel) {
          await app.updateModelContext({
            content: [{ type: "text", text: action.notifyModel(result, ...args) }],
          });
        }
      };
    }

    const element = <Component {...(props as P)} {...(callbacks as any)} />;
    const Wrapper = config.wrapper;
    return Wrapper ? <Wrapper>{element}</Wrapper> : element;
  }

  const el = document.getElementById("root") ?? document.body.appendChild(document.createElement("div"));
  createRoot(el).render(<Host />);
}

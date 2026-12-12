// ui-to-mcp-apps runtime (browser side).
// Wraps an unmodified React component so it runs as an MCP App view:
// tool results -> props, callbacks -> tool calls / chat messages, host theme -> CSS variables.
// POC note: the bridge is hand-written JSON-RPC over postMessage. The real package
// would sit on the official App class from @modelcontextprotocol/ext-apps.
import React, { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

type CallToolResult = {
  content?: { type: string; text?: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};

type ActionConfig =
  | {
      kind?: "tool";
      tool: string; // app-only server tool to call
      args?: (...callbackArgs: any[]) => Record<string, unknown>;
      notifyModel?: (result: CallToolResult, ...callbackArgs: any[]) => string; // -> ui/update-model-context
    }
  | {
      kind: "message"; // -> ui/message (host asks the user before sending)
      text: (...callbackArgs: any[]) => string;
    };

export type McpAppConfig<P> = {
  name: string;
  /** Turn the tool result (and input) into the component's props. */
  props: (result: CallToolResult, input: Record<string, unknown>) => Partial<P>;
  /** Callback props mapped to tool calls or chat messages. */
  actions?: Record<string, ActionConfig>;
  /** Stand-in app shell: providers the component expects. */
  wrapper?: ComponentType<{ children: ReactNode }>;
  /** Shown before the first tool result arrives. */
  loading?: ReactNode;
};

// ---------- minimal JSON-RPC bridge over postMessage ----------
class Bridge {
  private nextId = 1;
  private pending = new Map<number, { res: (v: any) => void; rej: (e: any) => void }>();
  private listeners: Record<string, ((params: any) => void)[]> = {};

  constructor() {
    window.addEventListener("message", (e) => {
      if (e.source !== window.parent) return;
      const m = e.data;
      if (!m || m.jsonrpc !== "2.0") return;
      if (m.id != null && ("result" in m || "error" in m)) {
        const p = this.pending.get(m.id);
        if (!p) return;
        this.pending.delete(m.id);
        m.error ? p.rej(m.error) : p.res(m.result);
        return;
      }
      if (m.method) {
        (this.listeners[m.method] ?? []).forEach((fn) => fn(m.params));
        if (m.id != null) this.send({ jsonrpc: "2.0", id: m.id, result: {} });
      }
    });
  }
  private send(msg: object) {
    window.parent.postMessage(msg, "*");
  }
  request<T = any>(method: string, params?: object): Promise<T> {
    const id = this.nextId++;
    this.send({ jsonrpc: "2.0", id, method, params });
    return new Promise((res, rej) => this.pending.set(id, { res, rej }));
  }
  notify(method: string, params?: object) {
    this.send({ jsonrpc: "2.0", method, params });
  }
  on(method: string, fn: (params: any) => void) {
    (this.listeners[method] ??= []).push(fn);
  }
}

// ---------- theme bridge: host tokens -> host vars + shadcn-style vars ----------
const SHADCN_MAP: Record<string, string> = {
  "--color-background-primary": "--background",
  "--color-text-primary": "--foreground",
  "--color-background-secondary": "--muted",
  "--color-text-secondary": "--muted-foreground",
  "--color-border-primary": "--border",
  "--color-background-inverse": "--primary",
  "--color-text-inverse": "--primary-foreground",
  "--border-radius-md": "--radius",
  "--font-sans": "--font-sans",
};

function applyHostContext(ctx: any) {
  const root = document.documentElement;
  if (ctx?.theme) {
    root.dataset.theme = ctx.theme;
    root.style.colorScheme = ctx.theme;
  }
  const vars: Record<string, string> = ctx?.styles?.variables ?? {};
  for (const [k, v] of Object.entries(vars)) {
    root.style.setProperty(k, v);
    const alias = SHADCN_MAP[k];
    if (alias) root.style.setProperty(alias, v);
  }
}

// ---------- the wrapper ----------
export function toMcpApp<P extends object>(Component: ComponentType<P>, config: McpAppConfig<P>) {
  const bridge = new Bridge();

  function Host() {
    const input = useRef<Record<string, unknown>>({});
    const [props, setProps] = useState<Partial<P> | null>(null);

    useEffect(() => {
      bridge.on("ui/notifications/tool-input", (p) => (input.current = p?.arguments ?? {}));
      bridge.on("ui/notifications/tool-result", (result: CallToolResult) =>
        setProps((prev) => ({ ...(prev ?? {}), ...config.props(result, input.current) }))
      );
      bridge.on("ui/notifications/host-context-changed", applyHostContext);

      (async () => {
        const res = await bridge.request("ui/initialize", {
          protocolVersion: "2026-01-26",
          appInfo: { name: config.name, version: "0.0.1" },
          appCapabilities: { availableDisplayModes: ["inline"] },
        });
        applyHostContext(res?.hostContext);
        bridge.notify("ui/notifications/initialized");
      })();

      // report our height so the host can size the frame
      const ro = new ResizeObserver(() =>
        bridge.notify("ui/notifications/size-changed", {
          width: document.documentElement.scrollWidth,
          height: document.documentElement.scrollHeight,
        })
      );
      ro.observe(document.body);
      return () => ro.disconnect();
    }, []);

    if (!props) return <>{config.loading ?? null}</>;

    // build callback props from the action config
    const callbacks: Record<string, (...a: any[]) => Promise<void>> = {};
    for (const [prop, action] of Object.entries(config.actions ?? {})) {
      callbacks[prop] = async (...args: any[]) => {
        if (action.kind === "message") {
          await bridge.request("ui/message", {
            role: "user",
            content: [{ type: "text", text: action.text(...args) }],
          });
          return;
        }
        const result: CallToolResult = await bridge.request("tools/call", {
          name: action.tool,
          arguments: action.args ? action.args(...args) : {},
        });
        // fresh data from the tool flows back into props, so the UI updates
        if (result?.structuredContent) setProps((prev) => ({ ...prev!, ...(result.structuredContent as Partial<P>) }));
        if (action.notifyModel) {
          await bridge.request("ui/update-model-context", {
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

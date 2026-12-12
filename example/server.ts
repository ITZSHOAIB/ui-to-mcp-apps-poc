// Example MCP server on the official SDKs: one UI app (product card) + one app-only action.
// HTTP setup follows the official basic-server-react starter (stateless Streamable HTTP).
import { createMcpExpressApp } from "@modelcontextprotocol/express";
import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node";
import { McpServer } from "@modelcontextprotocol/server";
import cors from "cors";
import type { Request, Response } from "express";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { defineUiApp } from "../packages/ui-to-mcp-apps/src/server";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

const products: Record<string, { id: string; name: string; price: number; description: string }> = {
  p1: { id: "p1", name: "Trail Runner 3", price: 129, description: "Lightweight trail shoe with a grippy outsole." },
};
const cart: string[] = []; // module-level: a new McpServer is created per request

function createServer(): McpServer {
  const server = new McpServer({ name: "shop", version: "0.0.2" });

  defineUiApp(server, {
    html: () => fs.readFile(path.join(ROOT, "dist/product-card.html"), "utf-8"),
    tool: {
      name: "show_product",
      title: "Show product",
      description: "Show a product card the user can add to their cart.",
      inputSchema: z.object({ productId: z.string() }),
      handler: async ({ productId }: { productId: string }) => {
        const product = products[productId] ?? products.p1;
        return {
          content: [{ type: "text", text: `${product.name}, $${product.price}. ${product.description}` }],
          structuredContent: { product, cartCount: cart.length },
        };
      },
    },
    actions: {
      add_to_cart: {
        title: "Add to cart",
        description: "Add a product to the cart.",
        inputSchema: z.object({ productId: z.string() }),
        handler: async ({ productId }: { productId: string }) => {
          cart.push(productId);
          return { content: [{ type: "text", text: `Added ${productId}` }], structuredContent: { cartCount: cart.length } };
        },
      },
    },
  });

  return server;
}

const port = parseInt(process.env.PORT ?? "3001", 10);
const app = createMcpExpressApp({ host: "0.0.0.0" });
app.use(cors());

app.get("/", (_req: Request, res: Response) => {
  res.type("text/plain").send("ui-to-mcp-apps POC (official SDK build). MCP endpoint: /mcp");
});

app.all("/mcp", async (req: Request, res: Response) => {
  const server = createServer();
  const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => {
    transport.close().catch(() => {});
    server.close().catch(() => {});
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error("MCP error:", error);
    if (!res.headersSent) {
      res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Internal server error" }, id: null });
    }
  }
});

app.listen(port, () => console.log(`MCP server listening on :${port}/mcp`));

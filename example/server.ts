// Example MCP server: one UI app (product card) + one app-only action (add_to_cart).
// Also serves the test host page on /host for the end-to-end check.
import fs from "node:fs";
import path from "node:path";
import { createServer } from "../packages/ui-to-mcp-apps/src/server";

const dir = path.dirname(new URL(import.meta.url).pathname);
const html = fs.readFileSync(path.join(dir, "dist/product-card.html"), "utf-8");

const products: Record<string, { id: string; name: string; price: number; description: string }> = {
  p1: { id: "p1", name: "Trail Runner 3", price: 129, description: "Lightweight trail shoe with a grippy outsole." },
};
let cart: string[] = [];

const mcp = createServer({ name: "shop", version: "0.0.1" });

mcp.defineUiApp({
  html,
  tool: {
    name: "show_product",
    title: "Show product",
    description: "Show a product card the user can add to their cart.",
    inputSchema: { type: "object", properties: { productId: { type: "string" } }, required: ["productId"] },
    handler: ({ productId }) => {
      const product = products[productId];
      return {
        content: [{ type: "text", text: `${product.name}, $${product.price}. ${product.description}` }],
        structuredContent: { product, cartCount: cart.length },
      };
    },
  },
  actions: {
    add_to_cart: {
      description: "Add a product to the cart.",
      inputSchema: { type: "object", properties: { productId: { type: "string" } }, required: ["productId"] },
      handler: ({ productId }) => {
        cart.push(productId);
        return { content: [{ type: "text", text: `Added ${productId}` }], structuredContent: { cartCount: cart.length } };
      },
    },
  },
});

const hostHtml = fs.readFileSync(path.join(dir, "../host/host.html"), "utf-8");
const port = Number(process.env.PORT ?? 3001);
mcp.listen(port, (req, res) => {
  if (req.url === "/" ) {
    res.writeHead(200, { "content-type": "text/plain" }).end("ui-to-mcp-apps POC. MCP endpoint: /mcp · test host: /host");
    return true;
  }
  if (req.url === "/host") {
    res.writeHead(200, { "content-type": "text/html" }).end(hostHtml);
    return true;
  }
  if (req.url === "/log") {
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ log: mcp.log, cart }));
    return true;
  }
  return false;
});
console.log(`MCP server on :${port}/mcp, test host on :${port}/host`);

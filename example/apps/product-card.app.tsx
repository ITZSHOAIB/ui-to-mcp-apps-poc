// The only MCP-specific code: a config that says how data and actions map.
// The component itself is imported untouched.
import { toMcpApp } from "../../packages/ui-to-mcp-apps/src/runtime";
import { ProductCard, type ProductCardProps } from "../components/ProductCard";

toMcpApp<ProductCardProps>(ProductCard, {
  name: "product-card",
  // data in: tool result -> props
  props: (result) => result.structuredContent as Partial<ProductCardProps>,
  // actions out: callbacks -> app-only tool / chat message
  actions: {
    onAddToCart: {
      tool: "add_to_cart",
      args: (p) => ({ productId: p.id }),
      notifyModel: (res, p) => `User added ${p.name} to the cart. Cart now has ${res.structuredContent?.cartCount} item(s).`,
    },
    onCompare: {
      kind: "message",
      text: (p) => `Compare ${p.name} with two similar products.`,
    },
  },
  loading: <div style={{ padding: 16, opacity: 0.6 }}>Loading…</div>,
});

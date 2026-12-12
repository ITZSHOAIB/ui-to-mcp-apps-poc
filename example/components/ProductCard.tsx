// A plain React component, written as it would be for any web app.
// No MCP imports, no knowledge of hosts or tools. Styled with shadcn-style CSS variables.
import React from "react";

export type Product = { id: string; name: string; price: number; description: string };

export type ProductCardProps = {
  product: Product;
  cartCount: number;
  onAddToCart: (product: Product) => void | Promise<void>;
  onCompare: (product: Product) => void | Promise<void>;
};

export function ProductCard({ product, cartCount, onAddToCart, onCompare }: ProductCardProps) {
  const [busy, setBusy] = React.useState(false);
  const add = async () => {
    setBusy(true);
    try {
      await onAddToCart(product);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div
      style={{
        border: "0.5px solid var(--border, #ddd)",
        borderRadius: "var(--radius, 8px)",
        padding: 16,
        color: "var(--foreground, #111)",
        background: "var(--background, #fff)",
        maxWidth: 420,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <h3 style={{ margin: 0, fontSize: 16 }} data-testid="name">{product.name}</h3>
        <span style={{ fontWeight: 600 }}>${product.price.toFixed(2)}</span>
      </div>
      <p style={{ color: "var(--muted-foreground, #666)", fontSize: 14, margin: "8px 0 12px" }}>{product.description}</p>
      <div style={{ fontSize: 13, marginBottom: 12 }} data-testid="cart">In cart: {cartCount}</div>
      <div style={{ display: "flex", gap: 8 }}>
        <button
          onClick={add}
          disabled={busy}
          data-testid="add"
          style={{
            background: "var(--primary, #111)",
            color: "var(--primary-foreground, #fff)",
            border: 0,
            borderRadius: "var(--radius, 8px)",
            padding: "8px 14px",
            cursor: "pointer",
          }}
        >
          {busy ? "Adding…" : "Add to cart"}
        </button>
        <button
          onClick={() => onCompare(product)}
          data-testid="compare"
          style={{
            background: "transparent",
            color: "var(--foreground, #111)",
            border: "0.5px solid var(--border, #ddd)",
            borderRadius: "var(--radius, 8px)",
            padding: "8px 14px",
            cursor: "pointer",
          }}
        >
          Compare similar
        </button>
      </div>
    </div>
  );
}

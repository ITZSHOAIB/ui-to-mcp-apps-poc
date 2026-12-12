// End-to-end check in headless Chrome against the test host.
import { chromium } from "/home/claude/.npm-global/lib/node_modules/playwright/index.mjs";

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);
};

const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 720, height: 560 } });
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));

await page.goto("http://localhost:3001/host");
await page.waitForFunction(() => window.__host?.ready);
const host = () => page.evaluate(() => window.__host);

check("model sees only show_product (add_to_cart is app-only)", JSON.stringify((await host()).modelTools) === '["show_product"]', JSON.stringify((await host()).modelTools));

const frame = page.frameLocator("iframe");
await frame.getByTestId("name").waitFor({ timeout: 5000 });
check("unmodified component renders from tool result", (await frame.getByTestId("name").textContent()) === "Trail Runner 3");
check("cart starts at 0", (await frame.getByTestId("cart").textContent()) === "In cart: 0");
const origin = await page.frames()[1].evaluate(() => location.origin);
check("view runs in sandboxed opaque origin", origin === "null", `origin=${origin}`);
check("view reported its height to host", (await host()).sizes.length > 0, `heights=${JSON.stringify((await host()).sizes)}`);
await page.screenshot({ path: "/home/claude/poc/out/1-rendered.png" });

await frame.getByTestId("add").click();
await page.waitForFunction(() => window.__host.calls.length === 1);
await frame.getByText("In cart: 1").waitFor({ timeout: 3000 });
const h = await host();
check("onAddToCart -> app-only tool call proxied to server", h.calls[0]?.name === "add_to_cart" && h.calls[0]?.arguments?.productId === "p1", JSON.stringify(h.calls[0]));
check("tool result flowed back into props (UI updated)", (await frame.getByTestId("cart").textContent()) === "In cart: 1");
await page.waitForFunction(() => window.__host.modelContext);
check("model context updated", /added Trail Runner 3/.test(JSON.stringify((await host()).modelContext)), JSON.stringify((await host()).modelContext?.content?.[0]?.text));
const serverLog = await (await fetch("http://localhost:3001/log")).json();
check("server actually ran add_to_cart", serverLog.cart.length === 1 && serverLog.cart[0] === "p1");

await frame.getByTestId("compare").click();
await page.waitForFunction(() => window.__host.messages.length === 1);
check("onCompare -> ui/message to chat", /Compare Trail Runner 3/.test(JSON.stringify((await host()).messages[0])));
await page.screenshot({ path: "/home/claude/poc/out/2-after-actions.png" });

// network must be blocked by CSP
const blocked = await page.frames()[1].evaluate(async () => {
  try { await fetch("https://example.com"); return false; } catch { return true; }
});
check("outside network blocked inside the view (CSP)", blocked);

await page.evaluate(() => window.__setTheme("dark"));
await page.waitForTimeout(200);
const bg = await page.frames()[1].evaluate(() => getComputedStyle(document.querySelector("#root > div")).backgroundColor);
check("theme bridge: host dark tokens reach shadcn vars", bg === "rgb(48, 48, 46)", `card bg=${bg}`);
await page.screenshot({ path: "/home/claude/poc/out/3-dark-theme.png" });

check("no console errors", errors.filter((e) => !/Content Security Policy|example\.com|Failed to fetch|status of 404/i.test(e)).length === 0, errors.join(" | "));

await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);

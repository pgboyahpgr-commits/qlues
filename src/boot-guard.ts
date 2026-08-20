// Registered before any other module evaluates, so even a module-scope
// failure surfaces as a visible diagnostic instead of a black screen.

let shown = false;
const crashBox = (title: string, detail: string) => {
  if (shown) return; // first failure is the root cause — keep it on screen
  shown = true;
  let el = document.getElementById("qlues-crash");
  if (!el) {
    el = document.createElement("div");
    el.id = "qlues-crash";
    el.style.cssText =
      "position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:#07090e;padding:24px;font-family:'JetBrains Mono',monospace;";
    document.body.appendChild(el);
  }
  el.innerHTML =
    '<div style="max-width:640px;width:100%;border:1px solid #2b3850;border-radius:14px;background:#10161f;padding:26px;color:#dce5f1;">' +
    '<div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;">' +
    '<span style="width:10px;height:10px;border-radius:99px;background:#f27080;box-shadow:0 0 12px #f27080;"></span>' +
    '<span style="font-family:\'Space Grotesk\',sans-serif;font-weight:700;letter-spacing:.12em;font-size:15px;">QLUES · STARTUP DIAGNOSTIC</span></div>' +
    '<div style="color:#f27080;font-size:13px;margin-bottom:10px;">' + title + "</div>" +
    '<pre style="white-space:pre-wrap;word-break:break-word;font-size:12px;line-height:1.6;color:#8fa1b9;background:#0b0f16;border:1px solid #1d2634;border-radius:10px;padding:14px;max-height:300px;overflow:auto;">' +
    detail.replace(/&/g, "&amp;").replace(/</g, "&lt;") +
    "</pre>" +
    '<button onclick="location.reload()" style="margin-top:16px;background:#35d0ba;color:#062a25;border:0;border-radius:9px;padding:10px 20px;font:600 13px \'Space Grotesk\',sans-serif;cursor:pointer;">Reload Qlues</button>' +
    "</div>";
};

// Noise that the sandboxed preview produces but the app already handles:
//  · Vite's HMR client cannot open its WebSocket through the preview proxy
//  · the WASM shell loads best-effort from a CDN (QSH fallback covers it)
const BENIGN =
  /unenv|not implemented yet|esm\.sh|jsdelivr|esm\.run|conch|wasm shell|websocket|@vite\/client|HMR|hot update|ResizeObserver loop/i;

window.addEventListener("error", (e) => {
  const detail = (e.error?.stack || e.message || "unknown") + "\n\nat " + (e.filename ?? "?") + ":" + (e.lineno ?? "?");
  if (BENIGN.test(detail)) { console.warn("[qlues] optional wasm shell skipped:", e.message); return; }
  crashBox("Uncaught error", detail);
});
window.addEventListener("unhandledrejection", (e) => {
  const detail = String((e.reason as Error)?.stack || e.reason || "unknown");
  if (BENIGN.test(detail)) { console.warn("[qlues] optional wasm shell skipped:", detail.slice(0, 180)); return; }
  crashBox("Unhandled promise rejection", detail);
});

export {};

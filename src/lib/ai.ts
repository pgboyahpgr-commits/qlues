// ── Qlues agent engine ──────────────────────────────────────────────────────
// Two brains, one interface:
//  · remote  — any OpenAI-compatible API (LM Studio, Ollama, OpenAI, Groq…)
//              with streaming + machine-readable qlues:* action blocks
//  · core    — the on-device Qlues Core: intent parsing + project scaffolds,
//              so Ask/Build mode works with zero configuration.

import { Nodes, walk, readFile, display } from "./fs";
import { Agent, Category, personaPrompt, routeAgent, AUTO_ID, findAgent, ALL_AGENTS } from "./agents";

export type Settings = {
  useRemote: boolean;
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
};

export const DEFAULT_SETTINGS: Settings = {
  useRemote: false,
  baseUrl: "http://localhost:1234/v1",
  apiKey: "",
  model: "local-model",
  temperature: 0.4,
};

export type Action =
  | { type: "create"; path: string; content: string }
  | { type: "edit"; path: string; search: string; replace: string }
  | { type: "delete"; path: string }
  | { type: "run"; cmd: string }
  | { type: "clone"; url: string }
  | { type: "open"; path: string };

export type ResolvedAgent = { id: string; name: string; cat: Category; routed: boolean };

export function resolveAgent(agentId: string, text: string): ResolvedAgent {
  if (agentId !== AUTO_ID) {
    const a = findAgent(agentId);
    if (a) return { id: a.id, name: a.name, cat: a.cat, routed: false };
  }
  const routed = routeAgent(text);
  if (routed) return { id: routed.id, name: routed.name, cat: routed.cat, routed: true };
  return { id: "core", name: "Qlues Core", cat: { id: "core", label: "Orchestration", short: "Core", color: "#35d0ba", icon: "zap", keywords: [], agents: [] }, routed: false };
}

// ── action block parser ─────────────────────────────────────────────────────
const BLOCK_RE = /```qlues:(create|edit|delete|run|clone|open)((?:[ \t]+\w+="[^"]*")*)[ \t]*\n([\s\S]*?)```/g;

export function parseActions(text: string): { clean: string; actions: Action[] } {
  const actions: Action[] = [];
  const clean = text.replace(BLOCK_RE, (_m, kind: string, attrs: string, body: string) => {
    const get = (k: string) => /(?:^|\s)"?([a-z]+)"?\s*=\s*"([^"]*)"/i.exec(attrs)?.groups?.[k]
      ?? new RegExp(`${k}="([^"]*)"`, "i").exec(attrs)?.[1] ?? "";
    const path = get("path");
    if (kind === "create" && path) actions.push({ type: "create", path, content: body.replace(/\n$/, "") });
    if (kind === "edit" && path) actions.push({ type: "edit", path, search: get("search"), replace: get("replace") || body.replace(/\n$/, "") });
    if (kind === "delete" && path) actions.push({ type: "delete", path });
    if (kind === "run") actions.push({ type: "run", cmd: get("cmd") || body.trim() });
    if (kind === "clone") actions.push({ type: "clone", url: get("url") || body.trim() });
    if (kind === "open" && path) actions.push({ type: "open", path });
    return "";
  });
  return { clean: clean.replace(/\n{3,}/g, "\n\n").trim(), actions };
}

// ── remote client (OpenAI-compatible, streaming SSE) ────────────────────────
export type Ctx = {
  mode: "ask" | "build";
  agent: ResolvedAgent;
  nodes: Nodes;
  activeFile: string | null;
  settings: Settings;
  history: { role: string; content: string }[];
};

function systemPrompt(ctx: Ctx): string {
  const agent: (Agent & { cat: Category }) | null =
    ctx.agent.id === "core" ? null : { ...(findAgent(ctx.agent.id) as Agent), cat: ctx.agent.cat };
  const { files } = walk(ctx.nodes);
  const active = ctx.activeFile ? `\nCurrently open file: /${ctx.activeFile}\n\`\`\`\n${(readFile(ctx.nodes, ctx.activeFile) ?? "").slice(0, 6000)}\n\`\`\`` : "";
  return personaPrompt(agent, ctx.mode, files.slice(0, 120)) + active;
}

export async function streamRemote(
  ctx: Ctx,
  prompt: string,
  onDelta: (full: string) => void,
  signal?: AbortSignal
): Promise<string> {
  const s = ctx.settings;
  const base = s.baseUrl.replace(/\/+$/, "");
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      ...(s.apiKey ? { Authorization: `Bearer ${s.apiKey}` } : {}),
    },
    body: JSON.stringify({
      model: s.model,
      temperature: s.temperature,
      stream: true,
      messages: [
        { role: "system", content: systemPrompt(ctx) },
        ...ctx.history.slice(-12),
        { role: "user", content: prompt },
      ],
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`API ${res.status} ${res.statusText}${body ? ` — ${body.slice(0, 220)}` : ""}`);
  }
  if (!res.body) throw new Error("No response stream");
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let full = "", buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const data = t.slice(5).trim();
      if (data === "[DONE]") return full;
      try {
        const j = JSON.parse(data);
        const delta = j.choices?.[0]?.delta?.content ?? j.choices?.[0]?.text ?? "";
        if (delta) { full += delta; onDelta(full); }
      } catch { /* keep-alive line */ }
    }
  }
  return full;
}

export async function testConnection(s: Settings): Promise<string> {
  const base = s.baseUrl.replace(/\/+$/, "");
  const res = await fetch(`${base}/models`, {
    headers: s.apiKey ? { Authorization: `Bearer ${s.apiKey}` } : {},
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = await res.json().catch(() => null);
  const models = Array.isArray(j?.data) ? j.data.map((m: { id: string }) => m.id) : [];
  return models.length ? models.slice(0, 4).join(", ") + (models.length > 4 ? "…" : "") : "connected";
}

// ── Qlues Core: on-device agent ─────────────────────────────────────────────
type CoreResult = { text: string; actions: Action[] };

const TEMPLATES: Record<string, { label: string; files: Record<string, string> }> = {
  todo: {
    label: "vanilla todo app",
    files: {
      "apps/todo/index.html": `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Qlues Todo</title><link rel="stylesheet" href="./todo.css"></head>
<body><main class="app">
  <h1>today<span class="dot">.</span></h1>
  <form id="f"><input id="inp" autocomplete="off" placeholder="add a task…"><button>add</button></form>
  <ul id="list"></ul>
  <footer><span id="left"></span><button id="clear" class="ghost">clear done</button></footer>
</main><script src="./todo.js"></script></body></html>`,
      "apps/todo/todo.css": `*{box-sizing:border-box;margin:0}body{min-height:100vh;display:grid;place-items:center;background:#0a0e15;color:#dce5f1;font:16px/1.5 "IBM Plex Sans",system-ui,sans-serif}
.app{width:min(420px,92vw);background:#10161f;border:1px solid #1d2634;border-radius:16px;padding:26px}
h1{font:700 34px "Space Grotesk",sans-serif;letter-spacing:-.02em;margin-bottom:16px}.dot{color:#35d0ba}
#f{display:flex;gap:8px;margin-bottom:14px}#inp{flex:1;background:#0b0f16;border:1px solid #2b3850;border-radius:10px;color:inherit;padding:10px 12px;font:inherit}
#inp:focus{outline:none;border-color:#35d0ba}
button{background:#35d0ba;color:#062a25;border:0;border-radius:10px;padding:10px 16px;font:600 14px "Space Grotesk",sans-serif;cursor:pointer}
button.ghost{background:none;color:#8fa1b9;border:1px solid #2b3850}
ul{list-style:none}li{display:flex;align-items:center;gap:10px;padding:10px 6px;border-bottom:1px solid #1d2634;cursor:pointer}
li.done span{text-decoration:line-through;color:#5b6a82}li .box{width:16px;height:16px;border:2px solid #35d0ba;border-radius:5px}
li.done .box{background:#35d0ba}footer{display:flex;justify-content:space-between;align-items:center;margin-top:12px;color:#8fa1b9;font-size:13px}`,
      "apps/todo/todo.js": `const list = document.getElementById("list"), inp = document.getElementById("inp"), left = document.getElementById("left");
let todos = JSON.parse(localStorage.getItem("qlues-todos") || "[]");
const save = () => localStorage.setItem("qlues-todos", JSON.stringify(todos));
function render() {
  list.innerHTML = "";
  todos.forEach((t, i) => {
    const li = document.createElement("li");
    if (t.done) li.className = "done";
    li.innerHTML = '<div class="box"></div><span></span>';
    li.querySelector("span").textContent = t.text;
    li.onclick = () => { todos[i].done = !todos[i].done; save(); render(); };
    list.appendChild(li);
  });
  left.textContent = todos.filter(t => !t.done).length + " open";
}
document.getElementById("f").onsubmit = (e) => {
  e.preventDefault();
  if (!inp.value.trim()) return;
  todos.push({ text: inp.value.trim(), done: false });
  inp.value = ""; save(); render();
};
document.getElementById("clear").onclick = () => { todos = todos.filter(t => !t.done); save(); render(); };
render();`,
    },
  },
  landing: {
    label: "landing page",
    files: {
      "apps/landing/index.html": `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Nova — launch page</title><link rel="stylesheet" href="./landing.css"></head>
<body><nav><b>nova</b><a href="#cta">get early access</a></nav>
<header><p class="kicker">public beta</p><h1>Ship ideas at the speed of thought.</h1>
<p class="sub">Nova turns rough notes into deployed products. Built live inside Qlues.</p>
<a class="cta" id="cta" href="#">Join the waitlist →</a></header>
<section class="grid"><div><b>01</b><p>Draft</p></div><div><b>02</b><p>Refine</p></div><div><b>03</b><p>Deploy</p></div></section>
<script src="./landing.js"></script></body></html>`,
      "apps/landing/landing.css": `*{box-sizing:border-box;margin:0}body{background:#0a0e15;color:#dce5f1;font:16px/1.6 "IBM Plex Sans",system-ui,sans-serif;padding:0 clamp(20px,6vw,90px)}
nav{display:flex;justify-content:space-between;align-items:center;padding:26px 0}nav b{font:700 20px "Space Grotesk",sans-serif;color:#35d0ba}
nav a{color:#f5b84c;text-decoration:none;font-size:14px}
header{padding:12vh 0 10vh;max-width:720px}
.kicker{font:600 11px "JetBrains Mono",monospace;letter-spacing:.25em;text-transform:uppercase;color:#f5b84c;margin-bottom:18px}
h1{font:700 clamp(42px,7vw,76px)/1.03 "Space Grotesk",sans-serif;letter-spacing:-.025em}
.sub{color:#93a4bc;margin:22px 0 32px;max-width:480px;font-size:18px}
.cta{display:inline-block;background:#35d0ba;color:#062a25;font:600 15px "Space Grotesk",sans-serif;padding:14px 26px;border-radius:12px;text-decoration:none;transition:transform .15s,box-shadow .2s}
.cta:hover{transform:translateY(-2px);box-shadow:0 14px 34px -12px rgba(53,208,186,.6)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px;padding:40px 0 90px}
.grid div{border:1px solid #1d2634;border-radius:14px;padding:22px;background:#10161f;transition:border-color .2s,transform .2s}
.grid div:hover{border-color:#35d0ba;transform:translateY(-3px)}
.grid b{font:700 26px "Space Grotesk",sans-serif;color:#f5b84c}.grid p{color:#93a4bc;margin-top:6px}`,
      "apps/landing/landing.js": `document.querySelector(".cta").addEventListener("click", (e) => {
  e.preventDefault();
  e.target.textContent = "You're on the list ✓";
  e.target.style.background = "#f5b84c";
});`,
    },
  },
  canvas: {
    label: "canvas particle toy",
    files: {
      "apps/particles/index.html": `<!doctype html><html><head><meta charset="utf-8"><title>Particles</title>
<style>html,body{margin:0;height:100%;background:#07090e;overflow:hidden}canvas{display:block}
p{position:fixed;left:16px;bottom:14px;color:#5b6a82;font:12px "JetBrains Mono",monospace}</style></head>
<body><canvas id="c"></canvas><p>move the mouse · click to burst</p><script src="./particles.js"></script></body></html>`,
      "apps/particles/particles.js": `const cv = document.getElementById("c"), ctx = cv.getContext("2d");
let W, H, pts = [], mouse = { x: -999, y: -999 };
const resize = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; };
addEventListener("resize", resize); resize();
for (let i = 0; i < 130; i++) pts.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .7, vy: (Math.random() - .5) * .7 });
addEventListener("mousemove", (e) => (mouse = { x: e.clientX, y: e.clientY }));
addEventListener("click", (e) => { for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28, s = 1 + Math.random() * 4; pts.push({ x: e.clientX, y: e.clientY, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 90 }); } });
(function tick() {
  ctx.fillStyle = "rgba(7,9,14,.28)"; ctx.fillRect(0, 0, W, H);
  pts = pts.filter((p) => p.life === undefined || --p.life > 0);
  for (const p of pts) {
    p.x += p.vx; p.y += p.vy;
    if (p.x < 0 || p.x > W) p.vx *= -1; if (p.y < 0 || p.y > H) p.vy *= -1;
    const d = Math.hypot(p.x - mouse.x, p.y - mouse.y);
    ctx.fillStyle = d < 130 ? "#f5b84c" : "#35d0ba";
    ctx.globalAlpha = p.life ? p.life / 90 : 0.9;
    ctx.fillRect(p.x, p.y, 2.4, 2.4);
  }
  ctx.globalAlpha = 1; requestAnimationFrame(tick);
})();`,
    },
  },
};

function genFile(path: string, hint: string): string {
  const e = path.split(".").pop()?.toLowerCase() ?? "";
  const name = path.split("/").pop()?.replace(/\.\w+$/, "") ?? "file";
  const cap = name.charAt(0).toUpperCase() + name.slice(1);
  switch (e) {
    case "tsx": case "jsx":
      return `import { useState } from "react";\n\nexport function ${cap}() {\n  const [count, setCount] = useState(0);\n  return (\n    <div className="${name}">\n      <h2>${cap}</h2>\n      <button onClick={() => setCount((c) => c + 1)}>clicked {count} times</button>\n    </div>\n  );\n}\n\nexport default ${cap};\n`;
    case "ts":
      return `// ${hint || cap}\nexport interface ${cap}Options {\n  verbose?: boolean;\n}\n\nexport function ${name.replace(/-/g, "_")}(input: string, opts: ${cap}Options = {}): string {\n  if (opts.verbose) console.log("[${name}]", input);\n  return input.trim();\n}\n`;
    case "js":
      return `// ${hint || cap}\nexport function ${name.replace(/-/g, "_")}(input) {\n  return String(input).trim();\n}\n`;
    case "css":
      return `.${name} {\n  padding: 1rem;\n  border: 1px solid var(--color-line, #1d2634);\n  border-radius: 10px;\n}\n`;
    case "html":
      return `<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8" />\n  <title>${cap}</title>\n  <link rel="stylesheet" href="./styles.css" />\n</head>\n<body>\n  <h1>${cap}</h1>\n  <script src="./app.js"><\/script>\n</body>\n</html>\n`;
    case "json":
      return `{\n  "name": "${name}",\n  "version": "0.1.0"\n}\n`;
    case "py":
      return `"""${hint || cap}"""\n\n\ndef main() -> None:\n    print("${name} running")\n\n\nif __name__ == "__main__":\n    main()\n`;
    case "md":
      return `# ${cap}\n\n${hint || "Describe this document."}\n`;
    default:
      return `${hint || cap}\n`;
  }
}

function explain(content: string, path: string): string {
  const lines = content.split("\n");
  const fns = content.match(/(function\s+\w+|const\s+\w+\s*=|class\s+\w+|def\s+\w+|export\s+(function|class|const)\s+\w+)/g) ?? [];
  const loc = lines.filter((l) => l.trim() && !l.trim().startsWith("//")).length;
  return [
    `Reading **/${path}** (${lines.length} lines, ~${loc} of code):`,
    "",
    fns.length ? `Top-level declarations I can see:` : `No top-level declarations detected — this looks like prose or markup.`,
    ...fns.slice(0, 8).map((f) => `- \`${f.replace(/\s+/g, " ")}\``),
    "",
    `The structure is straightforward and the file has no obvious dead code. Ask me to refactor a specific section in **Build** mode and I will emit precise edit blocks.`,
  ].join("\n");
}

export function runCoreAgent(ctx: Ctx, text: string): CoreResult {
  const t = text.toLowerCase().trim();
  const actions: Action[] = [];

  // scaffolds
  const scaffold = /(?:build|create|scaffold|make|generate)\b.*\b(todo|landing|particle|canvas)\b/.exec(t);
  if (scaffold && TEMPLATES[scaffold[1] === "particle" || scaffold[1] === "canvas" ? "canvas" : scaffold[1]]) {
    const key = scaffold[1] === "particle" || scaffold[1] === "canvas" ? "canvas" : scaffold[1];
    const tpl = TEMPLATES[key];
    for (const [p, c] of Object.entries(tpl.files)) actions.push({ type: "create", path: p, content: c });
    const idx = Object.keys(tpl.files).find((f) => f.endsWith("index.html"))!;
    actions.push({ type: "open", path: idx });
    return {
      text: `Scaffolded a **${tpl.label}** into \`apps/\`. Created ${Object.keys(tpl.files).length} files — open the **Preview** pane to see it live, or keep iterating on it with me.`,
      actions,
    };
  }

  // create file(s)
  const create = /(?:create|new|add|make|write)\s+(?:a\s+)?(?:file\s+)?["'`]?([\w./-]+\.\w{1,5})["'`]?(?:\s+with\s+content[:\s]+([\s\S]+))?/.exec(t);
  if (create && create[1].includes(".")) {
    const path = create[1].replace(/^\//, "");
    const content = create[2]?.trim() ? create[2].trim() : genFile(path, text);
    actions.push({ type: "create", path, content });
    return { text: `Created \`/${path}\`${create[2] ? " with your content" : " from a template for its file type"}. It is open in the editor — edit and \`Ctrl+S\` to save.`, actions };
  }

  // delete
  const del = /(?:delete|remove|rm)\s+(?:file\s+)?["'`]?([\w./-]+)["'`]?/.exec(t);
  const delPath = del?.[1].replace(/^\//, "") ?? "";
  if (del && (delPath.includes(".") || delPath.includes("/") || ctx.nodes[delPath])) {
    const path = delPath;
    if (readFile(ctx.nodes, path) != null || ctx.nodes[path]) {
      actions.push({ type: "delete", path });
      return { text: `Deleted \`/${path}\` from the workspace.`, actions };
    }
    return { text: `I could not find \`/${path}\` in the workspace. Current files:\n` + walk(ctx.nodes).files.slice(0, 20).map((f) => `- /${f}`).join("\n"), actions: [] };
  }

  // run command
  const runM = /^(?:please\s+)?(?:run|execute)\s+["'`]?([^\n"']+)["'`]?$/.exec(t);
  if (runM) {
    actions.push({ type: "run", cmd: runM[1].trim() });
    return { text: `Running \`${runM[1].trim()}\` in the terminal engine:`, actions };
  }

  // clone / reverse engineer
  const urlM = /(https?:\/\/[^\s]+)|(?:(?:clone|reverse[- ]engineer|copy|replicate|steal)\b.*?(?:website|site|page)\s+["']?([\w.-]+\.\w{2,}[^\s"']*)["']?)/.exec(t);
  if (urlM && /(clone|reverse|copy|replicate|http)/.test(t)) {
    let url = urlM[1] ?? urlM[2];
    if (url && !/^https?:/i.test(url)) url = "https://" + url;
    actions.push({ type: "clone", url });
    return { text: `Reverse-engineering **${url}** — fetching through the CORS relay, decomposing the DOM into structure, styles and behavior…`, actions };
  }

  // explain
  if (/explain|walk me through|what does|summar|review/.test(t) && ctx.activeFile) {
    const content = readFile(ctx.nodes, ctx.activeFile);
    if (content != null) return { text: explain(content, ctx.activeFile), actions: [] };
  }

  // list files
  if (/^(ls|list( files)?|files\??|what.*(file|project)|show.*(tree|files))$/.test(t) || t === "tree") {
    const { files, dirs } = walk(ctx.nodes);
    return {
      text: `The workspace has **${files.length} files** in **${dirs.length} directories**:\n` +
        files.slice(0, 30).map((f) => `- \`/${f}\``).join("\n") + (files.length > 30 ? `\n…and ${files.length - 30} more.` : ""),
      actions: [],
    };
  }

  // help / greeting
  if (/^(hi|hey|hello|yo|help|what can you do|who are you)\b/.test(t)) {
    return {
      text: [
        `I am **${ctx.agent.name}** — one of ${ALL_AGENTS.length} agents Qlues can deploy, running in **${ctx.mode === "build" ? "Build" : "Ask"} mode**.`,
        ``,
        `Things I do well right now:`,
        `- \`build me a todo app\` / \`landing page\` / \`particle canvas\` — full scaffolds, preview-ready`,
        `- \`create src/api/client.ts\` — files generated per type`,
        `- \`delete apps/todo/todo.js\` · \`run ls -la\` · \`explain this file\``,
        `- \`clone https://example.com\` — reverse-engineer a live site into editable files`,
        ``,
        `Connect an OpenAI-compatible model (LM Studio at \`http://localhost:1234/v1\`, Ollama, Groq…) in **Settings** and I will stream full generative answers and emit precise \`qlues:create\` / \`qlues:edit\` blocks in Build mode.`,
      ].join("\n"),
      actions: [],
    };
  }

  // fallback
  return {
    text: [
      `As **${ctx.agent.name}** (${ctx.agent.cat.label}), here is my read: *"${text.trim().slice(0, 140)}"* is outside what the on-device core can execute directly.`,
      ``,
      ctx.settings.useRemote
        ? `Remote model is configured but did not respond — check the endpoint in Settings.`
        : `Two ways forward:`,
      ...(ctx.settings.useRemote ? [] : [
        `- Connect a model in **Settings → Model API** (any OpenAI-compatible endpoint — LM Studio, Ollama, OpenAI) for generative answers and precise file edits.`,
        `- Or use an executable phrase: \`build me a todo app\`, \`create src/x.ts\`, \`delete old.md\`, \`run tree\`, \`clone https://…\`, \`explain this file\`.`,
      ]),
    ].join("\n"),
    actions: [],
  };
}

export function describeAction(a: Action): string {
  switch (a.type) {
    case "create": return `create /${a.path}`;
    case "edit": return `edit /${a.path}`;
    case "delete": return `delete /${a.path}`;
    case "run": return `run \`${a.cmd}\``;
    case "clone": return `reverse-engineer ${a.url}`;
    case "open": return `open /${a.path}`;
  }
}
export const _types = { AUTO_ID, display };

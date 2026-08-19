// ── Qlues virtual filesystem ────────────────────────────────────────────────
// Flat path map: "" is the workspace root, dirs and files are nodes.

export type VNode = { t: "f"; c: string } | { t: "d" };
export type Nodes = Record<string, VNode>;

export const norm = (p: string): string => {
  const parts: string[] = [];
  for (const seg of p.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") { parts.pop(); continue; }
    parts.push(seg);
  }
  return parts.join("/");
};
export const join = (...parts: string[]) => norm(parts.filter(Boolean).join("/"));
export const dirname = (p: string) => { const i = p.lastIndexOf("/"); return i < 0 ? "" : p.slice(0, i); };
export const basename = (p: string) => { const i = p.lastIndexOf("/"); return i < 0 ? p : p.slice(i + 1); };
export const ext = (p: string) => { const b = basename(p); const i = b.lastIndexOf("."); return i <= 0 ? "" : b.slice(i + 1).toLowerCase(); };
export const display = (p: string) => "/" + p;

export const isDir = (n: Nodes, p: string) => n[p]?.t === "d";
export const isFile = (n: Nodes, p: string) => n[p]?.t === "f";
export const exists = (n: Nodes, p: string) => !!n[p];

export function children(n: Nodes, dir: string): string[] {
  const out: string[] = [];
  const prefix = dir ? dir + "/" : "";
  for (const k of Object.keys(n)) {
    if (k === "" || k === dir) continue;
    if (prefix ? k.startsWith(prefix) : !k.includes("/")) {
      const rest = prefix ? k.slice(prefix.length) : k;
      if (rest && !rest.includes("/")) out.push(k);
    }
  }
  return out.sort((a, b) => {
    const da = n[a]?.t === "d" ? 0 : 1, db = n[b]?.t === "d" ? 0 : 1;
    return da !== db ? da - db : a.localeCompare(b);
  });
}

export function ensureDirs(n: Nodes, path: string) {
  let cur = "";
  for (const seg of path.split("/").filter(Boolean)) {
    cur = cur ? cur + "/" + seg : seg;
    if (!n[cur]) n[cur] = { t: "d" };
    else if (n[cur].t === "f") throw new Error(`"${display(cur)}" is a file`);
  }
}

export function writeFile(n: Nodes, path: string, content: string) {
  const p = norm(path);
  if (!p) throw new Error("invalid path");
  if (n[p]?.t === "d") throw new Error(`"${display(p)}" is a directory`);
  ensureDirs(n, dirname(p));
  n[p] = { t: "f", c: content };
}

export function mkdir(n: Nodes, path: string) {
  const p = norm(path);
  if (!p) return;
  if (n[p]?.t === "f") throw new Error(`"${display(p)}" is a file`);
  ensureDirs(n, p);
}

export function readFile(n: Nodes, path: string): string | null {
  const node = n[norm(path)];
  return node?.t === "f" ? node.c : null;
}

export function removePath(n: Nodes, path: string) {
  const p = norm(path);
  if (!p || !n[p]) return;
  const prefix = p + "/";
  for (const k of Object.keys(n)) if (k === p || k.startsWith(prefix)) delete n[k];
}

export function movePath(n: Nodes, from: string, to: string) {
  const f = norm(from), t = norm(to);
  if (!n[f] || !t || f === t) return;
  if (n[t]) throw new Error(`"${display(t)}" already exists`);
  const fPrefix = f + "/";
  ensureDirs(n, dirname(t));
  const moves: [string, string][] = [[f, t]];
  for (const k of Object.keys(n)) if (k.startsWith(fPrefix)) moves.push([k, t + k.slice(f.length)]);
  for (const [a, b] of moves) { n[b] = n[a]; delete n[a]; }
}

export function walk(n: Nodes): { files: string[]; dirs: string[] } {
  const files: string[] = [], dirs: string[] = [];
  for (const [k, v] of Object.entries(n)) (v.t === "d" ? dirs : files).push(k);
  return { files: files.sort(), dirs: dirs.sort() };
}

export function treeText(n: Nodes, root = "", depth = 0, max = 400): string {
  const lines: string[] = [];
  const rec = (dir: string, d: number) => {
    if (d > 6 || lines.length > max) return;
    for (const c of children(n, dir)) {
      lines.push("  ".repeat(d) + (n[c].t === "d" ? basename(c) + "/" : basename(c)));
      if (n[c].t === "d") rec(c, d + 1);
    }
  };
  rec(root, depth);
  return lines.join("\n");
}

// ── persistence ─────────────────────────────────────────────────────────────
const FS_KEY = "qlues:fs:v3";

export function saveFS(n: Nodes) {
  try { localStorage.setItem(FS_KEY, JSON.stringify(n)); } catch { /* quota / sandbox */ }
}
export function loadFS(): Nodes | null {
  try {
    const raw = localStorage.getItem(FS_KEY);
    if (!raw) return null;
    const n = JSON.parse(raw);
    if (n && typeof n === "object" && Object.keys(n).length) return n as Nodes;
  } catch { /* corrupted */ }
  return null;
}
export function clearFS() { try { localStorage.removeItem(FS_KEY); } catch { /* noop */ } }

// ── seed workspace ──────────────────────────────────────────────────────────
export function seedWorkspace(): Nodes {
  const n: Nodes = {};
  const f = (p: string, c: string) => writeFile(n, p, c);

  f("README.md", `# Qlues Workspace

Welcome to **Qlues** — the AI-native web IDE running entirely in your browser.

## What is running under the hood
- **Terminal** — a real shell compiled to **WebAssembly** (bash-compatible, via conch)
  sharing this exact filesystem. What you \`touch\` there appears here instantly.
  If WASM cannot start, Qlues silently falls back to **QSH**, its built-in sandbox shell.
- **Editor** — Monaco (the engine behind VS Code) with full language services.
- **Agents** — 94 product-company roles, deployed on demand in Ask or Build mode.
- **Reverse engine** — paste a URL in the Clone panel to decompose any website
  into editable files, then rebuild it in the Preview pane.

## Try it
1. Open the terminal (\`Ctrl+\\\`\`) and run \`ls -la\`, then \`echo "hi" > note.md\` — watch the explorer.
2. Switch to **Build** mode in the chat and type: \`build me a todo app\`
3. Press \`Ctrl+Shift+P\` for the command palette.
`);

  f("index.html", `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Signal — built with Qlues</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <canvas id="fx"></canvas>
  <main class="stage">
    <p class="eyebrow">qlues · preview engine</p>
    <h1>Ship from the browser.</h1>
    <p class="sub">This page lives in the Qlues virtual filesystem and is rendered
      live by the preview pane. Edit <code>styles.css</code> or <code>app.js</code>
      and watch it change.</p>
    <div class="row">
      <button id="ping">Ping the canvas</button>
      <span id="count" class="count">0 pings</span>
    </div>
  </main>
  <script src="./app.js"></script>
</body>
</html>
`);

  f("styles.css", `:root { --acc: #35d0ba; --amb: #f5b84c; --bg: #0a0e15; --ink: #dce5f1; }
* { box-sizing: border-box; margin: 0; }
html, body { height: 100%; }
body {
  background: radial-gradient(800px 400px at 20% -10%, rgba(53,208,186,.14), transparent 60%),
              radial-gradient(600px 380px at 90% 110%, rgba(245,184,76,.10), transparent 60%), var(--bg);
  color: var(--ink);
  font: 16px/1.6 "IBM Plex Sans", system-ui, sans-serif;
  display: grid; place-items: center; overflow: hidden;
}
#fx { position: fixed; inset: 0; width: 100%; height: 100%; }
.stage { position: relative; text-align: left; max-width: 560px; padding: 24px; }
.eyebrow { font: 600 11px/1 "JetBrains Mono", monospace; letter-spacing: .22em;
  text-transform: uppercase; color: var(--acc); margin-bottom: 18px; }
h1 { font: 700 clamp(40px, 7vw, 68px)/1.04 "Space Grotesk", sans-serif; letter-spacing: -0.02em; }
.sub { margin: 18px 0 26px; color: #93a4bc; }
code { font-family: "JetBrains Mono", monospace; font-size: .86em; color: var(--amb);
  background: rgba(245,184,76,.09); padding: 2px 6px; border-radius: 5px; }
.row { display: flex; align-items: center; gap: 16px; }
button {
  font: 600 14px "Space Grotesk", sans-serif; letter-spacing: .02em;
  color: #062a25; background: var(--acc); border: 0; border-radius: 10px;
  padding: 12px 22px; cursor: pointer; transition: transform .15s ease, box-shadow .2s ease;
}
button:hover { transform: translateY(-2px); box-shadow: 0 10px 30px -10px rgba(53,208,186,.55); }
button:active { transform: scale(.97); }
.count { font: 500 13px "JetBrains Mono", monospace; color: var(--amb); }
`);

  f("app.js", `// Tiny particle ping — runs inside the Qlues preview sandbox.
const cv = document.getElementById("fx");
const ctx = cv.getContext("2d");
let parts = [], count = 0;
const dpr = Math.min(window.devicePixelRatio || 1, 2);

function resize() {
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener("resize", resize); resize();

function burst(x, y) {
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 3.4;
    parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: 1, hue: Math.random() > 0.72 ? 41 : 168 });
  }
}

document.getElementById("ping").addEventListener("click", (e) => {
  burst(e.clientX || innerWidth / 2, e.clientY || innerHeight / 2);
  count++;
  document.getElementById("count").textContent = count + (count === 1 ? " ping" : " pings");
});

(function tick() {
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter(p => p.life > 0);
  for (const p of parts) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.045; p.life -= 0.016;
    ctx.globalAlpha = Math.max(p.life, 0);
    ctx.fillStyle = "hsl(" + p.hue + " 72% 60%)";
    ctx.fillRect(p.x, p.y, 3, 3);
  }
  ctx.globalAlpha = 1;
  requestAnimationFrame(tick);
})();
`);

  f("src/main.ts", `// TypeScript runs with full language services in the Qlues editor.
export type Agent = {
  id: string;
  name: string;
  pillar: string;
  deployed: boolean;
};

export class AgentOrchestr {
  private roster = new Map<string, Agent>();

  register(agent: Agent): void {
    this.roster.set(agent.id, { ...agent, deployed: false });
  }

  deploy(id: string): Agent | undefined {
    const a = this.roster.get(id);
    if (a) a.deployed = true;
    return a;
  }

  get active(): Agent[] {
    return [...this.roster.values()].filter((a) => a.deployed);
  }
}

const orch = new AgentOrchestr();
orch.register({ id: "swe-01", name: "Staff Software Engineer", pillar: "engineering", deployed: false });
console.log("qlues orchestrator ready:", orch.deploy("swe-01")?.name);
`);

  f("src/utils/math.ts", `export const clamp = (v: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, v));

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export function movingAverage(xs: number[], window = 3): number[] {
  return xs.map((_, i) => {
    const slice = xs.slice(Math.max(0, i - window + 1), i + 1);
    return slice.reduce((s, v) => s + v, 0) / slice.length;
  });
}
`);

  f("docs/shortcuts.md", `# Qlues keyboard map

| Keys | Action |
| --- | --- |
| \`Ctrl+Shift+P\` | Command palette |
| \`Ctrl+P\` | Quick-open file |
| \`Ctrl+B\` | Toggle sidebar |
| \`Ctrl+J\` | Toggle bottom panel |
| \`Ctrl+\\\`\` | Focus terminal |
| \`Ctrl+L\` | Focus agent chat |
| \`Ctrl+S\` | Save active file |
| \`Ctrl+K Ctrl+D\` | — (reserved) |

Terminal: \`Tab\` completes, \`↑/↓\` history, \`Ctrl+L\` clears, \`Ctrl+C\` cancels.
`);

  mkdir(n, "assets");
  return n;
}

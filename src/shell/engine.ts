// ── terminal engine factory ─────────────────────────────────────────────────
// Primary engine: a real bash-compatible shell compiled to WebAssembly
// (@bsull/conch, WASI/component-model) whose virtual filesystem is kept in
// two-way sync with the IDE workspace. If the wasm module cannot start in
// this browser, we fall back to QSH — the built-in TypeScript shell — so the
// terminal always works.

import { Nodes, norm, dirname, basename, isDir, children } from "../lib/fs";
import { createQsh, ShellEngine, ShellHost } from "./qsh";

// The conch shell module (WebAssembly + component-model bindings) uses
// top-level await, so we load it at runtime from an ESM CDN instead of
// bundling it — the transpiler never touches it, and the base64-embedded
// wasm boots straight in the browser. Types come from the npm package.
import type { Shell as ConchShellType } from "@bsull/conch";
import type { setFileData as SetFileDataT, getFileData as GetFileDataT, setCwd as SetCwdT } from "@bsull/conch/vfs";

type ConchModule = { Shell: typeof ConchShellType };
type ConchVfs = { setFileData: typeof SetFileDataT; getFileData: typeof GetFileDataT; setCwd: typeof SetCwdT };

// jsdelivr's +esm bundler honors the "browser" condition of the WASI shim, so
// the shell component runs on pure browser JS. (esm.sh resolved the Node
// condition and threw "[unenv] fs.readFile is not implemented yet" — dropped.)
const WASM_SOURCES = [
  {
    shell: "https://cdn.jsdelivr.net/npm/@bsull/conch@0.1.1/+esm",
    vfs: "https://cdn.jsdelivr.net/npm/@bsull/conch@0.1.1/vfs/+esm",
  },
  {
    shell: "https://esm.run/@bsull/conch@0.1.1",
    vfs: "https://esm.run/@bsull/conch@0.1.1/vfs",
  },
];

async function loadConch(): Promise<{ conch: ConchModule; vfs: ConchVfs }> {
  let lastErr: unknown = null;
  for (const src of WASM_SOURCES) {
    try {
      const mod = (await import(/* @vite-ignore */ src.shell)) as unknown as
        ConchModule & { default?: ConchModule; vfs?: ConchVfs };
      const conch = mod?.Shell ? mod : (mod?.default ?? ({} as ConchModule));
      let vfs = mod?.vfs;
      if (!vfs?.setFileData) vfs = (await import(/* @vite-ignore */ src.vfs)) as unknown as ConchVfs;
      if (!conch?.Shell || !vfs?.setFileData) throw new Error("malformed module");
      return { conch, vfs };
    } catch (e) { lastErr = e; }
  }
  throw lastErr ?? new Error("wasm shell CDN unreachable — QSH fallback engaged");
}

let active: ShellEngine | null = null;
export const getActiveEngine = () => active;

// ── wasm vfs conversion ─────────────────────────────────────────────────────
function nodesToVfs(nodes: Nodes): { dir: Record<string, unknown> } {
  const root: Record<string, unknown> = {};
  const dirs: Record<string, Record<string, unknown>> = { "": root };
  const paths = Object.keys(nodes).sort();
  for (const p of paths) {
    const parent = dirname(p);
    if (!dirs[parent]) dirs[parent] = {};
    const holder = dirs[parent];
    const name = basename(p);
    const node = nodes[p];
    if (node.t === "d") {
      if (!dirs[p]) dirs[p] = {};
      holder[name] = { dir: dirs[p] };
    } else {
      holder[name] = { source: node.c };
    }
  }
  return { dir: root };
}

function vfsToNodes(json: string): Nodes | null {
  try {
    const data = JSON.parse(json);
    const out: Nodes = {};
    const decode = (src: unknown): string | null => {
      if (typeof src === "string") return src;
      if (Array.isArray(src)) return new TextDecoder().decode(Uint8Array.from(src as number[]));
      if (src && typeof src === "object") {
        const vals = Object.values(src as Record<string, number>);
        if (vals.every((v) => typeof v === "number")) return new TextDecoder().decode(Uint8Array.from(vals));
      }
      return null;
    };
    const rec = (entry: { dir?: Record<string, unknown> }, prefix: string, depth: number) => {
      if (depth > 8 || Object.keys(out).length > 3000) return;
      for (const [name, child] of Object.entries(entry.dir ?? {})) {
        const p = prefix ? prefix + "/" + name : name;
        const c = child as { dir?: Record<string, unknown>; source?: unknown };
        if (c && typeof c === "object" && "dir" in c && c.dir) {
          out[p] = { t: "d" };
          rec(c as { dir: Record<string, unknown> }, p, depth + 1);
        } else {
          const content = decode(c?.source);
          if (content != null) out[p] = { t: "f", c: content };
        }
      }
    };
    rec(data, "", 0);
    return out;
  } catch {
    return null;
  }
}

async function createWasmEngine(host: ShellHost): Promise<ShellEngine | null> {
  try {
    const boot = new Promise<{ conch: ConchModule; vfs: ConchVfs }>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("wasm boot timeout")), 15000);
      loadConch()
        .then((m) => { clearTimeout(t); resolve(m); })
        .catch((e) => { clearTimeout(t); reject(e); });
    });
    const { conch, vfs } = await boot;
    const Shell = conch.Shell;
    if (!Shell || !vfs?.setFileData) throw new Error("conch API not found");

    vfs.setFileData(nodesToVfs(host.getNodes()) as never);
    const shell = new Shell();
    const warm = shell.execute("echo qlues-wasm-ready");
    if (!String(warm.stdout).includes("qlues-wasm-ready")) throw new Error("wasm warmup failed");

    let cwd = "";
    let syncedVersion = -1;
    let failures = 0;

    return {
      kind: "bash · webassembly",
      run: async (cmd: string) => {
        try {
          const r = shell.execute(cmd);
          failures = 0;
          const pwd = shell.execute("pwd");
          cwd = norm(String(pwd.stdout).trim().replace(/^\//, ""));
          let out = String(r.stdout ?? "");
          const errText = String(r.stderr ?? "").trim();
          if (errText) out += (out && !out.endsWith("\n") ? "\n" : "") + `\x1b[38;2;242;112;128m${errText}\x1b[0m\n`;
          const clear = /^\s*clear\s*$/.test(cmd);
          return { out, exit: r.exitCode, clear };
        } catch (e) {
          failures++;
          return { out: `\x1b[38;2;242;112;128mwasm shell error: ${(e as Error).message}${failures >= 3 ? " — restarting engine" : ""}\x1b[0m\n`, exit: 1 };
        }
      },
      cwd: () => cwd,
      complete: (line: string) => {
        const words = line.split(/\s+/);
        const last = words[words.length - 1] ?? "";
        const dir = norm(joinSafe(cwd, dirname(last)));
        const base = basename(last);
        const nodes = host.getNodes();
        if (dir !== "" && !isDir(nodes, dir)) return [];
        return children(nodes, dir).map((p) => basename(p)).filter((b) => b.startsWith(base))
          .map((b) => (isDir(nodes, joinSafe(dir, b)) ? b + "/" : b));
      },
      beforeRun: (nodes: Nodes) => {
        // push IDE changes into the wasm fs when the IDE mutated it externally
        vfs.setFileData(nodesToVfs(nodes) as never);
        try { vfs.setCwd("/" + cwd); } catch { /* default cwd */ }
      },
      afterRun: () => {
        try {
          const nodes = vfsToNodes(vfs.getFileData());
          return nodes && Object.keys(nodes).length ? nodes : null;
        } catch { return null; }
      },
    };
  } catch (e) {
    console.info("[qlues] wasm shell unavailable → QSH fallback", e);
    return null;
  }
}

const joinSafe = (a: string, b: string) => norm([a, b].filter(Boolean).join("/"));

export async function createTerminalEngine(host: ShellHost): Promise<ShellEngine> {
  // hard deadline: the terminal must be usable quickly even on slow networks
  const wasm = await Promise.race([
    createWasmEngine(host),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 9000)),
  ]);
  if (wasm) {
    // make sure the wasm fs starts from the current workspace
    wasm.beforeRun?.(host.getNodes());
    active = wasm;
    return wasm;
  }
  const qsh = createQsh(host);
  active = qsh;
  return qsh;
}

/** Rebuild the QSH fallback mid-session if the wasm engine keeps failing. */
export function forceFallback(host: ShellHost): ShellEngine {
  const qsh = createQsh(host);
  active = qsh;
  return qsh;
}



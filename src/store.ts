import { create } from "zustand";
import {
  Nodes, VNode, seedWorkspace, loadFS, saveFS, clearFS,
  norm, dirname, basename, display, isDir, isFile, exists,
  writeFile as fsWrite, mkdir as fsMkdir, removePath, movePath, readFile, walk,
} from "./lib/fs";
import { DiffOp, diffLines } from "./lib/diff";
import { Action, DEFAULT_SETTINGS, Settings } from "./lib/ai";
import { AUTO_ID } from "./lib/agents";
import { decomposeHtml, fetchPage, CloneStats } from "./lib/clone";
import { getActiveEngine } from "./shell/engine";

export type ActionResult = {
  label: string; ok: boolean; detail?: string; diff?: DiffOp[]; path?: string;
};

export type ChatMsg = {
  id: string;
  role: "user" | "assistant";
  text: string;
  agentName?: string;
  agentColor?: string;
  mode: "ask" | "build";
  ts: number;
  streaming?: boolean;
  error?: boolean;
  actions?: Action[];        // pending (ask mode)
  results?: ActionResult[];  // applied (build mode)
  snapshotId?: string;
};

export type Toast = { id: string; msg: string; kind: "info" | "ok" | "err"; actionLabel?: string; onAction?: () => void };

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));

let saveTimer: ReturnType<typeof setTimeout> | null = null;
const scheduleSave = (n: Nodes) => {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveFS(n), 350);
};

const loadSettings = (): Settings => {
  try {
    const raw = localStorage.getItem("qlues:settings:v2");
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch { /* noop */ }
  return { ...DEFAULT_SETTINGS };
};

type State = {
  nodes: Nodes;
  fsVersion: number;
  fsSource: "user" | "ai" | "shell" | "init";
  tabs: string[];
  active: string | null;
  dirty: Record<string, boolean>;
  mode: "ask" | "build";
  agentId: string;
  messages: ChatMsg[];
  thinking: boolean;
  engineKind: string;
  sidePanel: "explorer" | "agents" | "clone" | "settings" | null;
  bottomPanel: "terminal" | "preview" | null;
  chatOpen: boolean;
  settings: Settings;
  toasts: Toast[];
  snapshots: Record<string, Nodes>;
  cursor: { ln: number; col: number; lang: string };
  diffView: { title: string; ops: DiffOp[] } | null;
  cloneBusy: string | null;
  lastClone: { folder: string; stats: CloneStats } | null;
  paletteOpen: "cmd" | "file" | null;

  hydrate: () => void;
  mutate: (fn: (n: Nodes) => void, source?: State["fsSource"]) => void;
  setTree: (n: Nodes, source?: State["fsSource"]) => void;
  openFile: (path: string) => void;
  closeTab: (path: string) => void;
  setActive: (path: string | null) => void;
  markDirty: (path: string, dirty: boolean) => void;
  saveFile: (path: string, content: string) => void;
  toast: (msg: string, kind?: Toast["kind"], actionLabel?: string, onAction?: () => void) => void;
  dismissToast: (id: string) => void;
  snapshot: () => string;
  restore: (id: string) => void;
  applyActions: (actions: Action[]) => Promise<{ results: ActionResult[]; snapshotId: string }>;
  pushMessage: (m: Omit<ChatMsg, "id" | "ts">) => string;
  updateMessage: (id: string, patch: Partial<ChatMsg>) => void;
  clearMessages: () => void;
  undoMessage: (snapshotId: string) => void;
  setSettings: (patch: Partial<Settings>) => void;
  resetWorkspace: () => void;
  exportWorkspace: () => void;
  runClone: (input: { url?: string; html?: string }) => Promise<void>;
};

export const useStore = create<State>((set, get) => ({
  nodes: {},
  fsVersion: 0,
  fsSource: "init",
  tabs: [],
  active: null,
  dirty: {},
  mode: "build",
  agentId: AUTO_ID,
  messages: [],
  thinking: false,
  engineKind: "booting…",
  sidePanel: "explorer",
  bottomPanel: "terminal",
  chatOpen: true,
  settings: loadSettings(),
  toasts: [],
  snapshots: {},
  cursor: { ln: 1, col: 1, lang: "plaintext" },
  diffView: null,
  cloneBusy: null,
  lastClone: null,
  paletteOpen: null,

  hydrate: () => {
    const stored = loadFS();
    const nodes = stored ?? seedWorkspace();
    if (!stored) {
      scheduleSave(nodes);
      // first visit: land on the workspace guide so the editor is alive immediately
      set({ nodes, fsVersion: 1, fsSource: "init", tabs: ["README.md"], active: "README.md" });
    } else {
      set({ nodes, fsVersion: 1, fsSource: "init" });
    }
  },

  mutate: (fn, source = "user") =>
    set((s) => {
      const n = { ...s.nodes };
      fn(n);
      scheduleSave(n);
      const alive = new Set(Object.keys(n));
      const tabs = s.tabs.filter((t) => alive.has(t));
      return {
        nodes: n, fsVersion: s.fsVersion + 1, fsSource: source, tabs,
        active: s.active && alive.has(s.active) ? s.active : tabs[tabs.length - 1] ?? null,
      };
    }),

  setTree: (n, source = "shell") => {
    scheduleSave(n);
    set((s) => {
      const alive = new Set(Object.keys(n));
      const tabs = s.tabs.filter((t) => alive.has(t));
      return {
        nodes: n, fsVersion: s.fsVersion + 1, fsSource: source, tabs,
        active: s.active && alive.has(s.active) ? s.active : tabs[tabs.length - 1] ?? null,
      };
    });
  },

  openFile: (path) => {
    const p = norm(path);
    const s = get();
    if (!isFile(s.nodes, p)) { s.toast(`${display(p)} is not a file`, "err"); return; }
    set((st) => ({
      tabs: st.tabs.includes(p) ? st.tabs : [...st.tabs, p],
      active: p,
    }));
  },

  closeTab: (path) =>
    set((s) => {
      const tabs = s.tabs.filter((t) => t !== path);
      const dirty = { ...s.dirty };
      delete dirty[path];
      return { tabs, dirty, active: s.active === path ? tabs[tabs.length - 1] ?? null : s.active };
    }),

  setActive: (path) => set({ active: path }),
  markDirty: (path, d) => set((s) => ({ dirty: { ...s.dirty, [path]: d } })),

  saveFile: (path, content) => {
    get().mutate((n) => fsWrite(n, path, content), "user");
    set((s) => ({ dirty: { ...s.dirty, [path]: false } }));
    get().toast(`saved /${path}`, "ok");
  },

  toast: (msg, kind = "info", actionLabel, onAction) => {
    const id = uid();
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, msg, kind, actionLabel, onAction }] }));
    setTimeout(() => get().dismissToast(id), 4200);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  snapshot: () => {
    const id = uid();
    set((s) => {
      const snapshots = { ...s.snapshots, [id]: s.nodes };
      const keys = Object.keys(snapshots);
      if (keys.length > 25) delete snapshots[keys[0]];
      return { snapshots };
    });
    return id;
  },

  restore: (id) => {
    const snap = get().snapshots[id];
    if (!snap) { get().toast("snapshot expired", "err"); return; }
    get().setTree({ ...snap }, "ai");
    get().toast("workspace restored to checkpoint", "ok");
  },

  undoMessage: (snapshotId) => get().restore(snapshotId),

  applyActions: async (actions) => {
    const s = get();
    const snapshotId = s.snapshot();
    const results: ActionResult[] = [];
    for (const a of actions) {
      try {
        if (a.type === "create") {
          get().mutate((n) => fsWrite(n, a.path, a.content), "ai");
          results.push({ label: `created /${a.path}`, ok: true, path: a.path });
          get().openFile(a.path);
        } else if (a.type === "edit") {
          const cur = readFile(get().nodes, a.path);
          if (cur == null) { results.push({ label: `edit /${a.path} failed — file not found`, ok: false }); continue; }
          let next: string | null = null;
          if (a.search && cur.includes(a.search)) next = cur.replace(a.search, a.replace);
          else if (a.search) {
            const trim = a.search.trim();
            if (trim && cur.includes(trim)) next = cur.replace(trim, a.replace);
          }
          if (next == null) { results.push({ label: `edit /${a.path} failed — search snippet not found`, ok: false }); continue; }
          const diff = diffLines(cur, next);
          get().mutate((n) => fsWrite(n, a.path, next!), "ai");
          results.push({ label: `edited /${a.path}`, ok: true, path: a.path, diff });
        } else if (a.type === "delete") {
          if (!exists(get().nodes, a.path)) { results.push({ label: `delete /${a.path} — not found`, ok: false }); continue; }
          get().mutate((n) => removePath(n, a.path), "ai");
          results.push({ label: `deleted /${a.path}`, ok: true, path: a.path });
        } else if (a.type === "open") {
          if (isFile(get().nodes, a.path)) { get().openFile(a.path); results.push({ label: `opened /${a.path}`, ok: true, path: a.path }); }
          else results.push({ label: `open /${a.path} — not found`, ok: false });
        } else if (a.type === "run") {
          const eng = getActiveEngine();
          set({ bottomPanel: "terminal" });
          if (!eng) { results.push({ label: `run \`${a.cmd}\` — terminal engine not booted yet, open the terminal once`, ok: false }); continue; }
          const r = await eng.run(a.cmd);
          if (eng.afterRun) { const pulled = eng.afterRun(); if (pulled) get().setTree(pulled, "shell"); }
          results.push({
            label: `ran \`${a.cmd}\``, ok: r.exit === 0, path: undefined,
            detail: (r.out || "").replace(/\x1b\[[0-9;]*m/g, "").slice(0, 1600) || `(exit ${r.exit})`,
          });
        } else if (a.type === "clone") {
          set({ cloneBusy: a.url });
          const html = await fetchPage(a.url);
          const { nodes: add, stats } = decomposeHtml(html, a.url);
          get().mutate((n) => { for (const [k, v] of Object.entries(add)) n[k] = v; }, "ai");
          const report = Object.keys(add).find((k) => k.endsWith("CLONE_REPORT.md"));
          const idx = Object.keys(add).find((k) => k.endsWith("index.html"));
          if (report) get().openFile(report);
          else if (idx) get().openFile(idx);
          set({ cloneBusy: null, lastClone: { folder: Object.keys(add)[0]?.split("/")[0] ?? "cloned-site", stats }, bottomPanel: "preview" });
          results.push({ label: `reverse-engineered ${a.url} → ${stats.elements} elements decomposed`, ok: true });
        }
      } catch (e) {
        results.push({ label: `action failed — ${(e as Error).message}`, ok: false });
      }
    }
    return { results, snapshotId };
  },

  pushMessage: (m) => {
    const id = uid();
    set((s) => ({ messages: [...s.messages, { ...m, id, ts: Date.now() }] }));
    return id;
  },
  updateMessage: (id, patch) =>
    set((s) => ({ messages: s.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
  clearMessages: () => set({ messages: [] }),

  setSettings: (patch) =>
    set((s) => {
      const settings = { ...s.settings, ...patch };
      try { localStorage.setItem("qlues:settings:v2", JSON.stringify(settings)); } catch { /* noop */ }
      return { settings };
    }),

  resetWorkspace: () => {
    clearFS();
    const nodes = seedWorkspace();
    scheduleSave(nodes);
    set({ nodes, fsVersion: get().fsVersion + 1, tabs: [], active: null, dirty: {}, fsSource: "init" });
    get().toast("workspace reset to the Qlues starter project", "ok");
  },

  exportWorkspace: () => {
    const { nodes } = get();
    const blob = new Blob([JSON.stringify(nodes, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "qlues-workspace.json";
    a.click();
    URL.revokeObjectURL(a.href);
    get().toast(`exported ${walk(nodes).files.length} files as JSON`, "ok");
  },

  runClone: async ({ url, html }) => {
    const s = get();
    if (s.cloneBusy) return;
    set({ cloneBusy: url ?? "pasted HTML" });
    try {
      const source = html ?? (url ? await fetchPage(url) : null);
      if (!source) throw new Error("nothing to decompose");
      const { nodes: add, stats } = decomposeHtml(source, url ?? "pasted HTML");
      get().mutate((n) => { for (const [k, v] of Object.entries(add)) n[k] = v as VNode; }, "ai");
      const report = Object.keys(add).find((k) => k.endsWith("CLONE_REPORT.md"));
      const idx = Object.keys(add).find((k) => k.endsWith("index.html"));
      if (report) get().openFile(report);
      if (idx) get().openFile(idx);
      set({ lastClone: { folder: Object.keys(add)[0]?.split("/")[0] ?? "cloned-site", stats }, bottomPanel: "preview" });
      get().toast(`decomposed ${stats.elements} elements into ${Object.keys(add).length} files`, "ok");
    } catch (e) {
      get().toast((e as Error).message, "err");
    } finally {
      set({ cloneBusy: null });
    }
  },
}));

export const storeApi = {
  get: useStore.getState,
  subscribe: useStore.subscribe,
};
export type { VNode };
export { dirname, basename, display, isDir, AUTO_ID };

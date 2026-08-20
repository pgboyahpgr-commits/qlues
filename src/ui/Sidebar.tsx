import React, { useMemo, useRef, useState } from "react";
import { useStore } from "../store";
import { Icon, FILE_COLORS } from "./icons";
import { IconBtn, SectionLabel, Switch } from "./bits";
import { Nodes, basename, children, dirname, display, ext, isDir, norm } from "../lib/fs";
import { CATEGORIES, ALL_AGENTS, AGENT_COUNT, AUTO_ID } from "../lib/agents";
import { testConnection } from "../lib/ai";

// ── activity rail ───────────────────────────────────────────────────────────
const RAIL: { id: "explorer" | "agents" | "clone" | "settings"; icon: string; label: string }[] = [
  { id: "explorer", icon: "files", label: "Explorer" },
  { id: "agents", icon: "users", label: "Agents (94)" },
  { id: "clone", icon: "wand", label: "Reverse engineer" },
  { id: "settings", icon: "gear", label: "Settings" },
];

export function Sidebar() {
  const sidePanel = useStore((s) => s.sidePanel);
  const set = useStore.setState;
  if (!sidePanel) return null;
  const titles: Record<string, string> = {
    explorer: "Explorer", agents: "Agents", clone: "Reverse Engineer", settings: "Settings",
  };
  return (
    <>
      <nav className="w-11 shrink-0 border-r border-line bg-bg1 flex flex-col items-center py-2 gap-1">
        {RAIL.map((r) => (
          <button
            key={r.id} title={r.label} onClick={() => set({ sidePanel: sidePanel === r.id ? null : r.id })}
            className={
              "relative grid place-items-center h-9 w-9 rounded-lg hoverable press cursor-pointer " +
              (sidePanel === r.id ? "text-acc" : "text-ink3 hover:text-ink2")
            }
          >
            {sidePanel === r.id && <span className="absolute left-[-5px] top-2 bottom-2 w-[2.5px] rounded-full bg-acc" />}
            <Icon name={r.icon} size={18} />
          </button>
        ))}
      </nav>
      <aside className="w-[248px] shrink-0 border-r border-line bg-bg1 flex flex-col anim-fade min-h-0">
        <div className="h-9 px-3 flex items-center justify-between border-b border-line/70 shrink-0">
          <span className="font-display font-semibold text-[12px] tracking-[0.1em] uppercase text-ink2">{titles[sidePanel]}</span>
          <IconBtn name="x" title="Hide panel" size={12} onClick={() => set({ sidePanel: null })} />
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto">
          {sidePanel === "explorer" && <Explorer />}
          {sidePanel === "agents" && <AgentsPanel />}
          {sidePanel === "clone" && <ClonePanel />}
          {sidePanel === "settings" && <SettingsPanel />}
        </div>
      </aside>
    </>
  );
}

// ── explorer ────────────────────────────────────────────────────────────────
function Explorer() {
  const nodes = useStore((s) => s.nodes);
  const active = useStore((s) => s.active);
  const openFile = useStore((s) => s.openFile);
  const mutate = useStore((s) => s.mutate);
  const toast = useStore((s) => s.toast);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(["", "src", "apps"]));
  const [creating, setCreating] = useState<null | { dir: string; kind: "f" | "d" }>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menu, setMenu] = useState<null | { x: number; y: number; path: string }>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const toggle = (p: string) =>
    setExpanded((s) => { const n = new Set(s); if (n.has(p)) n.delete(p); else n.add(p); return n; });

  const fileCount = useMemo(() => Object.values(nodes).filter((n) => n.t === "f").length, [nodes]);

  const submitCreate = (value: string) => {
    if (!creating) return;
    const p = norm(creating.dir ? creating.dir + "/" + value : value);
    if (!p) { setCreating(null); return; }
    try {
      mutate((n) => {
        if (creating.kind === "d") {
          let cur = "";
          for (const seg of p.split("/")) { cur = cur ? cur + "/" + seg : seg; n[cur] = n[cur] ?? { t: "d" }; }
        } else {
          if (n[p]) throw new Error("exists");
          let cur = "";
          for (const seg of dirname(p).split("/").filter(Boolean)) { cur = cur ? cur + "/" + seg : seg; n[cur] = n[cur] ?? { t: "d" }; }
          n[p] = { t: "f", c: "" };
        }
      });
      if (creating.kind === "f") useStore.getState().openFile(p);
      setExpanded((s) => new Set(s).add(creating.dir));
    } catch { toast("could not create — path exists", "err"); }
    setCreating(null);
  };

  const submitRename = (oldPath: string, value: string) => {
    const np = norm((dirname(oldPath) ? dirname(oldPath) + "/" : "") + value);
    if (!np || np === oldPath) { setRenaming(null); return; }
    try {
      mutate((n) => {
        if (n[np]) throw new Error("exists");
        const f = oldPath, t = np;
        const fPre = f + "/";
        const moves: [string, string][] = [[f, t]];
        for (const k of Object.keys(n)) if (k.startsWith(fPre)) moves.push([k, t + k.slice(f.length)]);
        for (const [a, b] of moves) { n[b] = n[a]; delete n[a]; }
      });
      toast(`renamed to /${np}`, "ok");
    } catch { toast("a file with that name exists", "err"); }
    setRenaming(null);
  };

  const Row = ({ path, depth }: { path: string; depth: number }) => {
    const node = nodes[path];
    const dir = node.t === "d";
    const isOpen = expanded.has(path);
    const name = basename(path);
    if (renaming === path) {
      return (
        <InlineInput
          initial={name} autoFocus
          onSubmit={(v) => submitRename(path, v)}
          onCancel={() => setRenaming(null)}
          depth={depth} icon={dir ? "folder" : "file"}
        />
      );
    }
    return (
      <>
        <div
          className={
            "group flex items-center gap-1 pr-1 h-[26px] rounded-md cursor-pointer select-none hoverable " +
            (active === path ? "bg-bg3 text-ink" : "text-ink2")
          }
          style={{ paddingLeft: 6 + depth * 13 }}
          onClick={() => (dir ? toggle(path) : openFile(path))}
          onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, path }); }}
        >
          {dir ? (
            <Icon name={isOpen ? "chevronD" : "chevronR"} size={11} className="text-ink3" />
          ) : (
            <span className="w-[11px]" />
          )}
          <Icon name={dir ? (isOpen ? "folderOpen" : "folder") : "file"} size={14} className={dir ? "text-amb/80" : ""} />
          {!dir && <span className="h-[7px] w-[7px] rounded-[2px] -ml-[18px] mr-[11px]" style={{ background: FILE_COLORS[ext(path)] ?? "#5b6a82" }} />}
          <span className="truncate text-[12.5px] font-body">{name}{dir && <span className="text-ink3"> /</span>}</span>
        </div>
        {dir && isOpen && (
          <>
            {children(nodes, path).map((c) => <Row key={c} path={c} depth={depth + 1} />)}
            {creating && creating.dir === path && (
              <InlineInput
                autoFocus placeholder={creating.kind === "d" ? "folder name" : "file.ext"}
                onSubmit={submitCreate} onCancel={() => setCreating(null)}
                depth={depth + 1} icon={creating.kind === "d" ? "folder" : "file"}
              />
            )}
          </>
        )}
      </>
    );
  };

  return (
    <div className="py-1.5 px-1.5 relative" onMouseLeave={() => setMenu(null)}>
      <div className="flex items-center justify-between px-1.5 mb-1">
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink3">workspace · {fileCount} files</span>
        <div className="flex gap-0.5 opacity-0 group-hover:opacity-100">
          <IconBtn name="filePlus" title="New file at root" size={13} onClick={() => { setCreating({ dir: "", kind: "f" }); setExpanded((s) => new Set(s).add("")); }} />
          <IconBtn name="folderPlus" title="New folder at root" size={13} onClick={() => { setCreating({ dir: "", kind: "d" }); setExpanded((s) => new Set(s).add("")); }} />
          <IconBtn name="refresh" title="Reset workspace" size={13} onClick={() => useStore.getState().resetWorkspace()} />
        </div>
      </div>
      {creating && creating.dir === "" && (
        <InlineInput
          autoFocus placeholder={creating.kind === "d" ? "folder name" : "file.ext"}
          onSubmit={submitCreate} onCancel={() => setCreating(null)} depth={0}
          icon={creating.kind === "d" ? "folder" : "file"}
        />
      )}
      {children(nodes, "").map((c) => <Row key={c} path={c} depth={0} />)}

      {menu && (
        <div
          ref={menuRef}
          className="fixed z-50 w-44 py-1 rounded-lg border border-line2 bg-bg2 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.8)] anim-pop"
          style={{ left: Math.min(menu.x, window.innerWidth - 190), top: Math.min(menu.y, window.innerHeight - 220) }}
        >
          {nodes[menu.path]?.t === "d" && (
            <>
              <MenuItem icon="filePlus" label="New file inside" onClick={() => { setCreating({ dir: menu.path, kind: "f" }); setExpanded((s) => new Set(s).add(menu.path)); setMenu(null); }} />
              <MenuItem icon="folderPlus" label="New folder inside" onClick={() => { setCreating({ dir: menu.path, kind: "d" }); setExpanded((s) => new Set(s).add(menu.path)); setMenu(null); }} />
            </>
          )}
          <MenuItem icon="pencil" label="Rename" onClick={() => { setRenaming(menu.path); setMenu(null); }} />
          <MenuItem
            icon="copy" label="Duplicate" onClick={() => {
              const src = menu.path;
              const np = norm(dirname(src) ? dirname(src) + "/" + basename(src) + ".copy" : basename(src) + ".copy");
              mutate((n) => { const v = n[src]; if (v?.t === "f") { let cur = ""; for (const seg of dirname(np).split("/").filter(Boolean)) { cur = cur ? cur + "/" + seg : seg; n[cur] = n[cur] ?? { t: "d" }; } n[np] = { t: "f", c: v.c }; } });
              setMenu(null); toast(`duplicated → /${np}`, "ok");
            }}
          />
          <MenuItem
            icon="copy" label="Copy path" onClick={() => {
              navigator.clipboard?.writeText("/" + menu.path).catch(() => {});
              toast("path copied", "ok"); setMenu(null);
            }}
          />
          <div className="my-1 border-t border-line" />
          <MenuItem
            icon="trash" label="Delete" danger onClick={() => {
              const p = menu.path;
              mutate((n) => { const pre = p + "/"; for (const k of Object.keys(n)) if (k === p || k.startsWith(pre)) delete n[k]; });
              toast(`deleted /${p}`, "ok"); setMenu(null);
            }}
          />
        </div>
      )}
    </div>
  );
}

function MenuItem({ icon, label, onClick, danger }: { icon: string; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={"w-full flex items-center gap-2 px-2.5 py-1.5 text-[12px] cursor-pointer hoverable " + (danger ? "text-rose" : "text-ink2 hover:text-ink")}
    >
      <Icon name={icon} size={13} /> {label}
    </button>
  );
}

function InlineInput({
  initial = "", placeholder, onSubmit, onCancel, depth, icon, autoFocus,
}: { initial?: string; placeholder?: string; onSubmit: (v: string) => void; onCancel: () => void; depth: number; icon: string; autoFocus?: boolean }) {
  const [v, setV] = useState(initial);
  return (
    <div className="flex items-center gap-1 h-[26px] rounded-md bg-bg0 border border-acc/50 px-1" style={{ marginLeft: 6 + depth * 13 }}>
      <Icon name={icon} size={13} className="text-ink3" />
      <input
        autoFocus={autoFocus} value={v} placeholder={placeholder}
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && v.trim()) onSubmit(v.trim());
          if (e.key === "Escape") onCancel();
          e.stopPropagation();
        }}
        onBlur={() => (v.trim() ? onSubmit(v.trim()) : onCancel())}
        className="bg-transparent flex-1 min-w-0 text-[12.5px] text-ink outline-none border-none focus:outline-none"
      />
    </div>
  );
}

// ── agents panel ────────────────────────────────────────────────────────────
function AgentsPanel() {
  const agentId = useStore((s) => s.agentId);
  const set = useStore.setState;
  const pushMessage = useStore((s) => s.pushMessage);
  const toast = useStore((s) => s.toast);
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return CATEGORIES;
    return CATEGORIES.map((c) => ({
      ...c,
      agents: c.agents.filter((a) => a.name.toLowerCase().includes(needle) || a.tag.toLowerCase().includes(needle) || c.label.toLowerCase().includes(needle)),
    })).filter((c) => c.agents.length);
  }, [q]);

  const deploy = (id: string, name: string, color: string, label: string) => {
    set({ agentId: id, chatOpen: true });
    pushMessage({
      role: "assistant", mode: useStore.getState().mode,
      agentName: name, agentColor: color,
      text: `**${name}** deployed from the *${label}* pillar. I work on demand — brief me in the panel on the right. In **Build** mode I act on the workspace; in **Ask** mode I advise.`,
    });
    toast(`${name} deployed`, "ok");
  };

  return (
    <div className="p-2">
      <div className="relative mb-2">
        <Icon name="search" size={13} className="absolute left-2 top-1/2 -translate-y-1/2 text-ink3" />
        <input
          value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${AGENT_COUNT} roles…`}
          className="w-full h-7 pl-7 pr-2 rounded-md bg-bg0 border border-line text-[12px] text-ink placeholder:text-ink3"
        />
      </div>
      <button
        onClick={() => deploy(AUTO_ID, "Auto-router", "#35d0ba", "Orchestration")}
        className={
          "w-full mb-2 flex items-center gap-2.5 px-2.5 py-2 rounded-lg border cursor-pointer lift " +
          (agentId === AUTO_ID ? "border-acc/60 bg-acc/10" : "border-line bg-bg2 hover:border-line2")
        }
      >
        <span className="grid place-items-center h-7 w-7 rounded-md bg-acc/15 text-acc"><Icon name="zap" size={15} /></span>
        <span className="text-left">
          <span className="block text-[12.5px] font-display font-semibold text-ink">Auto-router</span>
          <span className="block text-[10.5px] text-ink3">routes every prompt to the right pillar</span>
        </span>
        {agentId === AUTO_ID && <Icon name="check" size={13} className="text-acc ml-auto" />}
      </button>
      <div className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-ink3 px-1 mb-2">
        {AGENT_COUNT} roles · deployed only when needed
      </div>
      {filtered.map((cat) => (
        <div key={cat.id} className="mb-2.5">
          <div className="flex items-center gap-1.5 px-1 mb-1">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: cat.color }} />
            <span className="font-display font-semibold text-[10.5px] uppercase tracking-[0.12em] text-ink2">{cat.short}</span>
            <span className="font-mono text-[9.5px] text-ink3">{cat.agents.length}</span>
          </div>
          {cat.agents.map((a) => (
            <button
              key={a.id}
              onClick={() => deploy(a.id, a.name, cat.color, cat.label)}
              className={
                "w-full text-left flex items-start gap-2 px-2 py-1.5 rounded-md cursor-pointer hoverable group " +
                (agentId === a.id ? "bg-bg3" : "")
              }
            >
              <span className="mt-1 h-1.5 w-1.5 rounded-full shrink-0 opacity-70" style={{ background: cat.color }} />
              <span className="min-w-0">
                <span className={"block text-[12px] leading-tight truncate " + (agentId === a.id ? "text-acc font-semibold" : "text-ink/90 group-hover:text-ink")}>{a.name}</span>
                <span className="block text-[10.5px] text-ink3 truncate">{a.tag}</span>
              </span>
            </button>
          ))}
        </div>
      ))}
      {!filtered.length && <div className="text-[12px] text-ink3 px-2 py-4">No roles match “{q}”.</div>}
    </div>
  );
}

// ── clone panel (reverse engineering) ───────────────────────────────────────
function ClonePanel() {
  const [url, setUrl] = useState("");
  const [html, setHtml] = useState("");
  const busy = useStore((s) => s.cloneBusy);
  const last = useStore((s) => s.lastClone);
  const runClone = useStore((s) => s.runClone);

  return (
    <div className="p-2.5 space-y-3">
      <div className="rounded-lg border border-line bg-bg2 p-3">
        <div className="flex items-center gap-1.5 mb-1.5">
          <Icon name="wand" size={14} className="text-vio" />
          <span className="font-display font-semibold text-[12.5px] text-ink">Decompose a live site</span>
        </div>
        <p className="text-[11px] text-ink3 leading-relaxed mb-2">
          Qlues fetches the page through a CORS relay, then splits it into structure, styles and behavior — an editable project you can re-ship.
        </p>
        <input
          value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com"
          onKeyDown={(e) => e.key === "Enter" && url.trim() && runClone({ url: url.trim() })}
          className="w-full h-8 px-2.5 rounded-md bg-bg0 border border-line text-[12px] font-mono text-ink placeholder:text-ink3 mb-2"
        />
        <button
          disabled={!!busy || !url.trim()}
          onClick={() => runClone({ url: url.trim() })}
          className="press w-full h-8 rounded-md font-display font-semibold text-[12px] cursor-pointer transition-all disabled:opacity-40 disabled:cursor-not-allowed bg-vio text-bg0 hover:shadow-[0_8px_24px_-8px_rgba(180,140,255,0.6)]"
        >
          {busy ? "decomposing…" : "Reverse-engineer site"}
        </button>
      </div>

      <div className="rounded-lg border border-line bg-bg2 p-3">
        <div className="flex items-center gap-1.5 mb-1.5">
          <Icon name="code" size={14} className="text-sky" />
          <span className="font-display font-semibold text-[12.5px] text-ink">Paste raw HTML</span>
        </div>
        <textarea
          value={html} onChange={(e) => setHtml(e.target.value)} rows={5}
          placeholder="<html>…paste page source…</html>"
          className="w-full p-2 rounded-md bg-bg0 border border-line text-[11px] font-mono text-ink placeholder:text-ink3 resize-y mb-2"
        />
        <button
          disabled={!!busy || !html.trim()}
          onClick={() => { runClone({ html }); setHtml(""); }}
          className="press w-full h-8 rounded-md font-display font-semibold text-[12px] cursor-pointer transition-all disabled:opacity-40 disabled:cursor-not-allowed bg-sky text-bg0 hover:shadow-[0_8px_24px_-8px_rgba(111,179,255,0.6)]"
        >
          Decompose pasted HTML
        </button>
      </div>

      {last && (
        <div className="rounded-lg border border-acc/30 bg-acc/5 p-3 anim-up">
          <div className="flex items-center gap-1.5 mb-1.5">
            <Icon name="check" size={13} className="text-acc" />
            <span className="font-display font-semibold text-[12px] text-acc">Last decomposition</span>
          </div>
          <div className="font-mono text-[11px] text-ink2 space-y-0.5">
            <div>source <span className="text-ink break-all">{last.stats.source}</span></div>
            <div>elements <span className="text-amb">{last.stats.elements}</span> · css <span className="text-amb">{last.stats.stylesExtracted}</span> · js <span className="text-amb">{last.stats.scriptsExtracted}</span></div>
            <div>project <span className="text-acc">/{last.folder}</span></div>
          </div>
        </div>
      )}

      <div className="text-[10.5px] text-ink3 leading-relaxed px-1">
        Engine output lands under <span className="font-mono text-ink2">/cloned-site</span> with a full
        <span className="font-mono text-ink2"> CLONE_REPORT.md</span> blueprint, then auto-renders in Preview.
      </div>
    </div>
  );
}

// ── settings ────────────────────────────────────────────────────────────────
function SettingsPanel() {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const toast = useStore((s) => s.toast);
  const exportWorkspace = useStore((s) => s.exportWorkspace);
  const resetWorkspace = useStore((s) => s.resetWorkspace);
  const [testing, setTesting] = useState(false);

  const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <label className="block">
      <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-ink3">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
  const inputCls = "w-full h-8 px-2.5 rounded-md bg-bg0 border border-line text-[12px] font-mono text-ink placeholder:text-ink3";

  return (
    <div className="p-3 space-y-4">
      <div className="space-y-3 rounded-lg border border-line bg-bg2 p-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Icon name="cloud" size={14} className="text-acc" />
            <span className="font-display font-semibold text-[12.5px] text-ink">Model API</span>
          </div>
          <Switch on={settings.useRemote} onChange={(v) => setSettings({ useRemote: v })} label={settings.useRemote ? "remote" : "on-device"} />
        </div>
        <p className="text-[11px] text-ink3 leading-relaxed -mt-1">
          Any OpenAI-compatible endpoint — <span className="text-amb">LM Studio</span>, Ollama, OpenAI, Groq, Together, vLLM…
        </p>
        <Field label="base url">
          <input className={inputCls} value={settings.baseUrl} onChange={(e) => setSettings({ baseUrl: e.target.value })} placeholder="http://localhost:1234/v1" />
        </Field>
        <Field label="api key (stored locally only)">
          <input className={inputCls} type="password" value={settings.apiKey} onChange={(e) => setSettings({ apiKey: e.target.value })} placeholder="lm-studio / sk-…" />
        </Field>
        <Field label="model">
          <input className={inputCls} value={settings.model} onChange={(e) => setSettings({ model: e.target.value })} placeholder="local-model" />
        </Field>
        <Field label={`temperature · ${settings.temperature.toFixed(1)}`}>
          <input
            type="range" min={0} max={1.5} step={0.1} value={settings.temperature}
            onChange={(e) => setSettings({ temperature: parseFloat(e.target.value) })}
            className="w-full accent-[#35d0ba]"
          />
        </Field>
        <button
          disabled={testing}
          onClick={async () => {
            setTesting(true);
            try {
              const models = await testConnection(settings);
              toast(`connected — ${models}`, "ok");
            } catch (e) { toast(`connection failed: ${(e as Error).message}`, "err"); }
            setTesting(false);
          }}
          className="press w-full h-8 rounded-md border border-acc/40 text-acc font-display font-semibold text-[12px] cursor-pointer hover:bg-acc/10 transition-colors disabled:opacity-50"
        >
          {testing ? "probing endpoint…" : "Test connection"}
        </button>
      </div>

      <div className="space-y-2 rounded-lg border border-line bg-bg2 p-3">
        <div className="flex items-center gap-1.5">
          <Icon name="database" size={14} className="text-amb" />
          <span className="font-display font-semibold text-[12.5px] text-ink">Workspace</span>
        </div>
        <button onClick={exportWorkspace} className="press w-full h-8 rounded-md border border-line text-ink2 hover:text-ink hover:border-line2 font-display font-semibold text-[12px] cursor-pointer transition-colors flex items-center justify-center gap-2">
          <Icon name="download" size={13} /> Export as JSON
        </button>
        <button onClick={resetWorkspace} className="press w-full h-8 rounded-md border border-rose/30 text-rose/90 hover:bg-rose/10 font-display font-semibold text-[12px] cursor-pointer transition-colors flex items-center justify-center gap-2">
          <Icon name="refresh" size={13} /> Reset to starter project
        </button>
      </div>

      <div className="text-[10.5px] text-ink3 leading-relaxed px-1">
        <span className="text-ink2 font-semibold">About Qlues</span> — an AI-native IDE that runs entirely in your tab:
        Monaco editor, a WebAssembly bash engine with VFS two-way sync, 94 on-demand agents, Ask/Build modes and a
        reverse-engineering pipeline. Everything persists in this browser.
      </div>
    </div>
  );
}



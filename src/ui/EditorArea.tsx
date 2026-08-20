import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../store";
import { monaco, EDITOR_OPTIONS, langFor, safeCreateModel } from "../monaco-setup";
import { Icon, FILE_COLORS } from "./icons";
import { Modal, IconBtn } from "./bits";
import { basename, ext, display } from "../lib/fs";
import { bufferGetters } from "./buffers";

type EditorT = monaco.editor.IStandaloneCodeEditor;

export function EditorArea() {
  const tabs = useStore((s) => s.tabs);
  const active = useStore((s) => s.active);
  const dirty = useStore((s) => s.dirty);
  const nodes = useStore((s) => s.nodes);
  const fsVersion = useStore((s) => s.fsVersion);
  const fsSource = useStore((s) => s.fsSource);
  const setActive = useStore((s) => s.setActive);
  const markDirty = useStore((s) => s.markDirty);
  const saveFile = useStore((s) => s.saveFile);
  const closeTab = useStore((s) => s.closeTab);
  const paletteOpen = useStore((s) => s.paletteOpen);

  const hostRef = useRef<HTMLDivElement>(null);
  const edRef = useRef<EditorT | null>(null);
  const models = useRef(new Map<string, monaco.editor.ITextModel>());
  const listeners = useRef(new Map<string, monaco.IDisposable>());
  const suppress = useRef(false);
  const [editorError, setEditorError] = useState<string | null>(null);

  // create editor once
  useEffect(() => {
    if (!hostRef.current || edRef.current) return;
    let ed: EditorT;
    try {
      ed = monaco.editor.create(hostRef.current, { ...EDITOR_OPTIONS, model: undefined });
    } catch (e) {
      console.error("[qlues] monaco failed to boot", e);
      setEditorError(String((e as Error)?.message ?? e));
      return;
    }
    edRef.current = ed;
    const host = hostRef.current;
    const ro = new ResizeObserver(() => { try { ed.layout(); } catch { /* detached */ } });
    ro.observe(host);
    return () => { ro.disconnect(); try { ed.dispose(); } catch { /* noop */ } edRef.current = null; };
  }, []);

  const getOrCreateModel = (path: string) => {
    let m = models.current.get(path);
    if (m) return m;
    const content = nodes[path]?.t === "f" ? nodes[path].c : "";
    m = safeCreateModel(content, langFor(path), monaco.Uri.parse("qlues:///" + path));
    models.current.set(path, m);
    listeners.current.set(
      path,
      m.onDidChangeContent(() => {
        if (!suppress.current) markDirty(path, true);
      })
    );
    bufferGetters.set(path, () => models.current.get(path)?.getValue() ?? null);
    return m;
  };

  // switch active model
  useEffect(() => {
    const ed = edRef.current;
    if (!ed) return;
    if (!active) { ed.setModel(null); return; }
    const model = getOrCreateModel(active);
    if (ed.getModel() !== model) {
      ed.setModel(model);
      ed.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, edRef.current]);

  // external FS mutations (AI / terminal / clone) → refresh clean models
  useEffect(() => {
    if (fsSource === "user") return;
    const st = useStore.getState();
    for (const [path, model] of Array.from(models.current)) {
      const node = st.nodes[path];
      if (!node || node.t !== "f") {
        listeners.current.get(path)?.dispose();
        listeners.current.delete(path);
        bufferGetters.delete(path);
        model.dispose();
        models.current.delete(path);
        continue;
      }
      if (!st.dirty[path] && model.getValue() !== node.c) {
        suppress.current = true;
        model.setValue(node.c);
        suppress.current = false;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fsVersion]);

  // cursor tracking
  useEffect(() => {
    const ed = edRef.current;
    if (!ed) return;
    const d = ed.onDidChangeCursorPosition((e) => {
      const path = useStore.getState().active;
      useStore.setState({
        cursor: { ln: e.position.lineNumber, col: e.position.column, lang: path ? langFor(path) : "plaintext" },
      });
    });
    return () => d.dispose();
  }, [edRef.current]);

  // save binding
  const doSave = () => {
    const st = useStore.getState();
    const ed = edRef.current;
    if (!st.active || !ed?.getModel()) return;
    saveFile(st.active, ed.getModel()!.getValue());
  };
  useEffect(() => {
    const ed = edRef.current;
    if (!ed) return;
    ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, doSave);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edRef.current]);

  const requestClose = (path: string) => {
    const st = useStore.getState();
    if (st.dirty[path]) {
      const m = models.current.get(path);
      if (m) saveFile(path, m.getValue());
    }
    listeners.current.get(path)?.dispose();
    listeners.current.delete(path);
    bufferGetters.delete(path);
    models.current.get(path)?.dispose();
    models.current.delete(path);
    closeTab(path);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-bg1">
      {/* tab bar */}
      <div className="h-9 shrink-0 flex items-end bg-bg1 border-b border-line overflow-x-auto scrollbar-none">
        {tabs.map((t) => {
          const isActive = t === active;
          return (
            <div
              key={t}
              onClick={() => setActive(t)}
              onAuxClick={(e) => { if (e.button === 1) requestClose(t); }}
              className={
                "group relative flex items-center gap-1.5 h-full px-3 cursor-pointer select-none border-r border-line/60 transition-colors " +
                (isActive ? "bg-bg2 text-ink" : "text-ink3 hover:text-ink2 hover:bg-bg2/50")
              }
              title={"/" + t}
            >
              {isActive && <span className="absolute top-0 left-0 right-0 h-[2px] bg-acc" />}
              <span className="h-[7px] w-[7px] rounded-[2px]" style={{ background: FILE_COLORS[ext(t)] ?? "#5b6a82" }} />
              <span className="text-[12px] font-body whitespace-nowrap">{basename(t)}</span>
              {dirty[t] && <span className="h-[7px] w-[7px] rounded-full bg-amb" title="unsaved changes" />}
              <button
                onClick={(e) => { e.stopPropagation(); requestClose(t); }}
                className="opacity-0 group-hover:opacity-100 transition-opacity text-ink3 hover:text-ink cursor-pointer ml-0.5"
                title="Close (middle-click works too)"
              >
                <Icon name="x" size={11} />
              </button>
            </div>
          );
        })}
        <div className="flex-1" />
        <div className="flex items-center gap-0.5 px-1.5 h-full">
          <IconBtn name="save" title="Save (Ctrl+S)" size={14} onClick={doSave} />
          <IconBtn name="command" title="Command palette (Ctrl+Shift+P)" size={14} onClick={() => useStore.setState({ paletteOpen: "cmd" })} />
        </div>
      </div>

      {/* editor / welcome */}
      <div className="flex-1 min-h-0 relative ambient">
        <div ref={hostRef} className={"absolute inset-0 " + (active ? "" : "invisible")} />
        {editorError ? (
          <div className="absolute inset-0 grid place-items-center">
            <div className="max-w-[420px] rounded-xl border border-rose/40 bg-bg2 p-5 anim-up">
              <div className="flex items-center gap-2 text-rose font-display font-semibold text-[13.5px] mb-2">
                <Icon name="alert" size={15} /> Editor engine failed to boot
              </div>
              <p className="text-[12.5px] text-ink2 leading-relaxed font-mono break-all">{editorError}</p>
              <button
                onClick={() => location.reload()}
                className="press mt-3 px-3.5 py-1.5 rounded-lg bg-acc text-bg0 font-display font-semibold text-[12px] cursor-pointer"
              >
                Reload Qlues
              </button>
            </div>
          </div>
        ) : (
          !active && <Welcome />
        )}
      </div>

      {paletteOpen && <Palette kind={paletteOpen} />}
      <DiffModal />
    </div>
  );
}

// ── welcome ─────────────────────────────────────────────────────────────────
const CYCLE = [
  "build me a todo app",
  "reverse-engineer a website",
  "explain this code",
  "deploy 94 agents on demand",
  "run ls -la in wasm bash",
];

function Welcome() {
  const set = useStore.setState;
  const engineKind = useStore((s) => s.engineKind);
  const openFile = useStore((s) => s.openFile);
  const nodes = useStore((s) => s.nodes);
  const [txt, setTxt] = useState("");
  const [ci, setCi] = useState(0);

  useEffect(() => {
    let i = 0, del = false;
    const full = CYCLE[ci];
    const iv = setInterval(() => {
      if (!del) {
        i++;
        setTxt(full.slice(0, i));
        if (i >= full.length) { del = true; i = full.length; setTimeout(() => {}, 0); }
      } else {
        i--;
        setTxt(full.slice(0, Math.max(i, 0)));
        if (i <= 0) { clearInterval(iv); setCi((c) => (c + 1) % CYCLE.length); }
      }
    }, 46);
    return () => clearInterval(iv);
  }, [ci]);

  const recent = useMemo(
    () => Object.keys(nodes).filter((k) => nodes[k].t === "f").slice(0, 5),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const actions: { icon: string; label: string; hint: string; go: () => void; accent: string }[] = [
    { icon: "filePlus", label: "New file", hint: "Ctrl+P to quick-open", accent: "#35d0ba", go: () => { const st = useStore.getState(); let i = 1; while (st.nodes[`untitled-${i}.md`]) i++; st.mutate((n) => { n[`untitled-${i}.md`] = { t: "f", c: `# Untitled ${i}\n` }; }); st.openFile(`untitled-${i}.md`); } },
    { icon: "zap", label: "Build a project", hint: "ask: “build me a todo app”", accent: "#f5b84c", go: () => set({ chatOpen: true, mode: "build" }) },
    { icon: "wand", label: "Reverse-engineer a site", hint: "URL → editable files", accent: "#b48cff", go: () => set({ sidePanel: "clone" }) },
    { icon: "users", label: "Meet the agents", hint: "94 roles, deployed on demand", accent: "#6fb3ff", go: () => set({ sidePanel: "agents", chatOpen: true }) },
  ];

  return (
    <div className="absolute inset-0 overflow-y-auto gridlines">
      <div className="max-w-[720px] mx-auto px-8 py-12">
        <div className="font-mono text-[13px] text-ink2 mb-1">
          <span className="text-acc font-semibold">guest@qlues</span>
          <span className="text-ink3">:~$</span>{" "}
          <span className="text-ink">{txt}</span>
          <span className="caret-blink text-acc font-bold">▍</span>
        </div>
        <h1 className="font-display font-bold text-[clamp(30px,4.5vw,46px)] leading-[1.05] tracking-[-0.02em] text-ink mt-4">
          The IDE where the shell,<br />
          the agents and the <span className="text-acc">ship button</span> live in one tab.
        </h1>
        <p className="text-[14px] text-ink2 mt-4 max-w-[520px] leading-relaxed">
          Monaco editing, a <span className="text-ink">WebAssembly bash</span> two-way-synced with this filesystem,
          a reverse-engineering engine, and <span className="text-ink">94 product agents</span> that deploy only when the work needs them.
        </p>

        <div className="grid sm:grid-cols-2 gap-2.5 mt-8">
          {actions.map((a) => (
            <button
              key={a.label} onClick={a.go}
              className="lift press group text-left flex items-start gap-3 p-3.5 rounded-xl border border-line bg-bg2/70 hover:border-line2 cursor-pointer"
            >
              <span className="grid place-items-center h-9 w-9 rounded-lg shrink-0" style={{ background: a.accent + "1c", color: a.accent }}>
                <Icon name={a.icon} size={17} />
              </span>
              <span>
                <span className="block font-display font-semibold text-[13.5px] text-ink group-hover:text-white transition-colors">{a.label}</span>
                <span className="block text-[11.5px] text-ink3 mt-0.5">{a.hint}</span>
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-x-8 gap-y-2 mt-8 text-[12px] text-ink3">
          <span><kbd>Ctrl Shift P</kbd> commands</span>
          <span><kbd>Ctrl P</kbd> quick open</span>
          <span><kbd>Ctrl `</kbd> terminal</span>
          <span><kbd>Ctrl L</kbd> agents</span>
          <span><kbd>Ctrl B</kbd> sidebar</span>
        </div>

        {recent.length > 0 && (
          <div className="mt-9">
            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink3 mb-2">workspace files</div>
            <div className="flex flex-col gap-0.5">
              {recent.map((f) => (
                <button key={f} onClick={() => openFile(f)} className="hoverable press flex items-center gap-2 px-2 py-1.5 rounded-md text-left cursor-pointer w-full max-w-[420px]">
                  <span className="h-[7px] w-[7px] rounded-[2px]" style={{ background: FILE_COLORS[ext(f)] ?? "#5b6a82" }} />
                  <span className="font-mono text-[12px] text-ink2">{display(f)}</span>
                  <Icon name="chevronR" size={11} className="text-ink3 ml-auto opacity-0 group-hover:opacity-100" />
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-9 flex items-center gap-2 font-mono text-[10.5px] text-ink3">
          <span className={"h-1.5 w-1.5 rounded-full " + (engineKind.includes("wasm") ? "bg-acc pulse-dot" : "bg-amb")} />
          terminal engine: {engineKind}
          <span className="text-ink3/60">· filesystem persisted in this browser</span>
        </div>
      </div>
    </div>
  );
}

// ── palette ─────────────────────────────────────────────────────────────────
function Palette({ kind }: { kind: "cmd" | "file" }) {
  const set = useStore.setState;
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const nodes = useStore((s) => s.nodes);
  const openFile = useStore((s) => s.openFile);

  const commands = useMemo(() => {
    const c: { label: string; hint?: string; icon: string; run: () => void }[] = [
      { label: "New untitled file", icon: "filePlus", run: () => { const st = useStore.getState(); let i = 1; while (st.nodes[`untitled-${i}.md`]) i++; st.mutate((n) => { n[`untitled-${i}.md`] = { t: "f", c: "" }; }); st.openFile(`untitled-${i}.md`); } },
      { label: "Switch to Ask mode", icon: "chat", run: () => set({ mode: "ask" }) },
      { label: "Switch to Build mode", icon: "zap", run: () => set({ mode: "build" }) },
      { label: "Toggle sidebar", hint: "Ctrl+B", icon: "panelLeft", run: () => set({ sidePanel: useStore.getState().sidePanel ? null : "explorer" }) },
      { label: "Toggle bottom panel", hint: "Ctrl+J", icon: "panelBottom", run: () => set({ bottomPanel: useStore.getState().bottomPanel ? null : "terminal" }) },
      { label: "Toggle agent chat", hint: "Ctrl+L", icon: "chat", run: () => set({ chatOpen: !useStore.getState().chatOpen }) },
      { label: "Open Explorer", icon: "files", run: () => set({ sidePanel: "explorer" }) },
      { label: "Browse the 94 agents", icon: "users", run: () => set({ sidePanel: "agents", chatOpen: true }) },
      { label: "Reverse-engineer a website", icon: "wand", run: () => set({ sidePanel: "clone" }) },
      { label: "Open Preview pane", icon: "globe", run: () => set({ bottomPanel: "preview" }) },
      { label: "Open Settings / Model API", icon: "gear", run: () => set({ sidePanel: "settings" }) },
      { label: "Export workspace as JSON", icon: "download", run: () => useStore.getState().exportWorkspace() },
      { label: "Clear agent chat", icon: "trash", run: () => useStore.getState().clearMessages() },
      { label: "Reset workspace", icon: "refresh", run: () => useStore.getState().resetWorkspace() },
    ];
    return c.filter((x) => x.label.toLowerCase().includes(q.toLowerCase()));
  }, [q, set]);

  const files = useMemo(
    () => Object.keys(nodes).filter((k) => nodes[k].t === "f" && k.toLowerCase().includes(q.toLowerCase())).sort(),
    [nodes, q]
  );

  const items = kind === "cmd" ? commands.length : files.length;
  useEffect(() => setSel(0), [q, kind]);

  const exec = (i: number) => {
    if (kind === "cmd") commands[i]?.run();
    else openFile(files[i]);
    set({ paletteOpen: null });
  };

  return (
    <div className="absolute inset-0 z-40 bg-bg0/60 anim-fade" onMouseDown={() => set({ paletteOpen: null })}>
      <div className="mx-auto mt-[9vh] w-[min(560px,92%)] anim-pop" onMouseDown={(e) => e.stopPropagation()}>
        <div className="rounded-xl border border-line2 bg-bg2 shadow-[0_28px_70px_-18px_rgba(0,0,0,0.85)] overflow-hidden">
          <div className="flex items-center gap-2 px-3 h-11 border-b border-line">
            <Icon name={kind === "cmd" ? "command" : "search"} size={15} className="text-acc" />
            <input
              autoFocus value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, items - 1)); }
                if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
                if (e.key === "Enter") exec(sel);
                if (e.key === "Escape") set({ paletteOpen: null });
              }}
              placeholder={kind === "cmd" ? "Type a command…" : "Search files by name…"}
              className="flex-1 bg-transparent text-[13.5px] text-ink placeholder:text-ink3 outline-none"
            />
            <kbd>esc</kbd>
          </div>
          <div className="max-h-[46vh] overflow-y-auto py-1">
            {kind === "cmd"
              ? commands.map((cm, i) => (
                  <button
                    key={cm.label} onClick={() => exec(i)} onMouseEnter={() => setSel(i)}
                    className={"w-full flex items-center gap-2.5 px-3 py-2 text-left cursor-pointer " + (i === sel ? "bg-bg4 text-ink" : "text-ink2")}
                  >
                    <Icon name={cm.icon} size={14} className={i === sel ? "text-acc" : "text-ink3"} />
                    <span className="text-[13px]">{cm.label}</span>
                    {cm.hint && <span className="ml-auto font-mono text-[10px] text-ink3">{cm.hint}</span>}
                  </button>
                ))
              : files.map((f, i) => (
                  <button
                    key={f} onClick={() => exec(i)} onMouseEnter={() => setSel(i)}
                    className={"w-full flex items-center gap-2.5 px-3 py-2 text-left cursor-pointer " + (i === sel ? "bg-bg4 text-ink" : "text-ink2")}
                  >
                    <span className="h-[7px] w-[7px] rounded-[2px]" style={{ background: FILE_COLORS[ext(f)] ?? "#5b6a82" }} />
                    <span className="font-mono text-[12.5px] truncate">{display(f)}</span>
                  </button>
                ))}
            {items === 0 && <div className="px-3 py-4 text-[12.5px] text-ink3">Nothing matches.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── diff modal ──────────────────────────────────────────────────────────────
function DiffModal() {
  const diffView = useStore((s) => s.diffView);
  const set = useStore.setState;
  if (!diffView) return null;
  return (
    <Modal open onClose={() => set({ diffView: null })} title={<span className="flex items-center gap-2"><Icon name="split" size={14} className="text-acc" />{diffView.title}</span>} width={760}>
      <div className="font-mono text-[12px] leading-[1.65] p-3">
        {diffView.ops.map((op, i) => (
          <div
            key={i}
            className={
              "px-2 whitespace-pre-wrap break-all " +
              (op.type === "add" ? "bg-lime/10 text-lime" : op.type === "del" ? "bg-rose/10 text-rose" : "text-ink2")
            }
          >
            <span className="inline-block w-4 select-none opacity-60">{op.type === "add" ? "+" : op.type === "del" ? "−" : " "}</span>
            {op.text || " "}
          </div>
        ))}
      </div>
    </Modal>
  );
}

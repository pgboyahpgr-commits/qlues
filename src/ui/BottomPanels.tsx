import { useEffect, useMemo, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { FitAddon } from "@xterm/addon-fit";
import { useStore } from "../store";
import { Icon } from "./icons";
import { IconBtn } from "./bits";
import { createTerminalEngine, forceFallback } from "../shell/engine";
import { ShellEngine, ShellHost } from "../shell/qsh";
import { buildPreview } from "../lib/preview";
import { display } from "../lib/fs";
import { overlayNodes } from "./buffers";

const ACC = "\x1b[38;2;53;208;186m";
const AMB = "\x1b[38;2;245;184;76m";
const DIM = "\x1b[38;2;91;106;130m";
const RST = "\x1b[0m";
const BOLD = "\x1b[1m";

function makeHost(): ShellHost {
  return {
    getNodes: () => useStore.getState().nodes,
    commit: () => {
      const st = useStore.getState();
      st.setTree({ ...st.nodes }, "shell");
    },
    openFile: (p) => useStore.getState().openFile(p),
    openPreview: () => useStore.setState({ bottomPanel: "preview" }),
  };
}

function banner(kind: string): string {
  return (
    `\r\n${BOLD}${ACC}  ▄▄▄▄  QLUES TERMINAL${RST}\r\n` +
    `${DIM}  ────────────────────────────────────────────${RST}\r\n` +
    `  engine   ${AMB}${kind}${RST}\r\n` +
    `  vfs      ${DIM}two-way synced with the editor workspace${RST}\r\n` +
    `  try      ${ACC}help${RST} ${DIM}·${RST} ${ACC}tree${RST} ${DIM}·${RST} ${ACC}echo hi > note.md${RST} ${DIM}·${RST} ${ACC}qlues${RST}\r\n` +
    `  keys     ${DIM}Tab completes · ↑↓ history · Ctrl+L clears · Ctrl+C cancels${RST}\r\n\r\n`
  );
}

function prompt(cwd: string): string {
  return `${BOLD}${ACC}guest@qlues${RST} ${BOLD}${AMB}${display(cwd)}${RST} ${BOLD}${ACC}❯${RST} `;
}

// ── terminal view ───────────────────────────────────────────────────────────
function TerminalView({ visible }: { visible: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const engineRef = useRef<ShellEngine | null>(null);
  const [ready, setReady] = useState(false);
  const [termError, setTermError] = useState<string | null>(null);

  useEffect(() => {
    if (!hostRef.current || termRef.current) return;
    let term: Terminal;
    try {
      term = new Terminal({
      fontFamily: "'JetBrains Mono', monospace",
      fontSize: 12.5,
      lineHeight: 1.35,
      cursorBlink: true,
      cursorStyle: "bar",
      allowProposedApi: true,
      scrollback: 5000,
      theme: {
        background: "#0b0f16", foreground: "#dce5f1", cursor: "#35d0ba",
        selectionBackground: "#2b3d5c", selectionForeground: "#dce5f1",
        black: "#1b2534", red: "#f27080", green: "#a9cd7d", yellow: "#f5b84c",
        blue: "#6fb3ff", magenta: "#b48cff", cyan: "#35d0ba", white: "#dce5f1",
        brightBlack: "#5b6a82", brightRed: "#f27080", brightGreen: "#a9cd7d",
        brightYellow: "#f5b84c", brightBlue: "#6fb3ff", brightMagenta: "#b48cff",
        brightCyan: "#35d0ba", brightWhite: "#ffffff",
      },
    });
    } catch (e) {
      console.error("[qlues] xterm failed to boot", e);
      setTermError(String((e as Error)?.message ?? e));
      return;
    }
    const fit = new FitAddon();
    try { term.loadAddon(fit); term.open(hostRef.current); fit.fit(); } catch { /* size not ready yet */ }
    termRef.current = term;
    fitRef.current = fit;

    let disposed = false;
    const ddHolder: { d: { dispose: () => void } | null } = { d: null };
    term.write(DIM + "booting shell engine…" + RST + "\r\n");

    (async () => {
      const host = makeHost();
      let engine = await createTerminalEngine(host);
      if (disposed) return;
      engineRef.current = engine;
      useStore.setState({ engineKind: engine.kind });
      term.write(banner(engine.kind));

      const history: string[] = [];
      let histIdx = -1;
      let lastSync = useStore.getState().fsVersion;
      let failStreak = 0;

      const readLine = (): Promise<string | null> =>
        new Promise((resolve) => {
          let buf = "";
          void 0;
          ddHolder.d = term.onData((data) => {
            // paste / multi-char
            if (data.length > 1 && !data.startsWith("\x1b")) {
              buf += data.replace(/[\r\n]+/g, " ");
              term.write(data.replace(/[\r\n]+/g, " "));
              return;
            }
            const c0 = data;
            if (c0 === "\r") { term.write("\r\n"); resolve(buf); return; }
            if (c0 === "\x03") { term.write(`${DIM}^C${RST}\r\n`); resolve(null); return; }
            if (c0 === "\x0c") { term.clear(); term.write(prompt(engine.cwd()) + buf); return; }
            if (c0 === "\x15") { term.write("\x1b[2K\r" + prompt(engine.cwd())); buf = ""; return; }
            if (c0 === "\x7f" || c0 === "\b") {
              if (buf.length) { buf = buf.slice(0, -1); term.write("\b \b"); }
              return;
            }
            if (c0 === "\x1b[A" || c0 === "\x1b[B") {
              if (!history.length) return;
              if (c0 === "\x1b[A") histIdx = histIdx < 0 ? history.length - 1 : Math.max(0, histIdx - 1);
              else histIdx = histIdx >= history.length - 1 ? -1 : histIdx + 1;
              buf = histIdx < 0 ? "" : history[histIdx];
              term.write("\x1b[2K\r" + prompt(engine.cwd()) + buf);
              return;
            }
            if (c0 === "\t") {
              const cands = engine.complete(buf);
              if (cands.length === 1) {
                const word = buf.split(/\s+/).pop() ?? "";
                const add = cands[0].slice(word.length);
                buf += add + (cands[0].endsWith("/") ? "" : " ");
                term.write(add + (cands[0].endsWith("/") ? "" : " "));
              } else if (cands.length > 1) {
                const word = buf.split(/\s+/).pop() ?? "";
                let pre = cands[0];
                for (const cd of cands) { let i = 0; while (i < pre.length && i < cd.length && pre[i] === cd[i]) i++; pre = pre.slice(0, i); }
                if (pre.length > word.length) { const add = pre.slice(word.length); buf += add; term.write(add); }
                else {
                  term.write("\r\n" + cands.map((cd) => cd.padEnd(18)).join("") + "\r\n");
                  term.write(prompt(engine.cwd()) + buf);
                }
              }
              return;
            }
            if (c0 >= " ") { buf += c0; term.write(c0); }
          });
        });

      term.write(prompt(engine.cwd()));
      while (!disposed) {
        ddHolder.d?.dispose();
        const line = await readLine();
        if (disposed) break;
        if (line === null) { term.write(prompt(engine.cwd())); continue; }
        const trimmed = line.trim();
        if (trimmed) {
          history.push(trimmed);
          if (history.length > 300) history.shift();
          histIdx = -1;

          // IDE-side interceptions
          const st = useStore.getState();
          if (/^preview\s*$/.test(trimmed)) { st.toast("preview rendered below", "ok"); useStore.setState({ bottomPanel: "preview" }); term.write(prompt(engine.cwd())); continue; }

          // push IDE changes into wasm vfs
          if (engine.beforeRun && st.fsVersion !== lastSync) engine.beforeRun(st.nodes);

          const res = await engine.run(trimmed);

          // pull wasm vfs back into the IDE
          if (engine.afterRun) {
            const pulled = engine.afterRun();
            if (pulled && Object.keys(pulled).length) useStore.getState().setTree(pulled, "shell");
          }
          lastSync = useStore.getState().fsVersion;

          if (res.out) {
            let out = res.out.replace(/\r?\n/g, "\r\n");
            if (!out.endsWith("\r\n")) out += "\r\n";
            if (out.length > 200000) out = out.slice(0, 200000) + `\r\n${DIM}… output truncated${RST}\r\n`;
            term.write(out);
          }
          if (res.clear) term.clear();
          if (res.open) useStore.getState().openFile(res.open);
          if (res.preview) useStore.setState({ bottomPanel: "preview" });

          // self-heal: if the wasm engine keeps failing, drop to QSH
          if (res.exit !== 0 && res.out.includes("wasm shell error")) {
            failStreak++;
            if (failStreak >= 3) {
              engine = forceFallback(makeHost());
              engineRef.current = engine;
              useStore.setState({ engineKind: engine.kind + " (fallback)" });
              term.write(`${DIM}engine switched to ${engine.kind}${RST}\r\n`);
              failStreak = 0;
            }
          } else failStreak = 0;
        }
        term.write(prompt(engine.cwd()));
      }
      setReady(true);
    })();

    const clickFocus = () => term.focus();
    hostRef.current?.addEventListener("mousedown", clickFocus);
    const ro = new ResizeObserver(() => { try { fit.fit(); } catch { /* detached */ } });
    ro.observe(hostRef.current);

    return () => {
      disposed = true;
      ddHolder.d?.dispose();
      ro.disconnect();
      hostRef.current?.removeEventListener("mousedown", clickFocus);
      term.dispose();
      termRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (visible) setTimeout(() => { try { fitRef.current?.fit(); } catch { /* noop */ } termRef.current?.focus(); }, 30);
  }, [visible]);

  if (termError) {
    return (
      <div className="absolute inset-0 grid place-items-center px-6">
        <div className="max-w-[380px] text-center anim-up">
          <div className="text-rose font-display font-semibold text-[13px] mb-1.5">Terminal renderer unavailable</div>
          <p className="text-[11.5px] font-mono text-ink3 break-all">{termError}</p>
        </div>
      </div>
    );
  }
  return <div ref={hostRef} className={"absolute inset-0 overflow-hidden " + (ready ? "" : "")} />;
}

// ── preview view ────────────────────────────────────────────────────────────
function PreviewView({ visible }: { visible: boolean }) {
  const nodes = useStore((s) => s.nodes);
  const fsVersion = useStore((s) => s.fsVersion);
  const [doc, setDoc] = useState<{ html: string; indexPath: string; inlined: string[] } | null>(null);
  const [width, setWidth] = useState<"full" | "mobile">("full");
  const [rev, setRev] = useState(0);

  useEffect(() => {
    if (!visible) return;
    const rebuild = () => setDoc(buildPreview(overlayNodes(useStore.getState().nodes)));
    const t = setTimeout(rebuild, 160);
    // also pick up live (unsaved) editor buffers while the pane is open
    const iv = setInterval(rebuild, 900);
    return () => { clearTimeout(t); clearInterval(iv); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fsVersion, visible]);

  const hasIndex = useMemo(() => Object.keys(nodes).some((k) => /(^|\/)index\.html$/.test(k)), [nodes]);

  if (!visible) return null;
  if (!hasIndex) {
    return (
      <div className="absolute inset-0 grid place-items-center text-center px-6">
        <div className="anim-up max-w-[380px]">
          <span className="inline-grid place-items-center h-12 w-12 rounded-xl bg-vio/12 text-vio mb-3"><Icon name="globe" size={22} /></span>
          <div className="font-display font-semibold text-[15px] text-ink">Nothing to preview yet</div>
          <p className="text-[12.5px] text-ink3 mt-1.5 leading-relaxed">
            The preview renders the workspace <span className="font-mono text-ink2">index.html</span> with local css/js inlined.
            Create one — or ask the agent to <span className="text-acc">build a landing page</span>, or reverse-engineer a live site.
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className="absolute inset-0 bg-bg0 flex">
      <div className={"mx-auto h-full transition-all duration-300 border-x border-line/60 " + (width === "mobile" ? "w-[375px]" : "w-full")}>
        {doc && (
          <iframe
            key={rev + doc.indexPath}
            title="qlues-preview"
            sandbox="allow-scripts allow-modals allow-forms allow-popups"
            srcDoc={doc.html}
            className="w-full h-full border-0 bg-white"
          />
        )}
      </div>
      <div className="absolute top-2 right-3 flex items-center gap-1 text-[10px] font-mono text-ink3 bg-bg1/90 border border-line rounded-md px-2 py-1">
        {doc ? `${display(doc.indexPath)} · ${doc.inlined.length} assets inlined` : "building…"}
      </div>
      <div className="absolute top-2 left-3 flex items-center gap-0.5 bg-bg1/90 border border-line rounded-md p-0.5">
        <IconBtn name="globe" title="Full width" size={13} active={width === "full"} onClick={() => setWidth("full")} />
        <IconBtn name="terminal" title="Mobile 375px" size={13} active={width === "mobile"} onClick={() => setWidth("mobile")} />
        <IconBtn name="refresh" title="Re-render" size={13} onClick={() => { setDoc(buildPreview(overlayNodes(useStore.getState().nodes))); setRev((r) => r + 1); }} />
        <IconBtn
          name="external" title="Open in new tab" size={13}
          onClick={() => {
            const d = buildPreview(overlayNodes(useStore.getState().nodes));
            if (!d) return;
            const url = URL.createObjectURL(new Blob([d.html], { type: "text/html" }));
            window.open(url, "_blank");
          }}
        />
      </div>
    </div>
  );
}

// ── container with tabs + resize ────────────────────────────────────────────
export function BottomPanels() {
  const bottomPanel = useStore((s) => s.bottomPanel);
  const set = useStore.setState;
  const engineKind = useStore((s) => s.engineKind);
  const [h, setH] = useState(250);
  const drag = useRef(false);

  useEffect(() => {
    const move = (e: PointerEvent) => { if (drag.current) setH(Math.min(Math.max(window.innerHeight - e.clientY - 26, 130), window.innerHeight * 0.66)); };
    const up = () => { drag.current = false; document.body.style.cursor = ""; };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
  }, []);

  const visible = bottomPanel !== null;

  return (
    <section className={"shrink-0 flex flex-col bg-bg1 border-t border-line relative " + (visible ? "" : "hidden")} style={{ height: h }}>
      <div
        className="absolute -top-[3px] left-0 right-0 h-[6px] cursor-row-resize z-10 hover:bg-acc/25 transition-colors"
        onPointerDown={(e) => { drag.current = true; document.body.style.cursor = "row-resize"; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
        title="Drag to resize"
      />
      <header className="h-8 shrink-0 flex items-center px-2 gap-1 border-b border-line/70">
        <TabBtn active={bottomPanel === "terminal"} onClick={() => set({ bottomPanel: "terminal" })} icon="terminal" label="Terminal">
          <span className={"ml-1 h-1.5 w-1.5 rounded-full " + (engineKind.includes("wasm") ? "bg-acc" : "bg-amb")} />
        </TabBtn>
        <TabBtn active={bottomPanel === "preview"} onClick={() => set({ bottomPanel: "preview" })} icon="globe" label="Preview" />
        <div className="flex-1" />
        {bottomPanel === "terminal" && (
          <span className="font-mono text-[10px] text-ink3 mr-1 hidden sm:block">{engineKind}</span>
        )}
        <IconBtn name="x" title="Hide panel (Ctrl+J)" size={12} onClick={() => set({ bottomPanel: null })} />
      </header>
      <div className="flex-1 min-h-0 relative">
        <div className={"absolute inset-0 " + (bottomPanel === "terminal" ? "" : "invisible")}>
          <TerminalView visible={bottomPanel === "terminal"} />
        </div>
        {bottomPanel === "preview" && <PreviewView visible />}
      </div>
    </section>
  );
}

function TabBtn({
  active, onClick, icon, label, children,
}: { active: boolean; onClick: () => void; icon: string; label: string; children?: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={
        "relative flex items-center gap-1.5 h-full px-2.5 font-display font-semibold text-[11.5px] tracking-wide cursor-pointer transition-colors " +
        (active ? "text-ink" : "text-ink3 hover:text-ink2")
      }
    >
      {active && <span className="absolute bottom-0 left-1.5 right-1.5 h-[2px] rounded-t bg-acc" />}
      <Icon name={icon} size={13} /> {label} {children}
    </button>
  );
}

import { useStore } from "../store";
import { Icon } from "./icons";
import { resolveAgent } from "../lib/ai";
import { AUTO_ID } from "../lib/agents";

export function StatusBar() {
  const engineKind = useStore((s) => s.engineKind);
  const nodes = useStore((s) => s.nodes);
  const mode = useStore((s) => s.mode);
  const agentId = useStore((s) => s.agentId);
  const cursor = useStore((s) => s.cursor);
  const active = useStore((s) => s.active);
  const dirty = useStore((s) => s.dirty);

  const files = Object.values(nodes).filter((n) => n.t === "f").length;
  const agent = resolveAgent(agentId, "");
  const wasm = engineKind.includes("wasm");

  return (
    <footer className="h-[26px] shrink-0 flex items-center gap-0 px-2 border-t border-line bg-bg1 text-[11px] font-mono text-ink3 select-none">
      <button
        className="flex items-center gap-1.5 h-full px-2 hover:bg-bg3 transition-colors cursor-pointer"
        onClick={() => useStore.setState({ bottomPanel: "terminal" })}
        title="Terminal engine"
      >
        <span className={"h-[7px] w-[7px] rounded-full " + (wasm ? "bg-acc" : "bg-amb")} />
        <span className={wasm ? "text-acc" : "text-amb"}>{engineKind}</span>
      </button>
      <span className="flex items-center gap-1 px-2">
        <Icon name="gitBranch" size={11} /> sandbox
      </span>
      <span className="hidden sm:flex items-center gap-1 px-2">
        <Icon name="files" size={11} /> {files} files
      </span>
      <span className="hidden lg:flex items-center gap-1 px-2 text-ink3/80">
        <Icon name="layers" size={11} /> vfs · two-way sync
      </span>

      <div className="flex-1" />

      {active && (
        <>
          <span className="px-2">Ln {cursor.ln}, Col {cursor.col}</span>
          <span className="hidden sm:inline px-2">Spaces: 2</span>
          <span className="hidden sm:inline px-2">UTF-8</span>
          <span className="px-2 text-ink2">{cursor.lang}</span>
          {dirty[active] && <span className="px-1.5 text-amb">● unsaved</span>}
        </>
      )}
      <button
        onClick={() => useStore.setState({ mode: mode === "ask" ? "build" : "ask" })}
        className={
          "flex items-center gap-1 px-2 h-full cursor-pointer transition-colors " +
          (mode === "build" ? "text-acc hover:bg-acc/10" : "text-sky hover:bg-sky/10")
        }
        title="Toggle agent mode"
      >
        <Icon name={mode === "build" ? "zap" : "chat"} size={11} /> {mode.toUpperCase()}
      </button>
      <button
        className="flex items-center gap-1.5 px-2 h-full hover:bg-bg3 transition-colors cursor-pointer max-w-[180px]"
        onClick={() => useStore.setState({ sidePanel: "agents", chatOpen: true })}
        title="Active agent"
      >
        <span className="h-[6px] w-[6px] rounded-full" style={{ background: agent.cat.color }} />
        <span className="truncate text-ink2">{agentId === AUTO_ID ? "Auto-router" : agent.name}</span>
      </button>
      <span className="hidden md:flex items-center gap-1 px-2 text-ink3/70">qlues 1.0</span>
    </footer>
  );
}

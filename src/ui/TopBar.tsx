import { useStore } from "../store";
import { Icon } from "./icons";
import { IconBtn, Seg } from "./bits";
import { resolveAgent } from "../lib/ai";
import { AGENT_COUNT, AUTO_ID } from "../lib/agents";

export function TopBar() {
  const mode = useStore((s) => s.mode);
  const set = useStore.setState;
  const agentId = useStore((s) => s.agentId);
  const chatOpen = useStore((s) => s.chatOpen);
  const sidePanel = useStore((s) => s.sidePanel);
  const bottomPanel = useStore((s) => s.bottomPanel);
  const engineKind = useStore((s) => s.engineKind);
  const agent = resolveAgent(agentId, "");

  return (
    <header className="h-11 shrink-0 flex items-center gap-3 px-3 border-b border-line bg-bg1 relative z-20">
      {/* brand */}
      <div className="flex items-center gap-2 pr-1">
        <span className="text-acc"><Icon name="logo" size={22} strokeWidth={1.8} /></span>
        <span className="font-display font-bold text-[15px] tracking-[0.14em] text-ink">QLUES</span>
        <span className="font-mono text-[9.5px] text-ink3 border border-line2 rounded px-1.5 py-0.5 -ml-0.5 mt-0.5">web-ide 1.0</span>
      </div>

      <div className="divider-v h-5" />

      {/* workspace */}
      <div className="hidden md:flex items-center gap-1.5 text-[12px] text-ink2 min-w-0">
        <Icon name="folder" size={13} className="text-amb/80" />
        <span className="truncate font-medium text-ink/90">sandbox-workspace</span>
        <span className="font-mono text-[10px] text-ink3">· persisted locally</span>
      </div>

      <div className="flex-1" />

      {/* mode switch */}
      <div className="flex items-center gap-2">
        <span className="hidden lg:block font-mono text-[10px] text-ink3 uppercase tracking-[0.14em]">agent mode</span>
        <Seg
          value={mode}
          onChange={(m) => set({ mode: m })}
          options={[
            { v: "ask" as const, label: "Ask", title: "Ask mode — answers & explanations, never touches files" },
            { v: "build" as const, label: "Build", title: "Build mode — agents may create, edit and delete files" },
          ]}
        />
      </div>

      {/* active agent chip */}
      <button
        className="hoverable press hidden sm:flex items-center gap-2 h-7 pl-2 pr-2.5 rounded-md border border-line text-[12px] cursor-pointer"
        onClick={() => set({ sidePanel: "agents", chatOpen: true })}
        title="Change agent — 94 roles deployable on demand"
      >
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: agent.cat.color }} />
        <span className="text-ink2">{agentId === AUTO_ID ? "Auto-router" : agent.name}</span>
        <Icon name="users" size={13} className="text-ink3" />
      </button>

      <div className="divider-v h-5 hidden sm:block" />

      {/* engine + panels */}
      <div className="flex items-center gap-0.5">
        <div className="hidden xl:flex items-center gap-1.5 mr-1.5 pl-2 pr-2.5 h-6 rounded-full border border-line bg-bg0/60">
          <span className={"h-1.5 w-1.5 rounded-full " + (engineKind.includes("wasm") ? "bg-acc pulse-dot" : "bg-amb")} />
          <span className="font-mono text-[10px] text-ink2">{engineKind}</span>
        </div>
        <IconBtn
          name="panelLeft" title="Toggle sidebar (Ctrl+B)"
          active={!!sidePanel} onClick={() => set({ sidePanel: sidePanel ? null : "explorer" })}
        />
        <IconBtn
          name="panelBottom" title="Toggle bottom panel (Ctrl+J)"
          active={!!bottomPanel} onClick={() => set({ bottomPanel: bottomPanel ? null : "terminal" })}
        />
        <IconBtn
          name="chat" title="Toggle agent chat (Ctrl+L)"
          active={chatOpen} onClick={() => set({ chatOpen: !chatOpen })}
        />
        <IconBtn name="gear" title="Settings" active={sidePanel === "settings"} onClick={() => set({ sidePanel: "settings" })} />
      </div>

      <div className="hidden lg:flex items-center gap-1.5 pl-2 border-l border-line">
        <span className="font-mono text-[10px] text-ink3">{AGENT_COUNT} agents armed</span>
      </div>
    </header>
  );
}

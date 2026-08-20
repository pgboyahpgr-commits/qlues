import { useEffect, useMemo, useRef, useState } from "react";
import { useStore, ChatMsg } from "../store";
import { Icon } from "./icons";
import { IconBtn, Seg } from "./bits";
import { Markdown } from "../lib/md";
import { Action, Ctx, resolveAgent, runCoreAgent, streamRemote, parseActions, describeAction } from "../lib/ai";
import { CATEGORIES, AUTO_ID, AGENT_COUNT } from "../lib/agents";
import { diffStats } from "../lib/diff";
import { overlayNodes } from "./buffers";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function Chat() {
  const messages = useStore((s) => s.messages);
  const thinking = useStore((s) => s.thinking);
  const mode = useStore((s) => s.mode);
  const agentId = useStore((s) => s.agentId);
  const set = useStore.setState;
  const [input, setInput] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const stopFlag = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, thinking]);

  const autosize = () => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "0px";
    ta.style.height = Math.min(ta.scrollHeight, 160) + "px";
  };

  const send = async (raw?: string) => {
    const text = (raw ?? input).trim();
    const st = useStore.getState();
    if (!text || st.thinking) return;
    setInput("");
    requestAnimationFrame(autosize);

    st.pushMessage({ role: "user", text, mode: st.mode });
    const agent = resolveAgent(st.agentId, text);
    const asstId = st.pushMessage({
      role: "assistant", text: "", agentName: agent.routed ? `${agent.name} · auto-deployed` : agent.name,
      agentColor: agent.cat.color, mode: st.mode, streaming: true,
    });
    useStore.setState({ thinking: true });
    stopFlag.current = false;

    const ctx: Ctx = {
      mode: st.mode, agent, nodes: overlayNodes(st.nodes), activeFile: st.active, settings: st.settings,
      history: st.messages.filter((m) => !m.streaming && m.text).slice(-10).map((m) => ({ role: m.role, content: m.text })),
    };

    let full = "";
    let actions: Action[] = [];
    try {
      if (st.settings.useRemote && st.settings.baseUrl) {
        abortRef.current = new AbortController();
        full = await streamRemote(ctx, text, (f) => useStore.getState().updateMessage(asstId, { text: f }), abortRef.current.signal);
        const parsed = parseActions(full);
        full = parsed.clean;
        actions = parsed.actions;
      } else {
        const res = runCoreAgent(ctx, text);
        full = res.text;
        actions = res.actions;
        let i = 0;
        while (i < full.length && !stopFlag.current) {
          i += 2 + Math.floor(Math.random() * 5);
          useStore.getState().updateMessage(asstId, { text: full.slice(0, i) });
          await sleep(12);
        }
        if (stopFlag.current) full = full.slice(0, i) + "\n\n— *stopped*";
      }
      const upd = useStore.getState();
      upd.updateMessage(asstId, { text: full, streaming: false });
      if (actions.length && !stopFlag.current) {
        if (st.mode === "build") {
          const { results, snapshotId } = await upd.applyActions(actions);
          const meaningful = results.some((r) => r.ok && !/^(opened|ran)/.test(r.label));
          upd.updateMessage(asstId, { results, snapshotId: meaningful ? snapshotId : undefined });
          if (results.some((r) => r.ok)) upd.toast(`${results.filter((r) => r.ok).length} action${results.filter((r) => r.ok).length > 1 ? "s" : ""} applied to the workspace`, "ok");
        } else {
          upd.updateMessage(asstId, { actions });
        }
      }
    } catch (e) {
      const msg = (e as Error).message ?? String(e);
      useStore.getState().updateMessage(asstId, {
        text: full || `**Request failed** — ${msg}\n\nIf this is LM Studio or Ollama, make sure CORS is enabled (LM Studio: enable it in the server tab; Ollama: \`OLLAMA_ORIGINS=*\`). Or switch back to the on-device core in Settings.`,
        streaming: false, error: true,
      });
    }
    useStore.setState({ thinking: false });
    abortRef.current = null;
  };

  const agent = resolveAgent(agentId, "");

  return (
    <aside className="w-[352px] xl:w-[380px] shrink-0 border-l border-line bg-bg1 flex flex-col min-h-0 anim-slide-r max-md:fixed max-md:top-11 max-md:bottom-[26px] max-md:right-0 max-md:z-40 max-md:shadow-[-20px_0_60px_-20px_rgba(0,0,0,0.8)]">
      {/* header */}
      <header className="h-11 shrink-0 flex items-center gap-2 px-2.5 border-b border-line relative z-30">
        <span className="grid place-items-center h-6 w-6 rounded-md bg-acc/12 text-acc"><Icon name="bot" size={14} /></span>
        <button
          onClick={() => setPickerOpen((v) => !v)}
          className="hoverable press flex items-center gap-1.5 h-7 px-2 rounded-md border border-line cursor-pointer max-w-[150px]"
          title="Deploy an agent"
        >
          <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ background: agent.cat.color }} />
          <span className="text-[11.5px] text-ink2 truncate">{agentId === AUTO_ID ? "Auto-router" : agent.name}</span>
          <Icon name="chevronD" size={10} className="text-ink3" />
        </button>
        <div className="flex-1" />
        <Seg
          value={mode}
          onChange={(m) => set({ mode: m })}
          options={[{ v: "ask" as const, label: "Ask" }, { v: "build" as const, label: "Build" }]}
        />
        <IconBtn name="trash" title="Clear conversation" size={13} onClick={() => useStore.getState().clearMessages()} />
      </header>

      {pickerOpen && <AgentPicker onClose={() => setPickerOpen(false)} />}

      {/* messages */}
      <div ref={listRef} className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-4">
        {messages.length === 0 && <EmptyChat onPick={send} />}
        {messages.map((m) => <Message key={m.id} m={m} onApplyAll={(acts, id) => applyPending(acts, id)} />)}
        {thinking && (
          <div className="flex items-center gap-2 text-[11.5px] text-ink3 anim-fade">
            <span className="flex gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-acc pulse-dot" />
              <span className="h-1.5 w-1.5 rounded-full bg-acc pulse-dot" style={{ animationDelay: "0.2s" }} />
              <span className="h-1.5 w-1.5 rounded-full bg-acc pulse-dot" style={{ animationDelay: "0.4s" }} />
            </span>
            {agent.name} is working…
            <button
              className="press ml-1 text-rose/80 hover:text-rose cursor-pointer font-display font-semibold text-[11px]"
              onClick={() => { stopFlag.current = true; abortRef.current?.abort(); }}
            >
              stop
            </button>
          </div>
        )}
      </div>

      {/* composer */}
      <div className="shrink-0 border-t border-line p-2.5">
        <div className="rounded-xl border border-line2 bg-bg2 focus-within:border-acc/50 transition-colors">
          <textarea
            id="qlues-chat-input"
            ref={taRef}
            rows={1}
            value={input}
            onChange={(e) => { setInput(e.target.value); autosize(); }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
            }}
            placeholder={mode === "build" ? "Brief the agent — it can edit the workspace…" : "Ask anything about the workspace…"}
            className="w-full resize-none bg-transparent px-3 pt-2.5 pb-1 text-[13px] text-ink placeholder:text-ink3 outline-none leading-relaxed"
          />
          <div className="flex items-center gap-2 px-2.5 pb-2">
            <span className={"font-mono text-[9.5px] uppercase tracking-[0.14em] " + (mode === "build" ? "text-acc" : "text-sky")}>
              {mode === "build" ? "build · writes enabled" : "ask · read-only"}
            </span>
            <span className="font-mono text-[9.5px] text-ink3 truncate flex-1">
              {useStore.getState().settings.useRemote ? useStore.getState().settings.model : "qlues-core · on-device"}
            </span>
            <button
              onClick={() => send()}
              disabled={!input.trim() || thinking}
              className="press grid place-items-center h-7 w-7 rounded-lg cursor-pointer transition-all disabled:opacity-30 disabled:cursor-not-allowed bg-acc text-bg0 hover:shadow-[0_0_18px_-2px_rgba(53,208,186,0.6)]"
              title="Send (Enter)"
            >
              <Icon name="send" size={14} />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}

async function applyPending(actions: Action[], msgId: string) {
  const st = useStore.getState();
  const { results, snapshotId } = await st.applyActions(actions);
  const meaningful = results.some((r) => r.ok && !/^(opened|ran)/.test(r.label));
  st.updateMessage(msgId, { actions: undefined, results, snapshotId: meaningful ? snapshotId : undefined });
  st.toast("proposal applied to workspace", "ok");
}

// ── message ─────────────────────────────────────────────────────────────────
function Message({ m, onApplyAll }: { m: ChatMsg; onApplyAll: (a: Action[], id: string) => void }) {
  const set = useStore.setState;
  const [showDetail, setShowDetail] = useState<number | null>(null);
  if (m.role === "user") {
    return (
      <div className="flex justify-end anim-up">
        <div className="max-w-[86%] rounded-xl rounded-br-sm bg-bg3 border border-line2 px-3 py-2 text-[13px] text-ink leading-relaxed whitespace-pre-wrap">
          {m.text}
        </div>
      </div>
    );
  }
  return (
    <div className="flex gap-2.5 anim-up">
      <span
        className="grid place-items-center h-7 w-7 rounded-lg shrink-0 font-display font-bold text-[12px] mt-0.5"
        style={{ background: (m.agentColor ?? "#35d0ba") + "22", color: m.agentColor ?? "#35d0ba" }}
      >
        {(m.agentName ?? "Q").replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase() || "Q"}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 mb-1">
          <span className="font-display font-semibold text-[12px] text-ink">{m.agentName ?? "Qlues Core"}</span>
          <span className={"font-mono text-[9px] uppercase tracking-[0.12em] px-1.5 py-px rounded " + (m.mode === "build" ? "bg-acc/12 text-acc" : "bg-sky/12 text-sky")}>
            {m.mode}
          </span>
          {m.error && <span className="font-mono text-[9px] uppercase tracking-[0.12em] px-1.5 py-px rounded bg-rose/12 text-rose">error</span>}
        </div>
        <div className="text-ink/90">
          <Markdown text={m.text} />
          {m.streaming && <span className="caret-blink text-acc font-bold">▍</span>}
        </div>

        {/* applied results */}
        {m.results && m.results.length > 0 && (
          <div className="mt-2 rounded-lg border border-line bg-bg2/70 overflow-hidden">
            {m.results.map((r, i) => {
              const stats = r.diff ? diffStats(r.diff) : null;
              return (
                <div key={i} className="flex items-center gap-2 px-2.5 py-1.5 border-b border-line/60 last:border-0">
                  <Icon name={r.ok ? "check" : "alert"} size={12} className={r.ok ? "text-acc" : "text-rose"} />
                  <span className="text-[11.5px] text-ink2 font-mono truncate flex-1">{r.label}</span>
                  {stats && (
                    <button
                      onClick={() => set({ diffView: { title: r.label, ops: r.diff! } })}
                      className="press font-mono text-[10px] cursor-pointer hover:underline"
                    >
                      <span className="text-lime">+{stats.add}</span> <span className="text-rose">−{stats.del}</span> diff
                    </button>
                  )}
                  {r.path && (
                    <button onClick={() => useStore.getState().openFile(r.path!)} className="press text-[10px] font-mono text-sky hover:underline cursor-pointer">
                      open
                    </button>
                  )}
                  {r.detail != null && (
                    <button onClick={() => setShowDetail(showDetail === i ? null : i)} className="press text-[10px] font-mono text-ink3 hover:text-ink cursor-pointer">
                      {showDetail === i ? "hide" : "output"}
                    </button>
                  )}
                </div>
              );
            })}
            {showDetail !== null && m.results[showDetail]?.detail != null && (
              <pre className="px-2.5 py-2 text-[10.5px] font-mono text-ink2 bg-bg0/70 max-h-40 overflow-auto whitespace-pre-wrap">{m.results[showDetail].detail}</pre>
            )}
            {m.snapshotId && (
              <div className="flex items-center justify-between px-2.5 py-1.5 bg-bg0/50">
                <span className="font-mono text-[9.5px] text-ink3 uppercase tracking-[0.12em]">checkpoint saved</span>
                <button
                  onClick={() => useStore.getState().undoMessage(m.snapshotId!)}
                  className="press flex items-center gap-1 text-[11px] font-display font-semibold text-amb hover:underline cursor-pointer"
                >
                  <Icon name="undo" size={11} /> undo changes
                </button>
              </div>
            )}
          </div>
        )}

        {/* pending proposal (ask mode) */}
        {m.actions && m.actions.length > 0 && (
          <div className="mt-2 rounded-lg border border-sky/35 bg-sky/5 overflow-hidden">
            <div className="px-2.5 py-1.5 flex items-center gap-1.5 border-b border-sky/20">
              <Icon name="info" size={12} className="text-sky" />
              <span className="text-[11px] font-display font-semibold text-sky">Proposal — Ask mode never writes on its own</span>
            </div>
            {m.actions.map((a, i) => (
              <div key={i} className="px-2.5 py-1.5 text-[11.5px] font-mono text-ink2 border-b border-line/50 last:border-0">
                {describeAction(a)}
              </div>
            ))}
            <button
              onClick={() => onApplyAll(m.actions!, m.id)}
              className="press w-full py-2 font-display font-semibold text-[12px] text-sky hover:bg-sky/10 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Icon name="play" size={12} /> Apply to workspace
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ── agent picker ────────────────────────────────────────────────────────────
function AgentPicker({ onClose }: { onClose: () => void }) {
  const agentId = useStore((s) => s.agentId);
  const [q, setQ] = useState("");
  const set = useStore.setState;
  const toast = useStore((s) => s.toast);
  const push = useStore((s) => s.pushMessage);

  const cats = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return CATEGORIES;
    return CATEGORIES
      .map((c) => ({ ...c, agents: c.agents.filter((a) => (a.name + a.tag).toLowerCase().includes(needle)) }))
      .filter((c) => c.agents.length);
  }, [q]);

  return (
    <>
      <div className="fixed inset-0 z-20" onClick={onClose} />
      <div className="absolute top-11 left-2 right-2 z-30 rounded-xl border border-line2 bg-bg2 shadow-[0_24px_60px_-16px_rgba(0,0,0,0.85)] anim-pop overflow-hidden">
        <div className="p-2 border-b border-line">
          <div className="relative">
            <Icon name="search" size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-ink3" />
            <input
              autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Deploy one of ${AGENT_COUNT} agents…`}
              className="w-full h-7 pl-6.5 pr-2 rounded-md bg-bg0 border border-line text-[12px] text-ink placeholder:text-ink3"
            />
          </div>
        </div>
        <div className="max-h-[46vh] overflow-y-auto p-1.5">
          <button
            onClick={() => { set({ agentId: AUTO_ID }); toast("Auto-router engaged — prompts route to the right pillar", "ok"); onClose(); }}
            className={"w-full flex items-center gap-2 px-2 py-1.5 rounded-md cursor-pointer hoverable " + (agentId === AUTO_ID ? "text-acc" : "text-ink2")}
          >
            <Icon name="zap" size={13} /> <span className="text-[12px] font-display font-semibold">Auto-router</span>
            {agentId === AUTO_ID && <Icon name="check" size={12} className="ml-auto" />}
          </button>
          {cats.map((c) => (
            <div key={c.id} className="mt-1">
              <div className="flex items-center gap-1.5 px-2 py-1">
                <span className="h-1 w-1 rounded-full" style={{ background: c.color }} />
                <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink3">{c.short}</span>
              </div>
              {c.agents.map((a) => (
                <button
                  key={a.id}
                  onClick={() => {
                    set({ agentId: a.id });
                    push({
                      role: "assistant", mode: useStore.getState().mode, agentName: a.name, agentColor: c.color,
                      text: `**${a.name}** on deck — ${a.tag.toLowerCase()}. What are we shipping?`,
                    });
                    onClose();
                  }}
                  className={"w-full flex items-center gap-2 px-2 py-1 rounded-md cursor-pointer hoverable text-left " + (agentId === a.id ? "text-acc" : "text-ink2")}
                >
                  <span className="text-[12px] truncate">{a.name}</span>
                  {agentId === a.id && <Icon name="check" size={12} className="ml-auto shrink-0" />}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

// ── empty state ─────────────────────────────────────────────────────────────
const SUGGESTIONS = [
  { icon: "zap", text: "build me a todo app", color: "#f5b84c" },
  { icon: "wand", text: "clone https://example.com", color: "#b48cff" },
  { icon: "code", text: "what files do we have?", color: "#6fb3ff" },
  { icon: "filePlus", text: "create src/api/client.ts", color: "#35d0ba" },
  { icon: "terminal", text: "run tree", color: "#a9cd7d" },
];

function EmptyChat({ onPick }: { onPick: (t: string) => void }) {
  return (
    <div className="anim-up pt-2">
      <div className="flex items-center gap-2.5 mb-3">
        <span className="grid place-items-center h-9 w-9 rounded-xl bg-acc/12 text-acc"><Icon name="bot" size={18} /></span>
        <div>
          <div className="font-display font-bold text-[14.5px] text-ink">Talk to the workspace</div>
          <div className="text-[11px] text-ink3">{AGENT_COUNT} agents · deployed only when the work needs them</div>
        </div>
      </div>
      <p className="text-[12.5px] text-ink2 leading-relaxed mb-3">
        In <span className="text-acc font-semibold">Build</span> mode I create, edit and delete files with checkpoints.
        In <span className="text-sky font-semibold">Ask</span> mode I only advise. Wire an LM Studio or any
        OpenAI-compatible model in Settings for full generative power.
      </p>
      <div className="flex flex-col gap-1.5">
        {SUGGESTIONS.map((s) => (
          <button
            key={s.text}
            onClick={() => onPick(s.text)}
            className="press group flex items-center gap-2.5 px-3 py-2 rounded-lg border border-line bg-bg2/60 hover:border-line2 hover:bg-bg2 cursor-pointer text-left transition-all"
          >
            <span style={{ color: s.color }}><Icon name={s.icon} size={14} /></span>
            <span className="font-mono text-[11.5px] text-ink2 group-hover:text-ink transition-colors">{s.text}</span>
            <Icon name="chevronR" size={11} className="text-ink3 ml-auto opacity-0 group-hover:opacity-100 transition-opacity" />
          </button>
        ))}
      </div>
    </div>
  );
}

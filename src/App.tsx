import { Suspense, lazy, useEffect } from "react";
import { useStore } from "./store";
import { TopBar } from "./ui/TopBar";
import { Sidebar } from "./ui/Sidebar";
import { BottomPanels } from "./ui/BottomPanels";

// Monaco is ~1MB — keep it out of the critical path
const EditorArea = lazy(() => import("./ui/EditorArea").then((m) => ({ default: m.EditorArea })));
import { Chat } from "./ui/Chat";
import { StatusBar } from "./ui/StatusBar";
import { Toasts } from "./ui/bits";

export default function App() {
  useEffect(() => {
    useStore.getState().hydrate();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const st = useStore.getState();
      const k = e.key.toLowerCase();
      if (e.shiftKey && k === "p") {
        e.preventDefault();
        useStore.setState({ paletteOpen: st.paletteOpen ? null : "cmd" });
      } else if (!e.shiftKey && k === "p") {
        e.preventDefault();
        useStore.setState({ paletteOpen: st.paletteOpen ? null : "file" });
      } else if (k === "b") {
        e.preventDefault();
        useStore.setState({ sidePanel: st.sidePanel ? null : "explorer" });
      } else if (k === "j") {
        e.preventDefault();
        useStore.setState({ bottomPanel: st.bottomPanel ? null : "terminal" });
      } else if (e.key === "`") {
        e.preventDefault();
        useStore.setState({ bottomPanel: "terminal" });
      } else if (k === "l") {
        e.preventDefault();
        useStore.setState({ chatOpen: true });
        setTimeout(() => (document.getElementById("qlues-chat-input") as HTMLTextAreaElement | null)?.focus(), 40);
      } else if (k === "s") {
        // monaco handles its own save; swallow the browser dialog when editor unfocused
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag !== "TEXTAREA" || !(e.target as HTMLElement).closest(".monaco-editor")) e.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const chatOpen = useStore((s) => s.chatOpen);

  return (
    <div className="h-screen flex flex-col bg-bg0 text-ink font-body overflow-hidden">
      <TopBar />
      <div className="flex-1 flex min-h-0">
        <Sidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <Suspense
            fallback={
              <div className="flex-1 grid place-items-center bg-bg1">
                <div className="text-center anim-fade">
                  <div className="font-display font-bold tracking-[0.22em] text-[17px] text-ink mb-3">
                    QL<span className="text-acc">U</span>ES
                  </div>
                  <div className="font-mono text-[11px] text-ink3">loading editor engine…</div>
                </div>
              </div>
            }
          >
            <EditorArea />
          </Suspense>
          <BottomPanels />
        </div>
        {chatOpen && <Chat />}
      </div>
      <StatusBar />
      <Toasts />
    </div>
  );
}

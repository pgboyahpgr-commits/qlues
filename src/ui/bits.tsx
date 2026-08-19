import React, { useEffect } from "react";
import { useStore } from "../store";
import { Icon } from "./icons";

export function IconBtn({
  name, title, onClick, active = false, size = 15, className = "",
}: { name: string; title: string; onClick?: () => void; active?: boolean; size?: number; className?: string }) {
  return (
    <button
      title={title} aria-label={title} onClick={onClick}
      className={
        "hoverable press grid place-items-center h-7 w-7 rounded-md cursor-pointer " +
        (active ? "text-acc bg-acc/10" : "text-ink2 hover:text-ink") + " " + className
      }
    >
      <Icon name={name} size={size} />
    </button>
  );
}

export function Seg<T extends string>({
  value, onChange, options, size = "sm",
}: { value: T; onChange: (v: T) => void; options: { v: T; label: React.ReactNode; title?: string }[]; size?: "sm" | "md" }) {
  return (
    <div className={"flex items-center rounded-lg border border-line bg-bg0/70 p-0.5 gap-0.5 " + (size === "md" ? "h-8" : "h-7")}>
      {options.map((o) => (
        <button
          key={o.v} title={o.title} onClick={() => onChange(o.v)}
          className={
            "press rounded-[6px] font-display font-semibold tracking-wide cursor-pointer transition-all duration-150 " +
            (size === "md" ? "px-3 text-[12px]" : "px-2.5 text-[11px]") + " " +
            (value === o.v
              ? o.v === "build" ? "bg-acc text-bg0 shadow-[0_0_14px_-2px_rgba(53,208,186,0.5)]"
              : o.v === "ask" ? "bg-sky text-bg0 shadow-[0_0_14px_-2px_rgba(111,179,255,0.5)]"
              : "bg-bg4 text-ink"
              : "text-ink2 hover:text-ink")
          }
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      onClick={() => onChange(!on)} role="switch" aria-checked={on}
      className="flex items-center gap-2 cursor-pointer group"
    >
      <span className={"relative w-8 h-[18px] rounded-full transition-colors duration-200 " + (on ? "bg-acc/80" : "bg-bg4 border border-line2")}>
        <span className={"absolute top-[2px] h-[14px] w-[14px] rounded-full bg-ink transition-all duration-200 " + (on ? "left-[16px] bg-bg0" : "left-[2px] bg-ink3 group-hover:bg-ink2")} />
      </span>
      {label && <span className="text-[12px] text-ink2 group-hover:text-ink transition-colors">{label}</span>}
    </button>
  );
}

export function Modal({
  open, onClose, title, children, width = 640,
}: { open: boolean; onClose: () => void; title: React.ReactNode; children: React.ReactNode; width?: number }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-bg0/70 anim-fade" onMouseDown={onClose}>
      <div
        className="anim-pop bg-bg2 border border-line2 rounded-xl shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] max-h-[82vh] flex flex-col overflow-hidden"
        style={{ width: `min(${width}px, 94vw)` }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-line">
          <div className="font-display font-semibold text-[13.5px] text-ink">{title}</div>
          <IconBtn name="x" title="Close" onClick={onClose} />
        </div>
        <div className="overflow-auto">{children}</div>
      </div>
    </div>
  );
}

export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  const dismiss = useStore((s) => s.dismissToast);
  return (
    <div className="fixed bottom-9 right-4 z-[60] flex flex-col gap-2 items-end pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={
            "anim-slide-r pointer-events-auto flex items-center gap-2.5 pl-3 pr-2 py-2 rounded-lg border shadow-[0_12px_32px_-10px_rgba(0,0,0,0.7)] text-[12.5px] max-w-[360px] " +
            (t.kind === "ok" ? "bg-bg2 border-acc/35 text-ink" : t.kind === "err" ? "bg-bg2 border-rose/40 text-ink" : "bg-bg2 border-line2 text-ink")
          }
        >
          <span className={t.kind === "ok" ? "text-acc" : t.kind === "err" ? "text-rose" : "text-sky"}>
            <Icon name={t.kind === "ok" ? "check" : t.kind === "err" ? "alert" : "info"} size={14} />
          </span>
          <span className="leading-snug">{t.msg}</span>
          {t.actionLabel && (
            <button
              className="press text-acc font-display font-semibold text-[11.5px] hover:underline cursor-pointer"
              onClick={() => { t.onAction?.(); dismiss(t.id); }}
            >
              {t.actionLabel}
            </button>
          )}
          <button className="text-ink3 hover:text-ink transition-colors cursor-pointer" onClick={() => dismiss(t.id)}>
            <Icon name="x" size={12} />
          </button>
        </div>
      ))}
    </div>
  );
}

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink3 px-1 mb-1.5">{children}</div>
  );
}

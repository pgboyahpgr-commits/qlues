// ── Qlues icon set — hand-drawn inline SVG, stroke-based ────────────────────
import React from "react";

const P: Record<string, React.ReactNode> = {
  logo: (
    <>
      <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 8l4 4.4L8 16.8" stroke="#35d0ba" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M13.4 16.8h4" stroke="#f5b84c" strokeWidth="2.1" strokeLinecap="round" />
    </>
  ),
  files: <><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h5L13 6.5h5.5A1.5 1.5 0 0 1 20 8v9.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5v-12z" /><path d="M4 9h16" opacity=".45" /></>,
  file: <><path d="M6.5 3.5h7L18 8v11a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5z" /><path d="M13.5 3.5V8H18" /></>,
  filePlus: <><path d="M6.5 3.5h7L18 8v11a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5z" /><path d="M13.5 3.5V8H18M11.5 12v5M9 14.5h5" /></>,
  folderPlus: <><path d="M4 6.5A1.5 1.5 0 0 1 5.5 5h4.6l2 2.5h6.4A1.5 1.5 0 0 1 20 9v8.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5v-11z" /><path d="M12 11.5v4.5M9.75 13.75h4.5" /></>,
  folder: <path d="M4 6.5A1.5 1.5 0 0 1 5.5 5h4.6l2 2.5h6.4A1.5 1.5 0 0 1 20 9v8.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5v-11z" />,
  folderOpen: <><path d="M4 6.5A1.5 1.5 0 0 1 5.5 5h4.6l2 2.5h6.4A1.5 1.5 0 0 1 20 9v1.5H6.8a2 2 0 0 0-1.9 1.4L4 15V6.5z" /><path d="M5.6 18.5 7.2 12a1.5 1.5 0 0 1 1.5-1.1h9.9a1.4 1.4 0 0 1 1.3 1.8l-1.5 5a1.5 1.5 0 0 1-1.4 1H7a1.5 1.5 0 0 1-1.4-1.2z" /></>,
  chevronR: <path d="M9.5 6.5 15 12l-5.5 5.5" />,
  chevronD: <path d="M6.5 9.5 12 15l5.5-5.5" />,
  terminal: <><path d="M5 6.5 10.5 12 5 17.5" /><path d="M12.5 17.5h6.5" /></>,
  globe: <><circle cx="12" cy="12" r="8" /><path d="M4 12h16M12 4c2.6 2.3 3.9 4.9 3.9 8s-1.3 5.7-3.9 8c-2.6-2.3-3.9-4.9-3.9-8S9.4 6.3 12 4z" /></>,
  chat: <><path d="M4.5 6.5A2 2 0 0 1 6.5 4.5h11a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H10l-4 3.5v-3.5h-.5a2 2 0 0 1-1-1.8v-7z" /><path d="M8.5 9h7M8.5 12h4.5" opacity=".55" /></>,
  users: <><circle cx="9" cy="8.5" r="3" /><path d="M3.5 19c.6-3.1 2.7-4.8 5.5-4.8s4.9 1.7 5.5 4.8" /><circle cx="16.6" cy="9.5" r="2.3" /><path d="M15.7 14.4c2.3.2 4 1.7 4.6 4.1" /></>,
  bot: <><rect x="5" y="7.5" width="14" height="10" rx="2.5" /><path d="M12 4.5v3M9.5 4.5h5" /><circle cx="9.3" cy="12" r="1.1" fill="currentColor" stroke="none" /><circle cx="14.7" cy="12" r="1.1" fill="currentColor" stroke="none" /><path d="M9.5 15h5" opacity=".55" /></>,
  gear: <><circle cx="12" cy="12" r="3.1" /><path d="M12 3.8v2.3M12 17.9v2.3M3.8 12h2.3M17.9 12h2.3M6.2 6.2l1.6 1.6M16.2 16.2l1.6 1.6M17.8 6.2l-1.6 1.6M7.8 16.2l-1.6 1.6" /></>,
  x: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  trash: <><path d="M5 7h14M9.5 7V5.2A1.2 1.2 0 0 1 10.7 4h2.6a1.2 1.2 0 0 1 1.2 1.2V7" /><path d="M6.5 7l.8 11.3a1.7 1.7 0 0 0 1.7 1.7h6a1.7 1.7 0 0 0 1.7-1.7L17.5 7" /><path d="M10.2 10.5v5M13.8 10.5v5" opacity=".55" /></>,
  pencil: <><path d="M5 19l.9-3.6L15.6 5.7a1.6 1.6 0 0 1 2.3 0l.4.4a1.6 1.6 0 0 1 0 2.3L8.6 18.1 5 19z" /><path d="M13.8 7.5l2.7 2.7" opacity=".55" /></>,
  copy: <><rect x="8.5" y="8.5" width="11" height="11" rx="1.8" /><path d="M5.5 14.5h-.3A1.7 1.7 0 0 1 3.5 12.8V5.2a1.7 1.7 0 0 1 1.7-1.7h7.6a1.7 1.7 0 0 1 1.7 1.7v.3" /></>,
  check: <path d="M5 12.5 10 17.5 19 7" />,
  undo: <><path d="M7.5 6 4 9.5 7.5 13" /><path d="M4 9.5h10a5.5 5.5 0 0 1 0 11h-4" /></>,
  play: <path d="M8 5.5v13l10-6.5-10-6.5z" />,
  save: <><path d="M5 5h11l3 3v11a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19V6.5A1.5 1.5 0 0 1 6.5 5z" /><path d="M8 5v4.5h7V5M8 19.5v-6h8v6" /></>,
  panelBottom: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M3.5 14h17" /></>,
  panelLeft: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M9.5 4.5v15" /></>,
  clone: <><circle cx="6.5" cy="6.5" r="2.5" /><circle cx="6.5" cy="17.5" r="2.5" /><circle cx="17.5" cy="12" r="2.5" /><path d="M8.6 7.8c3.4 1.5 5 2.6 6.4 3.4M8.6 16.2c3.4-1.5 5-2.6 6.4-3.4" /></>,
  cpu: <><rect x="6.5" y="6.5" width="11" height="11" rx="2" /><rect x="10" y="10" width="4" height="4" /><path d="M9 3.5v3M15 3.5v3M9 17.5v3M15 17.5v3M3.5 9h3M3.5 15h3M17.5 9h3M17.5 15h3" /></>,
  zap: <path d="M12.5 3.5 5.5 13.5h5l-1 7 7.5-10.5h-5l.5-6.5z" />,
  send: <><path d="M4 11.5 19.5 4 14 19.5l-3.6-6.1L4 11.5z" /><path d="M10.4 13.4 19.5 4" opacity=".55" /></>,
  refresh: <><path d="M19 12a7 7 0 1 1-2-4.9" /><path d="M19 4v3.5h-3.5" /></>,
  download: <><path d="M12 4v10M8 10.5l4 4 4-4" /><path d="M4.5 16.5v2A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-2" /></>,
  external: <><path d="M9 5H6a1.5 1.5 0 0 0-1.5 1.5V18A1.5 1.5 0 0 0 6 19.5h11.5A1.5 1.5 0 0 0 19 18v-3" /><path d="M13.5 4.5H19.5V10.5M19 5 11 13" /></>,
  book: <><path d="M5 5.5A1.5 1.5 0 0 1 6.5 4H19v14.5H6.5A1.5 1.5 0 0 0 5 20V5.5z" /><path d="M5 18.5A1.5 1.5 0 0 1 6.5 17H19" /><path d="M9 8.5h6M9 11.5h4" opacity=".55" /></>,
  layers: <><path d="M12 3.5 20.5 8 12 12.5 3.5 8 12 3.5z" /><path d="M4 12l8 4.3L20 12M4 16l8 4.3L20 16" opacity=".6" /></>,
  alert: <><path d="M12 4 2.8 19.5h18.4L12 4z" /><path d="M12 10v4.2" /><circle cx="12" cy="16.8" r="0.4" fill="currentColor" /></>,
  info: <><circle cx="12" cy="12" r="8.2" /><path d="M12 11v5" /><circle cx="12" cy="8" r="0.5" fill="currentColor" /></>,
  command: <path d="M9 9h6v6H9zM9 9H7a2 2 0 1 1 2-2v2zm6 0h2a2 2 0 1 0-2-2v2zM9 15H7a2 2 0 1 0 2 2v-2zm6 0h2a2 2 0 1 1-2 2v-2z" />,
  key: <><circle cx="8" cy="14.5" r="4" /><path d="M11 11.5 19.5 3M16 6.5l2.5 2.5M13.5 9l2 2" /></>,
  flask: <><path d="M9.5 3.5h5M10.5 3.5v5.2L4.8 18a1.8 1.8 0 0 0 1.6 2.5h11.2a1.8 1.8 0 0 0 1.6-2.5l-5.7-9.3V3.5" /><path d="M7.5 14.5h9" opacity=".55" /></>,
  pen: <><path d="M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19l-4 1z" /><path d="M14.5 6.5l3 3" opacity=".55" /></>,
  compass: <><circle cx="12" cy="12" r="8.2" /><path d="M15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5z" /></>,
  code: <><path d="M8.5 7 4 12l4.5 5M15.5 7 20 12l-4.5 5" /><path d="M13.2 5 10.8 19" opacity=".55" /></>,
  orbit: <><circle cx="12" cy="12" r="3.2" /><path d="M18.8 7.6c1.6 2.7.6 6.4-2.4 9.4s-6.7 4-9.4 2.4M5.2 16.4C3.6 13.7 4.6 10 7.6 7s6.7-4 9.4-2.4" opacity=".7" /></>,
  split: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M12 4.5v15" /></>,
  sparkle: <><path d="M12 4c.6 3.6 2 5.4 5.5 6-3.5.6-4.9 2.4-5.5 6-.6-3.6-2-5.4-5.5-6 3.5-.6 4.9-2.4 5.5-6z" /><path d="M18.5 14.5c.3 1.8 1 2.7 2.7 3-1.7.3-2.4 1.2-2.7 3-.3-1.8-1-2.7-2.7-3 1.7-.3 2.4-1.2 2.7-3z" opacity=".6" /></>,
  dot: <circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" />,
  search: <><circle cx="10.5" cy="10.5" r="6" /><path d="M15.2 15.2 20 20" /></>,
  wand: <><path d="M5 19 15.5 8.5M14 4.5l.7 2.3 2.3.7-2.3.7-.7 2.3-.7-2.3-2.3-.7 2.3-.7.7-2.3zM19.5 10l.5 1.5 1.5.5-1.5.5-.5 1.5-.5-1.5L17 12l1.5-.5.5-1.5zM8 4l.4 1.4L9.8 6l-1.4.4L8 7.8 7.6 6.4 6.2 6l1.4-.6L8 4z" /></>,
  database: <><ellipse cx="12" cy="6" rx="7.5" ry="2.8" /><path d="M4.5 6v12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8V6" /><path d="M4.5 12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8" opacity=".55" /></>,
  shield: <><path d="M12 3.5 19 6v6c0 4.4-2.9 7.4-7 8.5-4.1-1.1-7-4.1-7-8.5V6l7-2.5z" /><path d="M9 11.8l2.2 2.2 4-4.5" /></>,
  plus: <path d="M12 5.5v13M5.5 12h13" />,
  minus: <path d="M5.5 12h13" />,
  eye: <><path d="M3.5 12S6.5 6.5 12 6.5 20.5 12 20.5 12 17.5 17.5 12 17.5 3.5 12 3.5 12z" /><circle cx="12" cy="12" r="2.6" /></>,
  stop: <rect x="7" y="7" width="10" height="10" rx="1.5" />,
  gitBranch: <><circle cx="7" cy="6" r="2.2" /><circle cx="7" cy="18" r="2.2" /><circle cx="17" cy="8" r="2.2" /><path d="M7 8.2v7.6M17 10.2c0 3-2.5 4-6 4.3" /></>,
  cloud: <path d="M7 18.5a4 4 0 0 1-.6-7.9 5.5 5.5 0 0 1 10.7-1.2A4.4 4.4 0 0 1 16.8 18.5H7z" />,
};

export function Icon({
  name, size = 16, className = "", strokeWidth = 1.6,
}: { name: string; size?: number; className?: string; strokeWidth?: number }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
      className={"shrink-0 " + className} aria-hidden
    >
      {P[name] ?? P.file}
    </svg>
  );
}

export const FILE_COLORS: Record<string, string> = {
  ts: "#6fb3ff", tsx: "#6fb3ff", js: "#f5b84c", jsx: "#f5b84c", mjs: "#f5b84c",
  json: "#f5b84c", html: "#f0955a", htm: "#f0955a", css: "#b48cff", scss: "#b48cff",
  md: "#8fa1b9", py: "#a9cd7d", svg: "#f27080", txt: "#8fa1b9",
};

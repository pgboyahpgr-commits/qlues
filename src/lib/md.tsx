// ── compact markdown renderer (safe by construction: React text nodes) ──────
import React, { useState } from "react";

function Inline({ text }: { text: string }) {
  const nodes: React.ReactNode[] = [];
  // tokenize: `code`, **bold**, *italic*, [text](url)
  const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*]+\*)|(\[[^\]]+\]\([^)]+\))/g;
  let last = 0, m: RegExpExecArray | null, k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("`")) nodes.push(
      <code key={k++} className="font-mono text-[0.85em] text-amb bg-amb/10 border border-amb/15 rounded-[4px] px-1 py-px">{tok.slice(1, -1)}</code>
    );
    else if (tok.startsWith("**")) nodes.push(<strong key={k++} className="font-semibold text-ink">{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith("[")) {
      const mm = /\[([^\]]+)\]\(([^)]+)\)/.exec(tok)!;
      nodes.push(<a key={k++} href={mm[2]} target="_blank" rel="noreferrer" className="text-acc underline decoration-acc/40 hover:decoration-acc">{mm[1]}</a>);
    } else nodes.push(<em key={k++}>{tok.slice(1, -1)}</em>);
    last = m.index + tok.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return <>{nodes}</>;
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="my-2 rounded-lg border border-line bg-bg0/80 overflow-hidden anim-fade">
      <div className="flex items-center justify-between px-3 py-1.5 bg-bg2 border-b border-line">
        <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-ink3">{lang || "code"}</span>
        <button
          className="font-mono text-[10.5px] text-ink2 hover:text-acc transition-colors cursor-pointer"
          onClick={() => {
            navigator.clipboard?.writeText(code).catch(() => {});
            setCopied(true); setTimeout(() => setCopied(false), 1400);
          }}
        >
          {copied ? "copied ✓" : "copy"}
        </button>
      </div>
      <pre className="p-3 overflow-x-auto font-mono text-[12.5px] leading-relaxed text-ink">{code}</pre>
    </div>
  );
}

export function Markdown({ text }: { text: string }) {
  const parts = text.split(/```/);
  const out: React.ReactNode[] = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (i % 2 === 1) {
      const nl = part.indexOf("\n");
      const lang = nl < 0 ? part.trim() : part.slice(0, nl).trim();
      const code = nl < 0 ? "" : part.slice(nl + 1).replace(/\n$/, "");
      out.push(<CodeBlock key={i} lang={lang.replace(/^qlues:\w+\s*.*$/, "qlues-action")} code={code} />);
      continue;
    }
    const lines = part.split("\n");
    let list: { ordered: boolean; items: string[] } | null = null;
    const flush = (key: string) => {
      if (!list) return;
      out.push(
        list.ordered ? (
          <ol key={key} className="my-1.5 ml-5 list-decimal space-y-1 text-[13.5px] text-ink/90 marker:text-acc">
            {list.items.map((it, j) => <li key={j}><Inline text={it} /></li>)}
          </ol>
        ) : (
          <ul key={key} className="my-1.5 ml-5 list-disc space-y-1 text-[13.5px] text-ink/90 marker:text-acc">
            {list.items.map((it, j) => <li key={j}><Inline text={it} /></li>)}
          </ul>
        )
      );
      list = null;
    };
    lines.forEach((line, j) => {
      const key = `${i}-${j}`;
      const h = /^(#{1,4})\s+(.*)/.exec(line);
      const ul = /^\s*[-*]\s+(.*)/.exec(line);
      const ol = /^\s*\d+[.)]\s+(.*)/.exec(line);
      const q = /^>\s?(.*)/.exec(line);
      if (ul || ol) {
        if (!list || list.ordered !== !!ol) { flush(key + "-pre"); list = { ordered: !!ol, items: [] }; }
        list.items.push((ul || ol)![1]);
        return;
      }
      flush(key);
      if (!line.trim()) return;
      if (h) out.push(
        <div key={key} className={"font-display font-semibold text-ink mt-3 mb-1 " + (h[1].length <= 2 ? "text-[15.5px]" : "text-[14px]")}>
          <Inline text={h[2]} />
        </div>
      );
      else if (q) out.push(
        <div key={key} className="my-1.5 pl-3 border-l-2 border-acc/50 text-[13px] text-ink2 italic"><Inline text={q[1]} /></div>
      );
      else if (/^(-{3,}|\*{3,})$/.test(line.trim())) out.push(<hr key={key} className="my-3 border-line" />);
      else out.push(<p key={key} className="my-1.5 text-[13.5px] leading-relaxed text-ink/90"><Inline text={line} /></p>);
    });
    flush(`${i}-end`);
  }
  return <div>{out}</div>;
}

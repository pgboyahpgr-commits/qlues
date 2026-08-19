// ── Qlues reverse-engineering engine ────────────────────────────────────────
// Decomposes a website (URL or pasted HTML) into an editable project:
// structure → index.html, styles → css/styles.css, behavior → js/app.js,
// plus a CLONE_REPORT.md blueprint of everything extracted.

import { Nodes, writeFile } from "./fs";

export type CloneStats = {
  source: string;
  bytes: number;
  elements: number;
  stylesExtracted: number;
  scriptsExtracted: number;
  externalCss: number;
  imagesKept: number;
};
export type CloneResult = { nodes: Nodes; stats: CloneStats };

const PROXIES = [
  (u: string) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
  (u: string) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`,
  (u: string) => `https://corsproxy.io/?url=${encodeURIComponent(u)}`,
];

export async function fetchPage(url: string): Promise<string> {
  let lastErr: unknown = null;
  for (const proxy of PROXIES) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 14000);
      const res = await fetch(proxy(url), { signal: ctrl.signal });
      clearTimeout(t);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      if (text && text.length > 40) return text;
      throw new Error("empty response");
    } catch (e) { lastErr = e; }
  }
  throw new Error(`Could not fetch ${url} through any CORS relay (${String((lastErr as Error)?.message ?? lastErr)}). Paste the page source instead.`);
}

const abs = (base: string, u: string) => { try { return new URL(u, base).href; } catch { return u; } };

export function decomposeHtml(rawHtml: string, sourceUrl: string, folder = "cloned-site"): CloneResult {
  const doc = new DOMParser().parseFromString(rawHtml, "text/html");
  const base = sourceUrl && /^https?:/i.test(sourceUrl) ? sourceUrl : undefined;
  const stats: CloneStats = {
    source: sourceUrl || "pasted HTML",
    bytes: new Blob([rawHtml]).size,
    elements: doc.querySelectorAll("*").length,
    stylesExtracted: 0, scriptsExtracted: 0, externalCss: 0, imagesKept: 0,
  };

  // 1. styles: <style> blocks out of the document
  const cssParts: string[] = [];
  doc.querySelectorAll("style").forEach((el) => {
    const t = el.textContent?.trim();
    if (t) { cssParts.push(`/* extracted inline <style> #${stats.stylesExtracted + 1} */\n${t}`); stats.stylesExtracted++; }
    el.remove();
  });

  // 2. external stylesheets → note them (best-effort fetch happens async by caller if desired)
  const remoteCss: string[] = [];
  doc.querySelectorAll('link[rel="stylesheet"]').forEach((el) => {
    const href = el.getAttribute("href");
    if (!href) { el.remove(); return; }
    if (base) el.setAttribute("href", abs(base, href));
    remoteCss.push(el.getAttribute("href")!);
    stats.externalCss++;
  });

  // 3. scripts: inline behavior → js/app.js, remote scripts absolutized
  const jsParts: string[] = [];
  doc.querySelectorAll("script").forEach((el) => {
    const src = el.getAttribute("src");
    if (src) {
      if (base) el.setAttribute("src", abs(base, src));
      return;
    }
    const t = el.textContent?.trim();
    el.remove();
    if (t) { jsParts.push(`/* ── extracted inline script #${stats.scriptsExtracted + 1} ── */\n${t}`); stats.scriptsExtracted++; }
  });

  // 4. assets: make URLs absolute so the clone renders standalone
  doc.querySelectorAll("img, source, video, audio").forEach((el) => {
    for (const attr of ["src", "srcset", "poster"]) {
      const v = el.getAttribute(attr);
      if (v && base && !/^(https?:|data:|\/\/)/i.test(v)) { el.setAttribute(attr, abs(base, v)); stats.imagesKept++; }
    }
  });
  doc.querySelectorAll("a").forEach((el) => {
    const v = el.getAttribute("href");
    if (v && base && !/^(https?:|mailto:|tel:|#|javascript:)/i.test(v)) el.setAttribute("href", abs(base, v));
  });

  // 5. reassemble a clean document wired to local files
  const head = doc.head;
  if (cssParts.length) {
    const link = doc.createElement("link");
    link.rel = "stylesheet"; link.href = "./css/styles.css";
    head.appendChild(link);
  }
  if (jsParts.length) {
    const s = doc.createElement("script");
    s.src = "./js/app.js";
    doc.body.appendChild(s);
  }
  // doctype + serialized html
  const indexHtml = "<!doctype html>\n" + doc.documentElement.outerHTML;

  const nodes: Nodes = {};
  writeFile(nodes, `${folder}/index.html`, indexHtml);
  if (cssParts.length) writeFile(nodes, `${folder}/css/styles.css`, cssParts.join("\n\n") + "\n");
  if (jsParts.length) writeFile(nodes, `${folder}/js/app.js`, jsParts.join("\n\n") + "\n");

  const report = `# Reverse-engineering report

| | |
| --- | --- |
| **Source** | ${stats.source} |
| **Size** | ${(stats.bytes / 1024).toFixed(1)} KB |
| **DOM elements** | ${stats.elements} |
| **Inline style blocks extracted** | ${stats.stylesExtracted} → \`css/styles.css\` |
| **External stylesheets kept** | ${stats.externalCss} |
| **Inline scripts extracted** | ${stats.scriptsExtracted} → \`js/app.js\` |
| **Asset URLs resolved** | ${stats.imagesKept} |

## Reconstructed project
\`\`\`
${folder}/
  index.html     structure, rewritten to reference local css/js
  css/styles.css every inline <style> block, in document order
  js/app.js      every inline <script>, in document order
\`\`\`

${remoteCss.length ? "## Remote stylesheets still linked\n" + remoteCss.map((u) => "- " + u).join("\n") + "\n" : ""}
Open \`${folder}/index.html\` and use the Preview pane — then edit anything and re-ship it.
`;
  writeFile(nodes, `${folder}/CLONE_REPORT.md`, report);
  return { nodes, stats };
}

// ── live preview: assembles workspace index.html into a sandboxed srcDoc ────
import { Nodes, readFile, walk, dirname, join, norm } from "./fs";

export type PreviewResult = { html: string; indexPath: string; inlined: string[] } | null;

export function buildPreview(nodes: Nodes): PreviewResult {
  const { files } = walk(nodes);
  const candidates = files.filter((f) => /(^|\/)index\.html$/.test(f));
  if (!candidates.length) return null;
  candidates.sort((a, b) => a.split("/").length - b.split("/").length);
  const indexPath = candidates[0];
  const base = dirname(indexPath);
  let html = readFile(nodes, indexPath) ?? "";
  const inlined: string[] = [];

  // inline local stylesheets
  html = html.replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi, (tag) => {
    const href = /href=["']([^"']+)["']/i.exec(tag)?.[1];
    if (!href || /^https?:|\/\//.test(href)) return tag;
    const p = norm(join(base, href.replace(/^\.\//, "")));
    const css = readFile(nodes, p);
    if (css == null) return tag;
    inlined.push(p);
    return `<style data-qlues-src="${p}">\n${css}\n</style>`;
  });
  // inline local scripts
  html = html.replace(/<script\b[^>]*src=["']([^"']+)["'][^>]*>\s*<\/script>/gi, (tag, src: string) => {
    if (/^https?:|\/\//.test(src)) return tag;
    const p = norm(join(base, src.replace(/^\.\//, "")));
    const js = readFile(nodes, p);
    if (js == null) return tag;
    inlined.push(p);
    return `<script data-qlues-src="${p}">\n${js}\n</script>`;
  });
  return { html, indexPath, inlined };
}

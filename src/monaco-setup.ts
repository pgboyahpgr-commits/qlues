// Slim Monaco: core editor API + Monarch tokenizers (no heavyweight language
// services), so the bundle stays fast and the build stays within memory.
import * as monaco from "monaco-editor/editor/editor.api";

import "monaco-editor/languages/definitions/typescript/register";
import "monaco-editor/languages/definitions/javascript/register";
import "monaco-editor/languages/definitions/css/register";
import "monaco-editor/languages/definitions/xml/register";
import "monaco-editor/languages/definitions/html/register";
import "monaco-editor/languages/definitions/markdown/register";
import "monaco-editor/languages/definitions/python/register";
import "monaco-editor/languages/definitions/shell/register";
import "monaco-editor/languages/definitions/yaml/register";
import "monaco-editor/languages/definitions/go/register";
import "monaco-editor/languages/definitions/rust/register";
import "monaco-editor/languages/definitions/java/register";
import "monaco-editor/languages/definitions/cpp/register";
import "monaco-editor/languages/definitions/sql/register";

// Monaco's background worker hosts language services (TS/CSS/HTML IntelliSense).
// The slim build we use ships none of those — and the dev-preview bundler cannot
// serve `?worker` imports from node_modules. So we hand Monaco a tiny, fully
// self-contained stub worker: zero network fetch, zero bundler magic, and the
// editor keeps every core feature (editing, Monarch highlighting, folding,
// find/replace, multi-cursor). If even Blob workers are blocked, Monaco simply
// runs worker-less.
const stubWorkerUrl = (() => {
  try {
    const src = "/* qlues editor worker stub */\nself.onmessage = function () {};";
    return URL.createObjectURL(new Blob([src], { type: "application/javascript" }));
  } catch {
    return null;
  }
})();

(self as unknown as { MonacoEnvironment: monaco.Environment }).MonacoEnvironment = {
  getWorker() {
    if (!stubWorkerUrl) throw new Error("workers are disabled in this environment");
    return new Worker(stubWorkerUrl);
  },
};

monaco.editor.defineTheme("qlues-dark", {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "comment", foreground: "5b6a82", fontStyle: "italic" },
    { token: "keyword", foreground: "35d0ba" },
    { token: "string", foreground: "a9cd7d" },
    { token: "string.escape", foreground: "6fb3ff" },
    { token: "number", foreground: "f5b84c" },
    { token: "regexp", foreground: "f27080" },
    { token: "operator", foreground: "8fa1b9" },
    { token: "delimiter", foreground: "8fa1b9" },
    { token: "identifier", foreground: "dce5f1" },
    { token: "type", foreground: "f0c674" },
    { token: "type.identifier", foreground: "f0c674" },
    { token: "function", foreground: "6fb3ff" },
    { token: "variable", foreground: "dce5f1" },
    { token: "constant", foreground: "f5b84c" },
    { token: "tag", foreground: "35d0ba" },
    { token: "attribute.name", foreground: "f5b84c" },
    { token: "attribute.value", foreground: "a9cd7d" },
  ],
  colors: {
    "editor.background": "#0b0f16",
    "editor.foreground": "#dce5f1",
    "editor.lineHighlightBackground": "#121927",
    "editor.selectionBackground": "#233450",
    "editorCursor.foreground": "#35d0ba",
    "editorLineNumber.foreground": "#3a4a63",
    "editorLineNumber.activeForeground": "#8fa1b9",
    "editorIndentGuide.background1": "#1a2331",
    "editor.selectionHighlightBackground": "#1d2b40",
    "editorWidget.background": "#10161f",
    "editorWidget.border": "#2b3850",
    "editorSuggestWidget.background": "#10161f",
    "editorSuggestWidget.selectedBackground": "#1b2534",
    "editorHoverWidget.background": "#10161f",
    "editorGutter.background": "#0b0f16",
    "minimap.background": "#0b0f16",
    "scrollbarSlider.background": "#26334a66",
    "editorBracketMatch.border": "#35d0ba88",
    "editorError.foreground": "#f27080",
    "editorWarning.foreground": "#f5b84c",
  },
});

// languages the slim build does not ship definitions for — register manually
// so createModel() can never throw on an unknown language id
const ensureLang = (id: string, monarch?: Record<string, unknown>) => {
  try {
    if (!monaco.languages.getLanguages().some((l) => l.id === id)) monaco.languages.register({ id });
    if (monarch) monaco.languages.setMonarchTokensProvider(id, monarch as never);
  } catch (e) {
    console.warn("[qlues] language registration skipped:", id, e);
  }
};
ensureLang("plaintext");
ensureLang("json", {
  tokenizer: {
    root: [
      [/"(?:[^"\\]|\\.)*"(?=\s*:)/, "attribute.name"],
      [/"(?:[^"\\]|\\.)*"/, "string"],
      [/-?\d+(\.\d+)?([eE][+-]?\d+)?/, "number"],
      [/\b(?:true|false|null)\b/, "keyword"],
      [/[{}[\]]/, "delimiter.bracket"],
      [/,|:/, "delimiter"],
    ],
  },
});

export const safeCreateModel = (content: string, lang: string, uri: monaco.Uri): monaco.editor.ITextModel => {
  try {
    return monaco.editor.createModel(content, lang, uri);
  } catch {
    return monaco.editor.createModel(content, "plaintext", uri);
  }
};

const LANG_BY_EXT: Record<string, string> = {
  ts: "typescript", tsx: "typescript", js: "javascript", jsx: "javascript",
  mjs: "javascript", cjs: "javascript", json: "json", html: "html", htm: "html",
  css: "css", scss: "css", less: "css", md: "markdown", markdown: "markdown",
  py: "python", rs: "rust", go: "go", sh: "shell", bash: "shell", yml: "yaml",
  yaml: "yaml", xml: "xml", svg: "xml", sql: "sql", java: "java", c: "cpp",
  cpp: "cpp", h: "cpp", txt: "plaintext",
};

export const langFor = (path: string): string => {
  const e = path.includes(".") ? path.split(".").pop()!.toLowerCase() : "";
  return LANG_BY_EXT[e] ?? "plaintext";
};

export const EDITOR_OPTIONS: monaco.editor.IStandaloneEditorConstructionOptions = {
  theme: "qlues-dark",
  fontFamily: "'JetBrains Mono', monospace",
  fontSize: 13,
  lineHeight: 21,
  minimap: { enabled: true, scale: 1, showSlider: "mouseover" },
  smoothScrolling: true,
  cursorBlinking: "smooth",
  cursorSmoothCaretAnimation: "on",
  renderLineHighlight: "all",
  padding: { top: 14, bottom: 24 },
  bracketPairColorization: { enabled: true },
  guides: { bracketPairs: true, indentation: true },
  scrollBeyondLastLine: false,
  wordWrap: "on",
  automaticLayout: false,
  tabSize: 2,
  stickyScroll: { enabled: true },
  overviewRulerBorder: false,
  hideCursorInOverviewRuler: true,
  scrollbar: { verticalScrollbarSize: 9, horizontalScrollbarSize: 9 },
};

export { monaco };

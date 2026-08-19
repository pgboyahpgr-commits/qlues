// ── QSH: the Qlues sandbox shell ────────────────────────────────────────────
// A POSIX-lite shell written in TypeScript that runs on the IDE's virtual
// filesystem. Serves as the guaranteed engine and the fallback when the
// WebAssembly bash cannot start.

import {
  Nodes, norm, join, dirname, basename, display, children, isDir, isFile,
  writeFile, mkdir, removePath, movePath, readFile, exists, walk,
} from "../lib/fs";
import { fetchPage } from "../lib/clone";

export type ShellHost = {
  getNodes: () => Nodes;
  commit: () => void;
  openFile: (path: string) => void;
  openPreview: () => void;
};

export type ExecResult = {
  out: string; exit: number;
  clear?: boolean; open?: string; preview?: boolean;
};

export interface ShellEngine {
  kind: string;
  run(cmd: string): Promise<ExecResult>;
  cwd(): string;
  complete(line: string): string[];
  beforeRun?(nodes: Nodes): void;   // push IDE fs into engine
  afterRun?(): Nodes | null;        // pull engine fs back into IDE
}

// ── ansi ────────────────────────────────────────────────────────────────────
const R = "\x1b[0m";
const c = {
  red: (s: string) => `\x1b[38;2;242;112;128m${s}${R}`,
  grn: (s: string) => `\x1b[38;2;169;205;125m${s}${R}`,
  amb: (s: string) => `\x1b[38;2;245;184;76m${s}${R}`,
  acc: (s: string) => `\x1b[38;2;53;208;186m${s}${R}`,
  sky: (s: string) => `\x1b[38;2;111;179;255m${s}${R}`,
  dim: (s: string) => `\x1b[38;2;91;106;130m${s}${R}`,
  bold: (s: string) => `\x1b[1m${s}${R}`,
  bacc: (s: string) => `\x1b[1;38;2;53;208;186m${s}${R}`,
};
const err = (s: string) => c.red(`qsh: ${s}`);

// ── tokenizer ───────────────────────────────────────────────────────────────
type Tok = { t: "w"; v: string; q: boolean } | { t: "op"; v: string };

function tokenize(s: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === "#" && (i === 0 || /\s/.test(s[i - 1]))) break;
    if (ch === "|" && s[i + 1] === "|") { toks.push({ t: "op", v: "||" }); i += 2; continue; }
    if (ch === "&" && s[i + 1] === "&") { toks.push({ t: "op", v: "&&" }); i += 2; continue; }
    if (ch === ">" && s[i + 1] === ">") { toks.push({ t: "op", v: ">>" }); i += 2; continue; }
    if ("|;<>".includes(ch)) { toks.push({ t: "op", v: ch }); i++; continue; }
    let v = "", q = false;
    while (i < s.length && !/[\s|;&<>]/.test(s[i])) {
      const k = s[i];
      if (k === "\\" && i + 1 < s.length) { v += s[i + 1]; i += 2; continue; }
      if (k === "'" || k === '"') {
        const e = s.indexOf(k, i + 1);
        if (e < 0) { v += s.slice(i + 1); i = s.length; } else { v += s.slice(i + 1, e); i = e + 1; }
        q = true; continue;
      }
      v += k; i++;
    }
    if (v) toks.push({ t: "w", v, q });
    else i++;
  }
  return toks;
}

type Cmd = { argv: { v: string; q: boolean }[]; redir: { op: string; file: string }[] };

function parseSegment(toks: Tok[]): Cmd | { listOp: string } | null {
  const cmd: Cmd = { argv: [], redir: [] };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.t === "op") {
      if (t.v === "&&" || t.v === "||" || t.v === ";") return { listOp: t.v };
      const nxt = toks[i + 1];
      if (nxt && nxt.t === "w") { cmd.redir.push({ op: t.v, file: nxt.v }); i++; }
    } else cmd.argv.push({ v: t.v, q: t.q });
  }
  return cmd.argv.length ? cmd : null;
}

const matchGlob = (pat: string, name: string) => {
  const re = new RegExp("^" + pat.split("").map((k) => (k === "*" ? ".*" : k === "?" ? "." : k.replace(/[.+^${}()|[\]\\]/g, "\\$&"))).join("") + "$");
  return re.test(name);
};

// ── engine ──────────────────────────────────────────────────────────────────
export function createQsh(host: ShellHost): ShellEngine {
  let cwd = "";
  const env: Record<string, string> = { USER: "guest", HOME: "/", SHELL: "/bin/qsh", TERM: "xterm-qlues" };
  const history: string[] = [];
  let lastExit = 0;
  const startedAt = Date.now();

  const rel = (p: string) => norm(join(cwd, p === "~" ? "" : p.replace(/^~\//, "")));

  const expand = (w: string) =>
    w
      .replace(/\$\?/g, String(lastExit))
      .replace(/\$\{(\w+)\}/g, (_, k) => env[k] ?? "")
      .replace(/\$(\w+)/g, (_, k) => env[k] ?? "")
      .replace(/^~/, "");

  const globArg = (w: string, quoted: boolean): string[] => {
    if (quoted || !/[*?]/.test(w)) return [w];
    const dir = rel(dirname(w));
    const base = basename(w);
    if (!isDir(host.getNodes(), dir) && dir !== "") return [w];
    const matches = children(host.getNodes(), dir).filter((p) => matchGlob(base, basename(p)));
    return matches.length ? matches.map((m) => (dirname(w) ? join(dirname(w), basename(m)) : basename(m))) : [w];
  };

  type Ctx = { out: string; err: string; exit: number; open?: string; preview?: boolean; clear?: boolean };
  const ok = (out = ""): Ctx => ({ out, err: "", exit: 0 });
  const fail = (msg: string, code = 1): Ctx => ({ out: "", err: msg, exit: code });

  // ── builtins ──────────────────────────────────────────────────────────────
  const builtins: Record<string, (a: string[], stdin: string) => Ctx | Promise<Ctx>> = {
    pwd: () => ok(display(cwd) + "\n"),
    cd: (a) => {
      const target = a[0] ? rel(a[0]) : "";
      if (target !== "" && !isDir(host.getNodes(), target)) return fail(`cd: no such directory: ${display(target)}`);
      cwd = target; return ok();
    },
    ls: (a) => {
      const flags = a.filter((x) => x.startsWith("-")).join("");
      const paths = a.filter((x) => !x.startsWith("-"));
      const all = flags.includes("a"), long = flags.includes("l");
      const nodes = host.getNodes();
      const show = (dir: string, label: string) => {
        let entries = children(nodes, dir);
        if (!all) entries = entries.filter((e) => !basename(e).startsWith("."));
        if (!entries.length) return long ? "" : "";
        if (long) {
          return label + entries.map((e) => {
            const n = nodes[e];
            const size = n.t === "f" ? n.c.length : 4096;
            const kind = n.t === "d" ? "drwxr-xr-x" : "-rw-r--r--";
            const name = n.t === "d" ? c.bacc(basename(e) + "/") : basename(e);
            return `${c.dim(kind)}  1 guest  qlues  ${String(size).padStart(6)}  Jan  1  ${name}`;
          }).join("\n") + "\n";
        }
        return label + entries.map((e) => (nodes[e].t === "d" ? c.bacc(basename(e) + "/") : basename(e))).join("  ") + "\n";
      };
      if (!paths.length) return ok(show(cwd, ""));
      let out = "";
      for (const p of paths) {
        const r = rel(p);
        if (isFile(nodes, r)) { out += basename(r) + "\n"; continue; }
        if (!isDir(nodes, r)) { return fail(`ls: cannot access '${p}': no such file or directory`); }
        out += show(r, paths.length > 1 ? c.amb(display(r) + ":") + "\n" : "");
      }
      return ok(out);
    },
    cat: (a, stdin) => {
      const nodes = host.getNodes();
      if (!a.length) return ok(stdin);
      let out = "";
      for (const p of a) {
        const r = rel(p);
        const content = readFile(nodes, r);
        if (content == null) return fail(`cat: ${p}: no such file`);
        out += content + (content.endsWith("\n") ? "" : "\n");
      }
      return ok(out);
    },
    echo: (a) => {
      const noNl = a[0] === "-n";
      const args = noNl ? a.slice(1) : a;
      return ok(args.join(" ") + (noNl ? "" : "\n"));
    },
    touch: (a) => {
      if (!a.length) return fail("touch: missing operand");
      const nodes = host.getNodes();
      for (const p of a) { const r = rel(p); if (!exists(nodes, r)) writeFile(nodes, r, ""); }
      host.commit(); return ok();
    },
    mkdir: (a) => {
      const dirs = a.filter((x) => !x.startsWith("-"));
      if (!dirs.length) return fail("mkdir: missing operand");
      const nodes = host.getNodes();
      try { for (const d of dirs) mkdir(nodes, rel(d)); } catch (e) { return fail((e as Error).message); }
      host.commit(); return ok();
    },
    rm: (a) => {
      const flags = a.filter((x) => x.startsWith("-")).join("");
      const paths = a.filter((x) => !x.startsWith("-"));
      if (!paths.length) return fail("rm: missing operand");
      const nodes = host.getNodes();
      for (const p of paths) {
        const r = rel(p);
        if (!exists(nodes, r)) { if (!flags.includes("f")) return fail(`rm: cannot remove '${p}': no such file or directory`); continue; }
        if (isDir(nodes, r) && !flags.includes("r")) return fail(`rm: cannot remove '${p}': is a directory (use -r)`);
        if (r === "") return fail("rm: refusing to remove workspace root");
        removePath(nodes, r);
      }
      host.commit(); return ok();
    },
    rmdir: (a) => {
      const nodes = host.getNodes();
      for (const p of a) {
        const r = rel(p);
        if (!isDir(nodes, r)) return fail(`rmdir: '${p}': not a directory`);
        if (children(nodes, r).length) return fail(`rmdir: '${p}': directory not empty`);
        removePath(nodes, r);
      }
      host.commit(); return ok();
    },
    cp: (a) => {
      const flags = a.filter((x) => x.startsWith("-")).join("");
      const args = a.filter((x) => !x.startsWith("-"));
      if (args.length < 2) return fail("cp: need source and destination");
      const [s, d] = args.map(rel);
      const nodes = host.getNodes();
      const content = readFile(nodes, s);
      if (content == null) return fail(`cp: '${args[0]}' is not a file (directory copy: use -r semantics via tar-less sandbox)`);
      const dest = isDir(nodes, d) ? join(d, basename(s)) : d;
      writeFile(nodes, dest, content);
      if (flags.includes("r") && isDir(nodes, s)) { /* flat sandbox: files only */ }
      host.commit(); return ok();
    },
    mv: (a) => {
      const args = a.filter((x) => !x.startsWith("-"));
      if (args.length < 2) return fail("mv: need source and destination");
      const [s, d] = args.map(rel);
      const nodes = host.getNodes();
      if (!exists(nodes, s)) return fail(`mv: cannot stat '${args[0]}': no such file`);
      const dest = isDir(nodes, d) ? join(d, basename(s)) : d;
      try { movePath(nodes, s, dest); } catch (e) { return fail((e as Error).message); }
      host.commit(); return ok();
    },
    tree: (a) => {
      const dir = a[0] ? rel(a[0]) : cwd;
      const nodes = host.getNodes();
      if (!isDir(nodes, dir) && dir !== "") return fail(`tree: '${a[0]}': not a directory`);
      const lines: string[] = [c.bacc(display(dir) || "/")];
      const rec = (d: string, pre: string) => {
        const ks = children(nodes, d);
        ks.forEach((k, i) => {
          const last = i === ks.length - 1;
          const name = basename(k);
          lines.push(pre + (last ? "└── " : "├── ") + (nodes[k].t === "d" ? c.bacc(name + "/") : name));
          if (nodes[k].t === "d") rec(k, pre + (last ? "    " : "│   "));
        });
      };
      rec(dir, "");
      const { files, dirs } = walk(nodes);
      lines.push("", c.dim(`${dirs.length} directories, ${files.length} files`));
      return ok(lines.join("\n") + "\n");
    },
    head: (a, stdin) => {
      let n = 10; const args = [...a];
      const i = args.indexOf("-n");
      if (i >= 0) { n = parseInt(args[i + 1], 10) || 10; args.splice(i, 2); }
      const text = args[0] ? readFile(host.getNodes(), rel(args[0])) ?? "" : stdin;
      if (args[0] && readFile(host.getNodes(), rel(args[0])) == null) return fail(`head: ${args[0]}: no such file`);
      return ok(text.split("\n").slice(0, n).join("\n") + "\n");
    },
    tail: (a, stdin) => {
      let n = 10; const args = [...a];
      const i = args.indexOf("-n");
      if (i >= 0) { n = parseInt(args[i + 1], 10) || 10; args.splice(i, 2); }
      const text = args[0] ? readFile(host.getNodes(), rel(args[0])) ?? "" : stdin;
      return ok(text.split("\n").slice(-n).join("\n") + "\n");
    },
    wc: (a, stdin) => {
      const args = a.filter((x) => !x.startsWith("-"));
      const text = args[0] ? readFile(host.getNodes(), rel(args[0])) ?? "" : stdin;
      const lines = text ? text.split("\n").length - (text.endsWith("\n") ? 1 : 0) : 0;
      return ok(`  ${lines}  ${text.split(/\s+/).filter(Boolean).length}  ${text.length}  ${args[0] ?? ""}\n`);
    },
    grep: (a, stdin) => {
      const flags = a.filter((x) => x.startsWith("-")).join("");
      const rest = a.filter((x) => !x.startsWith("-"));
      const pat = rest.shift();
      if (!pat) return fail("grep: missing pattern");
      let re: RegExp;
      try { re = new RegExp(pat, flags.includes("i") ? "i" : ""); } catch { re = new RegExp(pat.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), flags.includes("i") ? "i" : ""); }
      const nodes = host.getNodes();
      const targets: string[] = [];
      const collect = (dir: string) => {
        for (const k of children(nodes, dir)) {
          if (isDir(nodes, k)) collect(k);
          else targets.push(k);
        }
      };
      if (rest.length) {
        for (const p of rest) { const r = rel(p); if (isDir(nodes, r)) collect(r); else if (isFile(nodes, r)) targets.push(r); }
      } else if (stdin) {
        const out = stdin.split("\n").filter((l) => re.test(l) !== flags.includes("v")).join("\n");
        return ok(out ? out + "\n" : "");
      } else collect(cwd);
      const out: string[] = [];
      for (const f of targets) {
        const content = readFile(nodes, f);
        if (content == null) continue;
        content.split("\n").forEach((line, idx) => {
          if (re.test(line) !== flags.includes("v")) {
            const prefix = rest.length > 1 || flags.includes("r") ? c.sky(display(f)) + ":" : "";
            const num = flags.includes("n") ? c.dim(String(idx + 1)) + ":" : "";
            out.push(prefix + num + line.replace(re, (m) => c.amb(m)));
          }
        });
      }
      return ok(out.length ? out.join("\n") + "\n" : "", );
    },
    find: (a) => {
      const nodes = host.getNodes();
      const dir = a[0] && !a[0].startsWith("-") ? rel(a[0]) : cwd;
      const ni = a.indexOf("-name");
      const pat = ni >= 0 ? a[ni + 1]?.replace(/^["']|["']$/g, "") : "*";
      const out: string[] = [];
      const rec = (d: string) => {
        for (const k of children(nodes, d)) {
          if (matchGlob(pat, basename(k))) out.push(display(k));
          if (isDir(nodes, k)) rec(k);
        }
      };
      if (isDir(nodes, dir) || dir === "") rec(dir);
      return ok(out.join("\n") + (out.length ? "\n" : ""));
    },
    sort: (a, stdin) => {
      const text = a[0] ? readFile(host.getNodes(), rel(a[0])) ?? "" : stdin;
      return ok(text.split("\n").sort().join("\n") + "\n");
    },
    uniq: (_a, stdin) => ok(stdin.split("\n").filter((l, i, arr) => i === 0 || l !== arr[i - 1]).join("\n") + "\n"),
    rev: (_a, stdin) => ok(stdin.split("\n").map((l) => l.split("").reverse().join("")).join("\n") + "\n"),
    basename: (a) => ok((a[0] ? basename(a[0]) : "") + "\n"),
    dirname: (a) => ok(display(dirname(rel(a[0] ?? ""))) + "\n"),
    which: (a) => {
      if (!a[0]) return fail("which: missing command");
      if (builtins[a[0]]) return ok(`${a[0]}: qsh builtin\n`);
      return fail(`which: no ${a[0]} in (/bin/qsh)`);
    },
    env: () => ok(Object.entries(env).map(([k, v]) => `${k}=${v}`).join("\n") + "\n"),
    export: (a) => {
      for (const kv of a) { const i = kv.indexOf("="); if (i > 0) env[kv.slice(0, i)] = kv.slice(i + 1); }
      return ok();
    },
    unset: (a) => { for (const k of a) delete env[k]; return ok(); },
    date: () => ok(new Date().toString() + "\n"),
    whoami: () => ok("guest\n"),
    hostname: () => ok("qlues-sandbox\n"),
    uname: (a) => ok(a.includes("-a") ? "WebAssembly qlues-sandbox 1.0.0 wasm32-conch browser JavaScript\n" : "WebAssembly\n"),
    uptime: () => {
      const s = Math.floor((Date.now() - startedAt) / 1000);
      return ok(`up ${Math.floor(s / 60)}m ${s % 60}s, 1 user (guest), shell: qsh\n`);
    },
    history: () => ok(history.map((h, i) => `  ${String(i + 1).padStart(4)}  ${h}`).join("\n") + "\n"),
    true: () => ok(),
    false: () => ({ out: "", err: "", exit: 1 }),
    sleep: async (a) => {
      const ms = Math.min(parseFloat(a[0] ?? "1") * 1000 || 1000, 5000);
      await new Promise((r) => setTimeout(r, ms));
      return ok();
    },
    curl: async (a) => {
      const url = a.filter((x) => !x.startsWith("-"))[0];
      if (!url) return fail("curl: try 'curl <url>'");
      try {
        const text = await fetchPage(url);
        const trimmed = text.length > 4000 ? text.slice(0, 4000) + c.dim(`\n… [truncated ${text.length - 4000} bytes]`) : text;
        return ok(trimmed + "\n");
      } catch (e) { return fail((e as Error).message); }
    },
    open: (a) => {
      if (!a[0]) return fail("open: usage: open <file>");
      const r = rel(a[0]);
      if (!isFile(host.getNodes(), r)) return fail(`open: '${a[0]}' is not a file in the workspace`);
      return { out: c.dim(`opening ${display(r)} in editor…\n`), err: "", exit: 0, open: r };
    },
    edit: (a) => builtins.open(a, ""),
    preview: () => ({ out: c.dim("rendering workspace preview…\n"), err: "", exit: 0, preview: true }),
    qlues: () => {
      const { files, dirs } = walk(host.getNodes());
      const art = [
        c.bacc("   ▄▄▄▄  "),
        c.bacc(" ▄█") + c.amb("▀▀") + c.bacc("▀█▄ ") + "   " + c.bold("Q L U E S") + c.dim(" · ai-native web ide"),
        c.bacc(" █  ") + c.amb("▄▄") + c.bacc("  █ ") + `   engine     ${c.acc("wasm sandbox ready")}`,
        c.bacc(" ▀█▄▄▄█▀ ") + `   shell      ${c.acc("qsh 1.0")} (typescript, posix-lite)`,
        `           workspace  ${c.amb(String(files.length))} files · ${c.amb(String(dirs.length))} dirs`,
        `           cwd        ${c.sky(display(cwd))}`,
        `           uptime     ${Math.floor((Date.now() - startedAt) / 1000)}s in your browser tab`,
      ];
      return ok(art.join("\n") + "\n");
    },
    neofetch: (a) => builtins.qlues(a, ""),
    clear: () => ({ out: "", err: "", exit: 0, clear: true }),
    help: () => ok(
      c.bold("qsh") + " — qlues sandbox shell. Files live in the IDE workspace.\n\n" +
      c.acc("files   ") + " ls cd cat touch mkdir rm rmdir cp mv tree find head tail wc\n" +
      c.acc("text    ") + " echo grep sort uniq rev basename dirname\n" +
      c.acc("system  ") + " pwd env export unset date whoami uname uptime history clear\n" +
      c.acc("ide     ") + " open <file> · preview · qlues\n" +
      c.acc("network ") + " curl <url> (via CORS relay)\n\n" +
      c.dim("supports  pipes | · redirects > >> < · chains && || ; · globs * ? · $VARS · \"quotes\"\n")
    ),
    man: (a) => builtins.help(a, ""),
  };

  const sandboxNote = (name: string): Ctx => fail(
    `${name}: not available in the browser sandbox. ` +
    (name === "git" ? "The workspace is versioned by Qlues snapshots instead." : "Try 'help' for sandbox commands, or scaffold projects via the Build-mode agent."), 127
  );
  for (const name of ["node", "npm", "npx", "yarn", "pnpm", "python", "python3", "pip", "git", "docker", "ssh", "sudo", "apt", "brew"]) {
    builtins[name] = () => sandboxNote(name);
  }
  builtins.chmod = () => ok(c.dim("chmod: permissions are a construct inside the sandbox — granted.\n"));

  // ── execution ─────────────────────────────────────────────────────────────
  async function execCmd(cmd: Cmd, stdin: string): Promise<Ctx> {
    const argv = cmd.argv.flatMap((w) => globArg(expand(w.v), w.q));
    const name = argv[0];
    const args = argv.slice(1);
    let input = stdin;
    for (const r of cmd.redir) {
      const p = rel(r.file);
      if (r.op === "<") {
        const content = readFile(host.getNodes(), p);
        if (content == null) return fail(`${name}: ${r.file}: no such file`);
        input = content;
      }
    }
    const fn = builtins[name];
    if (!fn) return fail(`${name}: command not found (try 'help')`, 127);
    const res = await fn(args, input);
    for (const r of cmd.redir) {
      if (r.op === ">" || r.op === ">>") {
        const p = rel(r.file);
        const nodes = host.getNodes();
        const prev = r.op === ">>" ? readFile(nodes, p) ?? "" : "";
        try { writeFile(nodes, p, prev + res.out); host.commit(); } catch (e) { return fail((e as Error).message); }
        return { ...res, out: "" };
      }
    }
    return res;
  }

  async function execPipeline(segs: Cmd[]): Promise<Ctx> {
    let stdin = "";
    let res: Ctx = ok();
    for (const seg of segs) {
      res = await execCmd(seg, stdin);
      if (res.exit !== 0) return res;
      stdin = res.out;
    }
    return res;
  }

  async function run(line: string): Promise<ExecResult> {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return { out: "", exit: 0 };
    history.push(trimmed);
    if (history.length > 200) history.shift();

    const toks = tokenize(trimmed);
    // split into list items by ; && ||
    const items: { segs: Tok[][]; op: string | null }[] = [];
    let cur: Tok[][] = [[]], curOp: string | null = null;
    for (const t of toks) {
      if (t.t === "op" && (t.v === ";" || t.v === "&&" || t.v === "||")) {
        items.push({ segs: cur, op: t.v });
        cur = [[]]; curOp = t.v;
      } else if (t.t === "op" && t.v === "|") cur.push([]);
      else cur[cur.length - 1].push(t);
    }
    items.push({ segs: cur, op: null });
    void curOp;

    let out = "", exit = 0;
    let open: string | undefined, preview: boolean | undefined, clear: boolean | undefined;
    let prevExit = 0;
    for (const item of items) {
      const parsed = item.segs.map(parseSegment).filter((x): x is Cmd => !!x && !("listOp" in x));
      if (!parsed.length) continue;
      const skip =
        (item !== items[0]) &&
        ((items[items.indexOf(item) - 1].op === "&&" && prevExit !== 0) ||
          (items[items.indexOf(item) - 1].op === "||" && prevExit === 0));
      if (skip) continue;
      const res = await execPipeline(parsed);
      prevExit = res.exit; exit = res.exit;
      if (res.out) out += res.out;
      if (res.err) out += c.red(res.err) + "\n";
      if (res.open) open = res.open;
      if (res.preview) preview = true;
      if (res.clear) clear = true;
    }
    lastExit = exit;
    return { out, exit, open, preview, clear };
  }

  // ── completion ────────────────────────────────────────────────────────────
  function complete(line: string): string[] {
    const words = line.split(/\s+/);
    const last = words[words.length - 1] ?? "";
    const names = Object.keys(builtins);
    if (words.length <= 1) return names.filter((n) => n.startsWith(last));
    const dir = rel(dirname(last));
    const base = basename(last);
    const nodes = host.getNodes();
    if (dir !== "" && !isDir(nodes, dir)) return [];
    return children(nodes, dir)
      .map((p) => basename(p))
      .filter((b) => b.startsWith(base))
      .map((b) => (isDir(nodes, join(dir, b)) ? b + "/" : b));
  }

  return { kind: "qsh 1.0 · typescript", run, cwd: () => cwd, complete };
}



// Open editor buffers, layered over the saved workspace so the Preview pane,
// the agents and the file listing can see unsaved edits without a Ctrl+S.
import { Nodes } from "../lib/fs";

export const bufferGetters = new Map<string, () => string | null>();

export function overlayNodes(nodes: Nodes): Nodes {
  let out: Nodes | null = null;
  for (const [path, get] of bufferGetters) {
    const cur = nodes[path];
    if (!cur || cur.t !== "f") continue;
    const live = get();
    if (live != null && live !== cur.c) {
      if (!out) out = { ...nodes };
      out[path] = { t: "f", c: live };
    }
  }
  return out ?? nodes;
}

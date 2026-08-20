// ── minimal LCS line diff for AI edit review ────────────────────────────────

export type DiffOp = { type: "same" | "add" | "del"; text: string };

export function diffLines(oldText: string, newText: string): DiffOp[] {
  const a = oldText.split("\n");
  const b = newText.split("\n");
  const n = a.length, m = b.length;
  // cap to keep LCS cheap on big files
  if (n * m > 400_000) {
    return [
      ...a.map((t) => ({ type: "del" as const, text: t })),
      ...b.map((t) => ({ type: "add" as const, text: t })),
    ];
  }
  const dp: Uint32Array = new Uint32Array((n + 1) * (m + 1));
  const at = (i: number, j: number) => dp[i * (m + 1) + j];
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * (m + 1) + j] = a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
    }
  }
  const out: DiffOp[] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { out.push({ type: "same", text: a[i] }); i++; j++; }
    else if (at(i + 1, j) >= at(i, j + 1)) { out.push({ type: "del", text: a[i] }); i++; }
    else { out.push({ type: "add", text: b[j] }); j++; }
  }
  while (i < n) out.push({ type: "del", text: a[i++] });
  while (j < m) out.push({ type: "add", text: b[j++] });
  // collapse long identical runs for display sanity
  return out;
}

export function diffStats(ops: DiffOp[]) {
  let add = 0, del = 0;
  for (const o of ops) { if (o.type === "add") add++; else if (o.type === "del") del++; }
  return { add, del };
}

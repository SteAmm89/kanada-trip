import type { Data, Docs, Rec, Remote } from './types';

export const pending = (docs: Docs): Remote[] =>
  Object.entries(docs).filter(([, r]) => r.u > r.s).map(([id, r]) => ({ id, data: r.data, updated_at: r.u }));

/** Lokale Änderung. Der Stempel ist immer grösser als der bisherige, auch wenn die Handy-Uhr nachgeht. */
export function edit(docs: Docs, id: string, data: Data, now = Date.now()): Docs {
  const old = docs[id];
  return { ...docs, [id]: { data, u: Math.max(now, (old?.u ?? 0) + 1), s: old?.s ?? 0 } };
}

/** Serverstand einarbeiten: neuere updated_at gewinnt, bei Gleichstand der Server. */
export function mergeRemote(docs: Docs, remote: Remote[]): Docs {
  const out = { ...docs };
  for (const r of remote) {
    if (!r?.data?.type) continue;
    const l = out[r.id];
    if (!l || r.updated_at >= l.u) out[r.id] = { data: r.data, u: r.updated_at, s: r.updated_at };
    else if (r.updated_at > l.s) out[r.id] = { ...l, s: r.updated_at };
  }
  return out;
}

/** Zwei lokale Stände (z. B. zwei offene Tabs) zusammenführen. */
export function mergeLocal(a: Docs, b: Docs): Docs {
  const out = { ...a };
  for (const [id, r] of Object.entries(b)) {
    const l: Rec | undefined = out[id];
    if (!l || r.u > l.u || (r.u === l.u && r.s > l.s)) out[id] = r;
  }
  return out;
}

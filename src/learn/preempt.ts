/**
 * Deadlock recovery by preemption, expressed purely as input to the unchanged RAG engine:
 * the victim's resource is released (and so granted to whoever waits for it) by one extra op,
 * tagged so it can be taken away again.
 */
import type { RagOp, RagParams, RagState } from '@/engine/rag';

type PreemptOp = RagOp & { preempt?: true };

export const preemptedVictim = (params: RagParams): string | null =>
  (params.ops as PreemptOp[]).find((o) => o.preempt)?.p ?? null;

/** The latest process to block inside the cycle that holds something another cycle member wants. */
export function choosePreemption(state: RagState): { p: string; r: string } | null {
  const inCycle = new Set(state.cycle);
  const wanted = state.edges.filter((e) => e.kind === 'request' && inCycle.has(e.from));
  for (const req of [...state.edges].reverse()) {
    if (req.kind !== 'request' || !inCycle.has(req.from)) continue;
    const held = state.edges.find((e) => e.kind === 'alloc' && e.to === req.from && wanted.some((w) => w.to === e.from));
    if (held) return { p: req.from, r: held.from };
  }
  return null;
}

export const withPreemption = (params: RagParams, v: { p: string; r: string }): RagParams => ({
  ...params,
  ops: [...params.ops, { op: 'release', p: v.p, r: v.r, preempt: true } as PreemptOp],
});

export const withoutPreemption = (params: RagParams): RagParams => ({
  ...params,
  ops: (params.ops as PreemptOp[]).filter((o) => !o.preempt),
});

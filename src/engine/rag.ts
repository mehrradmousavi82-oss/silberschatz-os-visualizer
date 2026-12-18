import { FrameBuilder, type SimulationFrame, type Vec3 } from './types';
import { detectDeadlock } from './deadlock-core';

export interface RagResource { id: string; instances: number }
export interface RagOp { op: 'alloc' | 'request' | 'release'; p: string; r: string }

export interface RagParams {
  processes: string[];
  resources: RagResource[];
  ops: RagOp[];
}

export interface RagEdge {
  id: string;
  kind: 'alloc' | 'request';
  /** alloc: resource -> process; request: process -> resource */
  from: string;
  to: string;
}

export interface RagState {
  processes: string[];
  resources: RagResource[];
  edges: RagEdge[];
  layout: Record<string, Vec3>;
  allocation: number[][];
  request: number[][];
  available: number[];
  deadlocked: string[];
  cycle: string[];
  cycleEdges: string[];
  /** A cycle that exists in the graph but is NOT a deadlock (multi-instance resources). */
  suspect: string[];
  status: 'safe' | 'cycle-no-deadlock' | 'deadlock';
  opIndex: number;
  opText: string;
}

export function ragLayout(p: RagParams): Record<string, Vec3> {
  const pos: Record<string, Vec3> = {};
  const nP = Math.max(1, p.processes.length);
  const ang: Record<string, number> = {};
  p.processes.forEach((id, i) => {
    const a = (i / nP) * Math.PI * 2 - Math.PI / 2;
    ang[id] = a;
    pos[id] = [Math.cos(a) * 3.1, 0, Math.sin(a) * 3.1];
  });
  const resAng = p.resources.map((r, i) => {
    const linked = [...new Set(p.ops.filter((o) => o.r === r.id).map((o) => o.p))];
    if (!linked.length) return { id: r.id, a: ((i + 0.5) / Math.max(1, p.resources.length)) * Math.PI * 2 - Math.PI / 2 };
    const sx = linked.reduce((s, id) => s + Math.cos(ang[id] ?? 0), 0);
    const sy = linked.reduce((s, id) => s + Math.sin(ang[id] ?? 0), 0);
    return { id: r.id, a: Math.atan2(sy, sx) };
  });
  const sorted = [...resAng].sort((a, b) => a.a - b.a);
  const gap = Math.min(0.62, (Math.PI * 2) / Math.max(1, sorted.length) - 0.01);
  for (let k = 1; k < sorted.length; k++) {
    if (sorted[k]!.a - sorted[k - 1]!.a < gap) sorted[k]!.a = sorted[k - 1]!.a + gap;
  }
  for (const s of sorted) pos[s.id] = [Math.cos(s.a) * 5.3, 0, Math.sin(s.a) * 5.3];
  return pos;
}

export function buildRagFrames(p: RagParams): SimulationFrame<RagState>[] {
  const fb = new FrameBuilder<RagState>();
  const layout = ragLayout(p);
  const procs = p.processes;
  const res = p.resources;
  const pIdx = (id: string) => procs.indexOf(id);
  const rIdx = (id: string) => res.findIndex((r) => r.id === id);
  const alloc = procs.map(() => res.map(() => 0));
  const reqm = procs.map(() => res.map(() => 0));
  let edges: RagEdge[] = [];
  let eid = 0;
  const pending: Record<string, string[]> = Object.fromEntries(res.map((r) => [r.id, [] as string[]]));

  const available = () => res.map((r, j) => r.instances - procs.reduce((s, _, i) => s + alloc[i]![j]!, 0));
  const addAlloc = (r: string, pr: string) => {
    alloc[pIdx(pr)]![rIdx(r)]!++;
    edges.push({ id: `a${eid++}`, kind: 'alloc', from: r, to: pr });
  };
  const addReq = (pr: string, r: string) => {
    reqm[pIdx(pr)]![rIdx(r)]!++;
    pending[r]!.push(pr);
    edges.push({ id: `q${eid++}`, kind: 'request', from: pr, to: r });
  };
  const removeEdge = (kind: 'alloc' | 'request', from: string, to: string) => {
    const k = edges.findIndex((e) => e.kind === kind && e.from === from && e.to === to);
    if (k >= 0) edges.splice(k, 1);
  };

  /** Find a cycle in the RAG restricted to `allowed` process ids (+ all resources). */
  const findCycle = (allowed: Set<string> | null): { nodes: string[]; edgeIds: string[] } | null => {
    const adj = new Map<string, { to: string; id: string }[]>();
    for (const e of edges) {
      if (e.kind === 'request' && (!allowed || allowed.has(e.from))) {
        (adj.get(e.from) ?? adj.set(e.from, []).get(e.from)!).push({ to: e.to, id: e.id });
      } else if (e.kind === 'alloc' && (!allowed || allowed.has(e.to))) {
        (adj.get(e.from) ?? adj.set(e.from, []).get(e.from)!).push({ to: e.to, id: e.id });
      }
    }
    const state = new Map<string, number>();
    const stackN: string[] = [];
    const stackE: string[] = [];
    let found: { nodes: string[]; edgeIds: string[] } | null = null;
    const dfs = (u: string) => {
      state.set(u, 1);
      stackN.push(u);
      for (const { to, id } of adj.get(u) ?? []) {
        if (found) return;
        stackE.push(id);
        if (state.get(to) === 1) {
          const at = stackN.indexOf(to);
          found = { nodes: stackN.slice(at), edgeIds: stackE.slice(at) };
          return;
        }
        if (!state.get(to)) dfs(to);
        if (found) return;
        stackE.pop();
      }
      stackN.pop();
      state.set(u, 2);
    };
    for (const id of [...procs, ...res.map((r) => r.id)]) {
      if (!state.get(id)) dfs(id);
      if (found) break;
    }
    return found;
  };

  const analyse = () => {
    const det = detectDeadlock(alloc, reqm, available());
    const dead = det.deadlocked.map((i) => procs[i]!);
    let cyc: { nodes: string[]; edgeIds: string[] } | null = null;
    let suspect: string[] = [];
    let status: RagState['status'] = 'safe';
    if (dead.length) {
      cyc = findCycle(new Set(dead)) ?? { nodes: dead, edgeIds: [] };
      status = 'deadlock';
    } else {
      const any = findCycle(null);
      if (any) { suspect = any.nodes; status = 'cycle-no-deadlock'; }
    }
    return { dead, cyc, suspect, status };
  };

  const focusOf = (ids: string[]): Vec3 | null => {
    const ps = ids.map((i) => layout[i]).filter(Boolean) as Vec3[];
    if (!ps.length) return null;
    return [ps.reduce((s, q) => s + q[0], 0) / ps.length, 0, ps.reduce((s, q) => s + q[2], 0) / ps.length];
  };

  const emit = (opIndex: number, title: string, narration: string, baseSignal: 'run' | 'wait' | 'ok' | 'info', opText: string, activeIds: string[]) => {
    const a = analyse();
    let narr = narration;
    let signal: 'run' | 'wait' | 'ok' | 'fault' | 'info' = baseSignal;
    let ttl = title;
    if (a.status === 'deadlock') {
      const cyc = a.cyc!;
      const cycleNodes = cyc.nodes;
      const path = cycleNodes.length > 1 ? [...cycleNodes, cycleNodes[0]!].join(' → ') : cycleNodes.join(', ');
      const allSingle = cycleNodes.filter((n) => rIdx(n) >= 0).every((n) => res[rIdx(n)]!.instances === 1);
      narr += ` DEADLOCK DETECTED - cycle ${path}. ${allSingle ? 'Every resource in the cycle has a single instance, so the cycle is both necessary and sufficient for deadlock.' : 'The Work/Finish detection algorithm confirms that no process in the set can ever finish.'} The pulse flow freezes: each process in the loop holds what the next one needs and none can proceed.`;
      signal = 'fault';
      ttl = `DEADLOCK · ${title}`;
    } else if (a.status === 'cycle-no-deadlock') {
      narr += ` A cycle ${[...a.suspect, a.suspect[0]].join(' → ')} exists, but a resource in it has several instances: a process outside the cycle can still release one, so the cycle is necessary but NOT sufficient. No deadlock.`;
    }
    fb.push({
      clockTick: opIndex,
      title: ttl,
      narration: narr,
      signal,
      state: {
        processes: procs, resources: res, edges: edges.map((e) => ({ ...e })), layout,
        allocation: alloc.map((r) => [...r]), request: reqm.map((r) => [...r]), available: available(),
        deadlocked: a.dead, cycle: a.status === 'deadlock' ? a.cyc!.nodes : [],
        cycleEdges: a.status === 'deadlock' ? a.cyc!.edgeIds : [], suspect: a.suspect,
        status: a.status, opIndex, opText,
      },
      metrics: [
        { label: 'Allocations', value: String(edges.filter((e) => e.kind === 'alloc').length), tone: 'ok' },
        { label: 'Requests', value: String(edges.filter((e) => e.kind === 'request').length), tone: 'wait' },
        { label: 'Deadlocked', value: a.dead.length ? a.dead.join(', ') : 'none', tone: a.dead.length ? 'fault' : 'ok' },
      ],
      highlights: {
        highlightedCycleIds: a.status === 'deadlock' ? a.cyc!.nodes : [],
        activeEdgeIds: a.status === 'deadlock' ? a.cyc!.edgeIds : [],
        activeIds,
        cameraFocusTarget: a.status === 'deadlock' ? focusOf(a.cyc!.nodes) : focusOf(activeIds),
      },
    });
  };

  emit(0, 'Resource-allocation graph', `A system with ${procs.length} processes and ${res.length} resource types (${res.map((r) => `${r.id}×${r.instances}`).join(', ')}). Vertices are processes (octagonal cores) and resources (hardware blocks). An allocation edge R → P means P holds an instance; a request edge P → R means P is waiting for one. A cycle is necessary for deadlock, and sufficient when every resource has a single instance.`, 'info', 'init', []);

  p.ops.forEach((o, k) => {
    const step = k + 1;
    if (pIdx(o.p) < 0 || rIdx(o.r) < 0) return;
    if (o.op === 'alloc' || o.op === 'request') {
      const free = available()[rIdx(o.r)]!;
      if (free > 0) {
        addAlloc(o.r, o.p);
        emit(step,
          o.op === 'alloc' ? `${o.r} → ${o.p} allocated` : `${o.p} requests ${o.r}: granted`,
          o.op === 'alloc'
            ? `${o.p} acquires an instance of ${o.r}: an allocation edge ${o.r} → ${o.p} (solid emerald beam) is drawn. ${o.r} now has ${free - 1} free instance(s).`
            : `${o.p} requests ${o.r} and a free instance exists, so the request edge is converted instantly into the allocation edge ${o.r} → ${o.p}.`,
          'ok', `${o.r} → ${o.p}`, [o.p, o.r]);
      } else {
        addReq(o.p, o.r);
        emit(step,
          `${o.p} requests ${o.r}: must wait`,
          `${o.p} requests ${o.r}, but all ${res[rIdx(o.r)]!.instances} instance(s) are allocated. A request edge ${o.p} → ${o.r} (dashed amber pulse) is added and ${o.p} blocks, keeping everything it already holds (hold-and-wait).`,
          'wait', `${o.p} → ${o.r}`, [o.p, o.r]);
      }
    } else {
      const j = rIdx(o.r);
      if (alloc[pIdx(o.p)]![j]! <= 0) return;
      alloc[pIdx(o.p)]![j]!--;
      removeEdge('alloc', o.r, o.p);
      let narr = `${o.p} releases ${o.r}; the allocation edge disappears.`;
      const waiter = pending[o.r]!.shift();
      if (waiter) {
        reqm[pIdx(waiter)]![j]!--;
        removeEdge('request', waiter, o.r);
        addAlloc(o.r, waiter);
        narr += ` The freed instance is immediately granted to waiting ${waiter}: request edge ${waiter} → ${o.r} becomes allocation edge ${o.r} → ${waiter}.`;
      }
      emit(step, `${o.p} releases ${o.r}`, narr, 'ok', `release ${o.r}`, [o.p, o.r]);
    }
  });
  return fb.frames;
}

const circ = (n: number): RagParams => {
  const processes = Array.from({ length: n }, (_, i) => `P${i + 1}`);
  const resources = Array.from({ length: n }, (_, i) => ({ id: `R${i + 1}`, instances: 1 }));
  const ops: RagOp[] = [
    ...processes.map((pid, i) => ({ op: 'alloc' as const, p: pid, r: `R${i + 1}` })),
    ...processes.map((pid, i) => ({ op: 'request' as const, p: pid, r: `R${((i + 1) % n) + 1}` })),
  ];
  return { processes, resources, ops };
};

export const RAG_PRESETS = [
  { id: 'rag-circ4', label: 'Signature · 4 processes, 4 resources, circular wait', note: 'P1→R2→P2→R3→P3→R4→P4→R1→P1', params: circ(4) },
  { id: 'rag-circ3', label: 'Circular wait with 3 processes', note: 'The minimal ring.', params: circ(3) },
  {
    id: 'rag-safe',
    label: 'Ch. 8.2 · requests with no cycle',
    note: 'A waiting chain is not a deadlock until it closes.',
    params: {
      processes: ['P1', 'P2', 'P3'],
      resources: [{ id: 'R1', instances: 1 }, { id: 'R2', instances: 1 }, { id: 'R3', instances: 1 }],
      ops: [
        { op: 'alloc', p: 'P1', r: 'R1' }, { op: 'alloc', p: 'P2', r: 'R2' },
        { op: 'request', p: 'P1', r: 'R2' }, { op: 'request', p: 'P2', r: 'R3' },
        { op: 'release', p: 'P2', r: 'R2' },
      ],
    } as RagParams,
  },
  {
    id: 'rag-multi',
    label: 'Ch. 8.3 · cycle without deadlock (multi-instance)',
    note: 'R1 has two instances: P3 can still release one.',
    params: {
      processes: ['P1', 'P2', 'P3'],
      resources: [{ id: 'R1', instances: 2 }, { id: 'R2', instances: 1 }],
      ops: [
        { op: 'alloc', p: 'P2', r: 'R1' }, { op: 'alloc', p: 'P3', r: 'R1' }, { op: 'alloc', p: 'P1', r: 'R2' },
        { op: 'request', p: 'P1', r: 'R1' }, { op: 'request', p: 'P2', r: 'R2' },
        { op: 'release', p: 'P3', r: 'R1' },
      ],
    } as RagParams,
  },
];

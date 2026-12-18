import { FrameBuilder, vecAdd, vecLe, vecStr, vecSub, type SimulationFrame } from './types';
import { range } from './deadlock-core';

export interface BankerRequest { pid: string; vec: number[] }

export interface BankerParams {
  processes: string[];
  resources: string[];
  allocation: number[][];
  max: number[][];
  available: number[];
  request: BankerRequest | null;
}

export type BankerPhase = 'init' | 'resource-request' | 'pretend' | 'safety' | 'verdict';
export type BankerVerdict = 'safe' | 'unsafe' | 'granted' | 'denied-unsafe' | 'denied-exceeds' | 'denied-wait' | null;

export interface BankerState {
  processes: string[];
  resources: string[];
  allocation: number[][];
  max: number[][];
  need: number[][];
  available: number[];
  total: number[];
  work: number[];
  finish: boolean[];
  current: number | null;
  currentOk: boolean | null;
  safeSeq: string[];
  phase: BankerPhase;
  verdict: BankerVerdict;
  request: BankerRequest | null;
  requestRow: number | null;
  /** True while the state shown is the hypothetical post-grant state. */
  pretend: boolean;
  /** Which request-checks passed so far: [need, available]. */
  checks: [boolean | null, boolean | null];
}

export function computeNeed(max: number[][], alloc: number[][]): number[][] {
  return max.map((row, i) => vecSub(row, alloc[i]!));
}

export function buildBankerFrames(p: BankerParams): SimulationFrame<BankerState>[] {
  const fb = new FrameBuilder<BankerState>();
  const n = p.processes.length;
  const m = p.resources.length;
  const total = range(m).map((j) => p.available[j]! + p.allocation.reduce((s, r) => s + r[j]!, 0));
  let allocation = p.allocation.map((r) => [...r]);
  let available = [...p.available];
  let need = computeNeed(p.max, allocation);
  let work = [...available];
  let finish: boolean[] = Array(n).fill(false);
  let safeSeq: string[] = [];
  let tick = 0;
  let phase: BankerPhase = 'init';
  let verdict: BankerVerdict = null;
  let current: number | null = null;
  let currentOk: boolean | null = null;
  let pretend = false;
  let checks: [boolean | null, boolean | null] = [null, null];
  const req = p.request;
  const reqRow = req ? p.processes.indexOf(req.pid) : -1;

  const snap = (): BankerState => ({
    processes: p.processes, resources: p.resources,
    allocation: allocation.map((r) => [...r]), max: p.max, need: need.map((r) => [...r]),
    available: [...available], total, work: [...work], finish: [...finish],
    current, currentOk, safeSeq: [...safeSeq], phase, verdict, request: req,
    requestRow: reqRow >= 0 ? reqRow : null, pretend, checks: [...checks],
  });
  const emit = (title: string, narration: string, signal: 'run' | 'wait' | 'ok' | 'fault' | 'info', activeIds: string[] = []) => {
    fb.push({
      clockTick: tick++, title, narration, signal, state: snap(),
      metrics: [
        { label: 'Available', value: vecStr(available), tone: 'ok' },
        { label: 'Work', value: phase === 'safety' || phase === 'verdict' ? vecStr(work) : '-', tone: 'run' },
        { label: 'State', value: verdict ? verdict.replace('-', ' ') : phase, tone: verdict?.includes('unsafe') || verdict?.includes('denied') ? 'fault' : verdict ? 'ok' : undefined },
      ],
      highlights: { activeIds, cameraFocusTarget: [0, 0, 0], highlightedCycleIds: verdict === 'unsafe' || verdict === 'denied-unsafe' ? p.processes.filter((_, i) => !finish[i]) : [] },
    });
  };

  const runSafety = (): boolean => {
    phase = 'safety';
    work = [...available];
    finish = Array(n).fill(false);
    safeSeq = [];
    current = null; currentOk = null;
    emit('Safety algorithm: Work = Available, Finish = false',
      `Step 1 of the safety algorithm. Work = Available = ${vecStr(work)} (what the system could hand out right now) and Finish[i] = false for all ${n} processes. We search for a process whose remaining Need fits inside Work: if every process can finish in some order, the state is safe.`,
      'info');
    let i = 0;
    let since = 0;
    let guard = 0;
    while (since < n && safeSeq.length < n && guard++ < 500) {
      if (finish[i]) { i = (i + 1) % n; since++; continue; }
      const id = p.processes[i]!;
      const ok = vecLe(need[i]!, work);
      current = i; currentOk = ok;
      if (ok) {
        emit(`${id}: Need ≤ Work ✓`,
          `Need(${id}) = ${vecStr(need[i]!)} ≤ Work = ${vecStr(work)}. If ${id} requests its full remaining claim it can get it, run to completion and give everything back.`,
          'run', [id]);
        const nw = vecAdd(work, allocation[i]!);
        nw.forEach((v, k) => (work[k] = v));
        finish[i] = true;
        safeSeq.push(id);
        emit(`${id} finishes: Work += Allocation`,
          `Work = Work + Allocation(${id}) = ${vecStr(work)}. Finish[${id}] = true. Safe sequence so far: <${safeSeq.join(', ')}>.`,
          'ok', [id]);
        since = 0;
      } else {
        emit(`${id}: Need ≤ Work ✗`,
          `Need(${id}) = ${vecStr(need[i]!)} is not ≤ Work = ${vecStr(work)}. ${id} could be forced to wait, so it cannot be the next to finish; try the next unfinished process.`,
          'wait', [id]);
        since++;
      }
      i = (i + 1) % n;
    }
    current = null; currentOk = null;
    return safeSeq.length === n;
  };

  emit('Banker\'s algorithm: initial state',
    `The system has ${m} resource types (${p.resources.map((r, j) => `${r}=${total[j]}`).join(', ')}). Each process declared its Max claim in advance, so Need = Max − Allocation. Before granting any request, the banker checks that the system would remain in a SAFE state: one in which some order exists that lets every process finish.`,
    'info');

  if (!req || reqRow < 0) {
    const safe = runSafety();
    phase = 'verdict';
    verdict = safe ? 'safe' : 'unsafe';
    emit(safe ? `SAFE · <${safeSeq.join(', ')}>` : 'UNSAFE state',
      safe
        ? `Every process can finish, in the order <${safeSeq.join(', ')}>. A safe state guarantees no deadlock. Use "Simulate New Resource Request" to see whether a request would keep the system safe.`
        : `Only <${safeSeq.join(', ') || 'nobody'}> can finish; ${p.processes.filter((_, i) => !finish[i]).join(', ')} could be stuck waiting forever. An unsafe state does not guarantee deadlock, but the OS can no longer rule it out.`,
      safe ? 'ok' : 'fault');
    return fb.frames;
  }

  // ---- Resource-request algorithm ----
  phase = 'resource-request';
  const r = req.vec;
  emit(`${req.pid} requests ${vecStr(r)}`,
    `${req.pid} asks for ${vecStr(r)}. The banker runs the resource-request algorithm: (1) is the request within the process's declared maximum claim? (2) are the resources currently available? (3) if both hold, would granting it leave the system safe?`,
    'wait', [req.pid]);

  const exceeds = !vecLe(r, need[reqRow]!);
  checks = [!exceeds, null];
  if (exceeds) {
    verdict = 'denied-exceeds';
    emit('Denied: request exceeds maximum claim',
      `Request ${vecStr(r)} is not ≤ Need(${req.pid}) = ${vecStr(need[reqRow]!)}. The process is asking for more than it promised it would ever need - an error condition, so the request is rejected outright.`,
      'fault', [req.pid]);
    return fb.frames;
  }
  emit('Check 1: Request ≤ Need ✓',
    `Request ${vecStr(r)} ≤ Need(${req.pid}) = ${vecStr(need[reqRow]!)}: the process is staying inside its declared maximum.`,
    'ok', [req.pid]);

  const notAvail = !vecLe(r, available);
  checks = [true, !notAvail];
  if (notAvail) {
    verdict = 'denied-wait';
    emit('Request must wait: Request > Available',
      `Request ${vecStr(r)} is not ≤ Available = ${vecStr(available)}. The resources simply are not free, so ${req.pid} blocks until other processes release them. (No safety check is needed yet.)`,
      'wait', [req.pid]);
    return fb.frames;
  }
  emit('Check 2: Request ≤ Available ✓',
    `Request ${vecStr(r)} ≤ Available = ${vecStr(available)}: the resources exist right now. But availability alone is not enough - we must ask whether granting them is safe.`,
    'ok', [req.pid]);

  // pretend allocation
  const savedAlloc = allocation.map((x) => [...x]);
  const savedAvail = [...available];
  const savedNeed = need.map((x) => [...x]);
  phase = 'pretend';
  pretend = true;
  available = vecSub(available, r);
  allocation[reqRow] = vecAdd(allocation[reqRow]!, r);
  need[reqRow] = vecSub(need[reqRow]!, r);
  emit('Pretend to allocate',
    `The banker tentatively grants the request: Available = ${vecStr(available)}, Allocation(${req.pid}) = ${vecStr(allocation[reqRow]!)}, Need(${req.pid}) = ${vecStr(need[reqRow]!)}. Now it runs the safety algorithm on this hypothetical state.`,
    'info', [req.pid]);

  const safe = runSafety();
  phase = 'verdict';
  if (safe) {
    verdict = 'granted';
    pretend = false;
    emit(`GRANTED · safe sequence <${safeSeq.join(', ')}>`,
      `The hypothetical state is safe, with safe sequence <${safeSeq.join(', ')}>. The request is granted and the new Allocation/Available/Need become permanent. (Note that the safe sequence is not necessarily the order in which processes will actually run.)`,
      'ok', [req.pid]);
  } else {
    verdict = 'denied-unsafe';
    emit('DENIED · granting would be UNSAFE',
      `No process order lets everyone finish: ${p.processes.filter((_, i) => !finish[i]).join(', ')} cannot be guaranteed to complete. Even though the resources are available, granting them could lead to deadlock, so the banker rolls the state back and makes ${req.pid} wait.`,
      'fault', [req.pid]);
    allocation = savedAlloc; available = savedAvail; need = savedNeed;
    pretend = false;
    phase = 'verdict';
    work = [...available];
    emit('State rolled back',
      `The original state is restored: Available = ${vecStr(available)}. ${req.pid}'s request stays pending until resources are released and a later check finds it safe.`,
      'wait', [req.pid]);
  }
  return fb.frames;
}

const bookProcs = ['P0', 'P1', 'P2', 'P3', 'P4'];
const bookRes = ['A', 'B', 'C'];
const bookBase = {
  processes: bookProcs, resources: bookRes,
  allocation: [[0, 1, 0], [2, 0, 0], [3, 0, 2], [2, 1, 1], [0, 0, 2]],
  max: [[7, 5, 3], [3, 2, 2], [9, 0, 2], [2, 2, 2], [4, 3, 3]],
  available: [3, 3, 2],
};

export const BANKER_PRESETS = [
  { id: 'bk-base', label: 'Ch. 8.6.3 · classic safe state (no request)', note: 'Safe sequence <P1, P3, P4, P0, P2>.', params: { ...bookBase, request: null } as BankerParams },
  { id: 'bk-p1', label: 'P1 requests (1, 0, 2) → granted', note: 'Textbook: the new state is still safe.', params: { ...bookBase, request: { pid: 'P1', vec: [1, 0, 2] } } as BankerParams },
  { id: 'bk-p4', label: 'P4 requests (3, 3, 0) → denied (unsafe)', note: 'Resources exist, but granting would leave no safe order.', params: { ...bookBase, request: { pid: 'P4', vec: [3, 3, 0] } } as BankerParams },
  { id: 'bk-p0', label: 'P0 requests (0, 2, 0) → check', note: 'Available, yet is the new state safe? Step through to see.', params: { ...bookBase, request: { pid: 'P0', vec: [0, 2, 0] } } as BankerParams },
  { id: 'bk-wait', label: 'P0 requests (0, 0, 3) → must wait', note: 'Only 2 units of C are free.', params: { ...bookBase, request: { pid: 'P0', vec: [0, 0, 3] } } as BankerParams },
  { id: 'bk-exceed', label: 'P2 requests (1, 0, 1) → exceeds max claim', note: 'P2 needs no more of C, so the request exceeds its claim.', params: { ...bookBase, request: { pid: 'P2', vec: [1, 0, 1] } } as BankerParams },
];

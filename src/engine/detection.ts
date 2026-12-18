import { FrameBuilder, vecAdd, vecLe, vecStr, type SimulationFrame } from './types';
import { range } from './deadlock-core';

export interface DetectionParams {
  processes: string[];
  resources: string[];
  allocation: number[][];
  request: number[][];
  available: number[];
}

export interface DetectionState {
  processes: string[];
  resources: string[];
  allocation: number[][];
  request: number[][];
  available: number[];
  total: number[];
  work: number[];
  finish: boolean[];
  current: number | null;
  currentOk: boolean | null;
  order: string[];
  deadlocked: string[];
  done: boolean;
}

export function buildDetectionFrames(p: DetectionParams): SimulationFrame<DetectionState>[] {
  const fb = new FrameBuilder<DetectionState>();
  const n = p.processes.length;
  const m = p.resources.length;
  const work = [...p.available];
  const finish = p.allocation.map((r) => r.every((x) => x === 0));
  const total = range(m).map((j) => p.available[j]! + p.allocation.reduce((s, r) => s + r[j]!, 0));
  const order: string[] = [];
  let tick = 0;

  const snap = (current: number | null, currentOk: boolean | null, done = false): DetectionState => ({
    processes: p.processes, resources: p.resources, allocation: p.allocation, request: p.request,
    available: p.available, total, work: [...work], finish: [...finish], current, currentOk, order: [...order],
    deadlocked: done ? p.processes.filter((_, i) => !finish[i]) : [], done,
  });
  const metrics = () => [
    { label: 'Work', value: vecStr(work), tone: 'run' as const },
    { label: 'Finished', value: `${finish.filter(Boolean).length}/${n}`, tone: 'ok' as const },
  ];

  fb.push({
    clockTick: tick++,
    title: 'Initialise Work and Finish',
    narration: `Work = Available = ${vecStr(work)}. Finish[i] starts as true only for processes that hold no resources (they cannot be part of a deadlock): ${finish.some(Boolean) ? p.processes.filter((_, i) => finish[i]).join(', ') : 'none here'}. The algorithm looks for a process whose outstanding Request can be satisfied with Work; if it exists, we optimistically assume it finishes and reclaims its Allocation.`,
    signal: 'info', state: snap(null, null), metrics: metrics(), highlights: { cameraFocusTarget: [0, 0, 0] },
  });

  let i = 0;
  let sinceProgress = 0;
  let guard = 0;
  while (sinceProgress < n && guard++ < 500) {
    if (finish[i]) { i = (i + 1) % n; sinceProgress++; continue; }
    const ok = vecLe(p.request[i]!, work);
    const id = p.processes[i]!;
    if (ok) {
      fb.push({
        clockTick: tick++, title: `${id}: Request ≤ Work ✓`,
        narration: `Request(${id}) = ${vecStr(p.request[i]!)} ≤ Work = ${vecStr(work)}. ${id} could get everything it is waiting for, so it can run to completion.`,
        signal: 'run', state: snap(i, true), metrics: metrics(),
        highlights: { activeIds: [id], cameraFocusTarget: [0, 0, 0] },
      });
      const nw = vecAdd(work, p.allocation[i]!);
      nw.forEach((v, k) => (work[k] = v));
      finish[i] = true;
      order.push(id);
      fb.push({
        clockTick: tick++, title: `${id} finishes: Work += Allocation`,
        narration: `Assume ${id} completes and returns its Allocation ${vecStr(p.allocation[i]!)}. Work becomes ${vecStr(work)}. Finish[${id}] = true.`,
        signal: 'ok', state: snap(i, true), metrics: metrics(),
        highlights: { activeIds: [id], cameraFocusTarget: [0, 0, 0] },
      });
      sinceProgress = 0;
    } else {
      fb.push({
        clockTick: tick++, title: `${id}: Request ≤ Work ✗`,
        narration: `Request(${id}) = ${vecStr(p.request[i]!)} is not ≤ Work = ${vecStr(work)}, so ${id} must keep waiting for now. Skip it and look at the next unfinished process.`,
        signal: 'wait', state: snap(i, false), metrics: metrics(),
        highlights: { activeIds: [id], cameraFocusTarget: [0, 0, 0] },
      });
      sinceProgress++;
    }
    i = (i + 1) % n;
  }

  const dead = p.processes.filter((_, k) => !finish[k]);
  fb.push({
    clockTick: tick++,
    title: dead.length ? `Deadlocked: ${dead.join(', ')}` : 'No deadlock',
    narration: dead.length
      ? `No unfinished process has Request ≤ Work, so ${dead.join(', ')} (Finish = false) are deadlocked: each is waiting for resources that only another deadlocked process could free. Recovery needs process termination or resource preemption.`
      : `Every process could finish in the order <${order.join(', ')}>, so the system is not deadlocked. The algorithm only proves that no deadlock exists right now; a future request may change that.`,
    signal: dead.length ? 'fault' : 'ok',
    state: snap(null, null, true),
    metrics: [{ label: 'Result', value: dead.length ? 'deadlock' : 'safe', tone: dead.length ? 'fault' : 'ok' }, ...metrics()],
    highlights: { highlightedCycleIds: dead, activeIds: dead.length ? dead : order, cameraFocusTarget: [0, 0, 0] },
  });
  return fb.frames;
}

const proc5 = ['P0', 'P1', 'P2', 'P3', 'P4'];
const res3 = ['A', 'B', 'C'];
const allocBook = [[0, 1, 0], [2, 0, 0], [3, 0, 3], [2, 1, 1], [0, 0, 2]];

export const DETECTION_PRESETS = [
  {
    id: 'det-safe', label: 'Ch. 8.6.2 · five processes, A=7 B=2 C=6 (no deadlock)',
    note: 'Sequence <P0, P2, P3, P1, P4> lets everyone finish.',
    params: { processes: proc5, resources: res3, allocation: allocBook, request: [[0, 0, 0], [2, 0, 2], [0, 0, 0], [1, 0, 0], [0, 0, 2]], available: [0, 0, 0] } as DetectionParams,
  },
  {
    id: 'det-dead', label: 'Ch. 8.6.2 · P2 requests one more C → deadlock',
    note: 'P1, P2, P3, P4 are deadlocked; only P0 can finish.',
    params: { processes: proc5, resources: res3, allocation: allocBook, request: [[0, 0, 0], [2, 0, 2], [0, 0, 1], [1, 0, 0], [0, 0, 2]], available: [0, 0, 0] } as DetectionParams,
  },
];

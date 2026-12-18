import { FrameBuilder, fmt, type SimulationFrame } from './types';

export type CpuAlgo = 'fcfs' | 'sjf' | 'srtf' | 'priority' | 'rr';

export interface ProcSpec {
  id: string;
  arrival: number;
  burst: number;
  /** Lower number = higher priority (Silberschatz convention). */
  priority: number;
  /** Optional I/O request after this many CPU ticks have been executed. 0 = none. */
  ioAt?: number;
  ioLen?: number;
}

export interface CpuParams {
  algo: CpuAlgo;
  quantum: number;
  preemptivePriority: boolean;
  processes: ProcSpec[];
}

export type ProcState = 'new' | 'ready' | 'running' | 'waiting' | 'done';

export interface ProcView {
  id: string;
  arrival: number;
  burst: number;
  priority: number;
  remaining: number;
  state: ProcState;
  waitTime: number;
  start: number | null;
  finish: number | null;
  turnaround: number | null;
  ioAt: number;
  ioLen: number;
  ioDone: number | null;
}

export interface GanttSeg {
  pid: string | null;
  start: number;
  end: number;
}

export interface CpuState {
  algo: CpuAlgo;
  procs: ProcView[];
  readyQueue: string[];
  ioQueue: string[];
  running: string | null;
  gantt: GanttSeg[];
  quantum: number;
  quantumLeft: number | null;
  total: number;
  lastEvent: 'init' | 'dispatch' | 'preempt' | 'run' | 'idle' | 'finish' | 'io';
}

export const CPU_LABEL: Record<CpuAlgo, string> = {
  fcfs: 'First-Come, First-Served',
  sjf: 'Shortest-Job-First (non-preemptive)',
  srtf: 'Shortest-Remaining-Time-First (preemptive SJF)',
  priority: 'Priority Scheduling',
  rr: 'Round Robin',
};

const MAX_TICKS = 400;

export function buildCpuFrames(p: CpuParams): SimulationFrame<CpuState>[] {
  const fb = new FrameBuilder<CpuState>();
  const procs: ProcView[] = p.processes.map((x) => ({
    id: x.id,
    arrival: x.arrival,
    burst: x.burst,
    priority: x.priority,
    remaining: x.burst,
    state: 'new',
    waitTime: 0,
    start: null,
    finish: null,
    turnaround: null,
    ioAt: x.ioAt && x.ioAt > 0 && x.ioAt < x.burst ? x.ioAt : 0,
    ioLen: x.ioLen && x.ioLen > 0 ? x.ioLen : 0,
    ioDone: null,
  }));
  const executed = new Map<string, number>(procs.map((q) => [q.id, 0]));
  const ioTaken = new Set<string>();
  const byId = (id: string) => procs.find((q) => q.id === id)!;

  let ready: string[] = [];
  let io: string[] = [];
  let running: string | null = null;
  let quantumLeft: number | null = null;
  const gantt: GanttSeg[] = [];
  let t = 0;
  let busy = 0;
  const q = Math.max(1, p.quantum);

  const snapshot = (lastEvent: CpuState['lastEvent']): CpuState => {
    const done = procs.filter((x) => x.state === 'done');
    return {
      algo: p.algo,
      procs: procs.map((x) => ({ ...x })),
      readyQueue: [...ready],
      ioQueue: [...io],
      running,
      gantt: gantt.map((g) => ({ ...g })),
      quantum: q,
      quantumLeft,
      total: done.length,
      lastEvent,
    };
  };

  const metrics = () => {
    const done = procs.filter((x) => x.state === 'done');
    const avgW = procs.length ? procs.reduce((s, x) => s + x.waitTime, 0) / procs.length : 0;
    const avgT = done.length ? done.reduce((s, x) => s + (x.turnaround ?? 0), 0) / done.length : 0;
    return [
      { label: 'Avg waiting', value: fmt(avgW), tone: 'wait' as const },
      { label: 'Avg TAT', value: done.length ? fmt(avgT) : '-', tone: 'ok' as const },
      { label: 'CPU util', value: t ? `${fmt((busy / t) * 100, 1)}%` : '0%', tone: 'run' as const },
      { label: 'Done', value: `${done.length}/${procs.length}` },
    ];
  };

  fb.push({
    clockTick: 0,
    title: `${p.algo.toUpperCase()} · system boot`,
    narration: `${CPU_LABEL[p.algo]}. ${procs.length} processes will arrive; the CPU scheduler runs whenever the CPU becomes idle, a process arrives or (for preemptive policies) a quantum expires. Context-switch time is modelled as zero so the Gantt chart matches the textbook.`,
    signal: 'info',
    state: snapshot('init'),
    metrics: metrics(),
    highlights: { cameraFocusTarget: null },
  });

  const pickNext = (): string | null => {
    if (ready.length === 0) return null;
    const cands = ready.map(byId);
    switch (p.algo) {
      case 'fcfs':
      case 'rr':
        return ready[0] ?? null;
      case 'sjf':
      case 'srtf':
        return [...cands].sort(
          (a, b) => a.remaining - b.remaining || a.arrival - b.arrival || a.id.localeCompare(b.id),
        )[0]!.id;
      case 'priority':
        return [...cands].sort(
          (a, b) => a.priority - b.priority || a.arrival - b.arrival || a.id.localeCompare(b.id),
        )[0]!.id;
    }
  };

  const pushGantt = (pid: string | null) => {
    const last = gantt[gantt.length - 1];
    if (last && last.pid === pid && last.end === t) last.end = t + 1;
    else gantt.push({ pid, start: t, end: t + 1 });
  };

  while (procs.some((x) => x.state !== 'done') && t < MAX_TICKS) {
    const notes: string[] = [];
    let event: CpuState['lastEvent'] = 'run';

    // 1. I/O completions, then new arrivals (arrivals enter the ready queue first on ties).
    for (const x of procs) {
      if (x.state === 'waiting' && x.ioDone === t) {
        x.state = 'ready';
        x.ioDone = null;
        io = io.filter((i) => i !== x.id);
        ready.push(x.id);
        notes.push(`${x.id} finished its I/O and returned to the ready queue (waiting → ready, via an I/O-completion interrupt).`);
      }
    }
    for (const x of procs) {
      if (x.state === 'new' && x.arrival === t) {
        x.state = 'ready';
        ready.push(x.id);
        notes.push(`${x.id} arrives (burst ${x.burst}${p.algo === 'priority' ? `, priority ${x.priority}` : ''}) and joins the ready queue.`);
      }
    }

    // 2. Round-robin quantum expiry sends the running process to the tail of the queue.
    if (running && p.algo === 'rr' && quantumLeft === 0) {
      const r = byId(running);
      r.state = 'ready';
      ready.push(r.id);
      notes.push(`${r.id}'s time quantum (${q}) expired: the timer interrupt fires and ${r.id} is preempted to the tail of the ready queue.`);
      running = null;
      event = 'preempt';
    }

    // 3. Preemptive policies re-evaluate on every arrival.
    if (running && (p.algo === 'srtf' || (p.algo === 'priority' && p.preemptivePriority))) {
      const r = byId(running);
      const cand = pickNext();
      if (cand) {
        const c = byId(cand);
        const better =
          p.algo === 'srtf' ? c.remaining < r.remaining : c.priority < r.priority;
        if (better) {
          r.state = 'ready';
          ready.push(r.id);
          notes.push(
            p.algo === 'srtf'
              ? `${c.id} needs ${c.remaining} ticks but ${r.id} still needs ${r.remaining}: the shorter remaining time preempts ${r.id}.`
              : `${c.id} (priority ${c.priority}) outranks ${r.id} (priority ${r.priority}): ${r.id} is preempted.`,
          );
          running = null;
          event = 'preempt';
        }
      }
    }

    // 4. Dispatch.
    if (!running) {
      const next = pickNext();
      if (next) {
        ready = ready.filter((i) => i !== next);
        running = next;
        const r = byId(next);
        r.state = 'running';
        if (r.start === null) r.start = t;
        quantumLeft = p.algo === 'rr' ? q : null;
        if (event !== 'preempt') event = 'dispatch';
        const why: Record<CpuAlgo, string> = {
          fcfs: `FCFS dispatches the head of the FIFO ready queue.`,
          sjf: `SJF dispatches the process with the shortest next CPU burst (${r.remaining}).`,
          srtf: `SRTF dispatches the process with the shortest remaining time (${r.remaining}).`,
          priority: `Priority scheduling dispatches the highest-priority process (priority ${r.priority}).`,
          rr: `Round Robin dispatches the head of the queue and loads the timer with a ${q}-tick quantum.`,
        };
        notes.push(`${r.id} is dispatched: ${why[p.algo]}`);
      }
    }

    // 5. Execute one tick (or idle).
    let signal: 'run' | 'wait' | 'ok' | 'info' = 'run';
    let title = '';
    const waitingNow = ready.slice();
    if (running) {
      const r = byId(running);
      pushGantt(running);
      busy++;
      r.remaining--;
      executed.set(r.id, (executed.get(r.id) ?? 0) + 1);
      if (quantumLeft !== null) quantumLeft--;
      for (const w of waitingNow) byId(w).waitTime++;
      t++;
      title = `t=${t - 1}→${t} · ${r.id} executes`;
      notes.push(`${r.id} executes one tick on the CPU (${r.remaining} remaining).`);
      if (r.remaining === 0) {
        r.state = 'done';
        r.finish = t;
        r.turnaround = t - r.arrival;
        notes.push(`${r.id} terminates at t=${t}: turnaround = ${t} − ${r.arrival} = ${r.turnaround}, waiting = ${r.turnaround} − ${r.burst} = ${r.turnaround - r.burst}.`);
        running = null;
        quantumLeft = null;
        event = 'finish';
        signal = 'ok';
        title = `t=${t}: ${r.id} terminated`;
      } else if (r.ioAt > 0 && (executed.get(r.id) ?? 0) === r.ioAt && !ioTaken.has(r.id)) {
        ioTaken.add(r.id);
        r.state = 'waiting';
        r.ioDone = t + r.ioLen;
        io.push(r.id);
        notes.push(`${r.id} issues an I/O request and blocks until t=${r.ioDone}: running → waiting. The CPU is free to schedule someone else.`);
        running = null;
        quantumLeft = null;
        event = 'io';
        signal = 'wait';
        title = `t=${t}: ${r.id} blocks on I/O`;
      } else if (event === 'preempt') {
        signal = 'wait';
      }
    } else {
      pushGantt(null);
      for (const w of waitingNow) byId(w).waitTime++;
      t++;
      event = 'idle';
      signal = 'info';
      title = `t=${t - 1}→${t} · CPU idle`;
      notes.push('The ready queue is empty, so the CPU idles until the next arrival or I/O completion.');
    }

    fb.push({
      clockTick: t,
      title,
      narration: notes.join(' '),
      signal,
      state: snapshot(event),
      metrics: metrics(),
      highlights: {
        activeIds: running ? [running] : waitingNow.slice(0, 1),
        cameraFocusTarget: null,
      },
    });
  }

  const last = fb.frames[fb.frames.length - 1]!;
  const avgW = procs.reduce((s, x) => s + x.waitTime, 0) / (procs.length || 1);
  const avgT = procs.reduce((s, x) => s + (x.turnaround ?? 0), 0) / (procs.length || 1);
  fb.push({
    clockTick: t,
    title: 'All processes terminated',
    narration: `Average waiting time = ${fmt(avgW)}, average turnaround time = ${fmt(avgT)}. Waiting time is the total time a process spent in the ready queue; turnaround is completion minus arrival.`,
    signal: 'ok',
    state: { ...last.state, lastEvent: 'finish' },
    metrics: metrics(),
    highlights: { cameraFocusTarget: null },
  });
  return fb.frames;
}

const mk = (id: string, arrival: number, burst: number, priority = 0, ioAt = 0, ioLen = 0): ProcSpec => ({
  id, arrival, burst, priority, ioAt, ioLen,
});

export interface CpuPreset { id: string; label: string; note: string; params: CpuParams }

const base = (algo: CpuAlgo, processes: ProcSpec[], extra: Partial<CpuParams> = {}): CpuParams => ({
  algo, quantum: 4, preemptivePriority: false, processes, ...extra,
});

export const CPU_PRESETS: Record<CpuAlgo, CpuPreset[]> = {
  fcfs: [
    { id: 'fcfs-a', label: 'Ch. 5.3.1 · P1=24, P2=3, P3=3', note: 'Arrival order P1,P2,P3 → average wait 17 ms (the convoy effect).',
      params: base('fcfs', [mk('P1', 0, 24), mk('P2', 0, 3), mk('P3', 0, 3)]) },
    { id: 'fcfs-b', label: 'Ch. 5.3.1 · reordered P2,P3,P1', note: 'Short jobs first → average wait 3 ms.',
      params: base('fcfs', [mk('P2', 0, 3), mk('P3', 0, 3), mk('P1', 0, 24)]) },
    { id: 'fcfs-io', label: 'Mixed CPU + I/O workload', note: 'P2 blocks on I/O mid-burst; the CPU idles or picks the next job.',
      params: base('fcfs', [mk('P1', 0, 6), mk('P2', 1, 8, 0, 3, 4), mk('P3', 2, 4)]) },
  ],
  sjf: [
    { id: 'sjf-a', label: 'Ch. 5.3.2 · P1=6, P2=8, P3=7, P4=3', note: 'Average waiting time 7 ms - provably optimal for this set.',
      params: base('sjf', [mk('P1', 0, 6), mk('P2', 0, 8), mk('P3', 0, 7), mk('P4', 0, 3)]) },
    { id: 'sjf-b', label: 'Staggered arrivals', note: 'A long job already running cannot be preempted by shorter arrivals.',
      params: base('sjf', [mk('P1', 0, 7), mk('P2', 2, 4), mk('P3', 4, 1), mk('P4', 5, 4)]) },
  ],
  srtf: [
    { id: 'srtf-a', label: 'Ch. 5.3.2 · P1(0,8) P2(1,4) P3(2,9) P4(3,5)', note: 'Average waiting time 6.5 ms.',
      params: base('srtf', [mk('P1', 0, 8), mk('P2', 1, 4), mk('P3', 2, 9), mk('P4', 3, 5)]) },
    { id: 'srtf-b', label: 'Starvation-prone mix', note: 'A steady trickle of short jobs keeps the long job waiting.',
      params: base('srtf', [mk('P1', 0, 10), mk('P2', 1, 2), mk('P3', 3, 2), mk('P4', 5, 2)]) },
  ],
  priority: [
    { id: 'prio-a', label: 'Ch. 5.3.3 · five-process priority set', note: 'Non-preemptive, lower number = higher priority → average wait 8.2 ms.',
      params: base('priority', [mk('P1', 0, 10, 3), mk('P2', 0, 1, 1), mk('P3', 0, 2, 4), mk('P4', 0, 1, 5), mk('P5', 0, 5, 2)]) },
    { id: 'prio-b', label: 'Preemptive priority with arrivals', note: 'A later, higher-priority arrival steals the CPU.',
      params: base('priority', [mk('P1', 0, 8, 3), mk('P2', 2, 4, 1), mk('P3', 3, 3, 2), mk('P4', 5, 2, 4)], { preemptivePriority: true }) },
  ],
  rr: [
    { id: 'rr-a', label: 'Ch. 5.3.4 · P1=24, P2=3, P3=3, q=4', note: 'Quantum 4 → average waiting time 5.66 ms.',
      params: base('rr', [mk('P1', 0, 24), mk('P2', 0, 3), mk('P3', 0, 3)], { quantum: 4 }) },
    { id: 'rr-b', label: 'Five jobs, q=3', note: 'Small quantum = good response time, more context switches.',
      params: base('rr', [mk('P1', 0, 5), mk('P2', 1, 3), mk('P3', 2, 8), mk('P4', 3, 2), mk('P5', 4, 4)], { quantum: 3 }) },
  ],
};

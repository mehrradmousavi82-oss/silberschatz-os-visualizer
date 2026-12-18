import { FrameBuilder, type SimulationFrame } from './types';

/* ------------------------------------------------------------------ */
/*  Race condition vs mutex lock                                       */
/* ------------------------------------------------------------------ */

export interface RaceParams {
  protection: 'none' | 'mutex';
  initial: number;
}

export type ThreadStatus = 'ready' | 'running' | 'blocked' | 'done';

export interface RaceState {
  protection: 'none' | 'mutex';
  counter: number;
  expected: number;
  initial: number;
  reg: [number | null, number | null];
  pc: [number, number];
  status: [ThreadStatus, ThreadStatus];
  lockHolder: 0 | 1 | null;
  lockWaiters: (0 | 1)[];
  inCS: (0 | 1)[];
  gate: 'open' | 'closed';
  code: [string[], string[]];
  last: { thread: 0 | 1; line: number } | null;
  /** "load" | "store" flash for beams. */
  mem: 'load' | 'store' | null;
  lostUpdate: boolean;
  finished: boolean;
}

export function buildRaceFrames(p: RaceParams): SimulationFrame<RaceState>[] {
  const fb = new FrameBuilder<RaceState>();
  const mutex = p.protection === 'mutex';
  const body = (t: 0 | 1) => {
    const r = `register${t + 1}`;
    return [`${r} = counter`, `${r} = ${r} ${t === 0 ? '+' : '−'} 1`, `counter = ${r}`];
  };
  const code: [string[], string[]] = [
    mutex ? ['acquire(lock)', ...body(0), 'release(lock)'] : body(0),
    mutex ? ['acquire(lock)', ...body(1), 'release(lock)'] : body(1),
  ];
  const off = mutex ? 1 : 0;
  const expected = p.initial;
  let counter = p.initial;
  const reg: [number | null, number | null] = [null, null];
  const readVal: [number | null, number | null] = [null, null];
  const pc: [number, number] = [0, 0];
  const status: [ThreadStatus, ThreadStatus] = ['ready', 'ready'];
  let holder: 0 | 1 | null = null;
  const waiters: (0 | 1)[] = [];
  let lost = false;
  const names = ['T0 (counter++)', 'T1 (counter−−)'];

  const inCS = (): (0 | 1)[] => {
    const res: (0 | 1)[] = [];
    ([0, 1] as const).forEach((t) => {
      if (mutex ? holder === t : pc[t] > 0 && pc[t] < 3) res.push(t);
    });
    return res;
  };
  const snap = (last: RaceState['last'], mem: RaceState['mem'], finished = false): RaceState => ({
    protection: p.protection, counter, expected, initial: p.initial,
    reg: [...reg], pc: [...pc], status: [...status], lockHolder: holder, lockWaiters: [...waiters],
    inCS: inCS(), gate: mutex && holder !== null ? 'closed' : 'open',
    code, last, mem, lostUpdate: lost, finished,
  });
  const metrics = () => [
    { label: 'counter', value: String(counter), tone: lost ? ('fault' as const) : ('run' as const) },
    { label: 'expected', value: String(expected), tone: 'ok' as const },
    { label: 'In CS', value: String(inCS().length), tone: inCS().length > 1 ? ('fault' as const) : undefined },
  ];

  let tick = 0;
  fb.push({
    clockTick: tick++,
    title: mutex ? 'Two threads, one mutex' : 'Two threads, no protection',
    narration: `Shared variable counter = ${p.initial}. T0 executes counter++ and T1 executes counter−−, so the correct final value is ${expected}. ${mutex ? 'Both critical sections are guarded by acquire(lock)/release(lock).' : 'Nothing guards the read-modify-write sequence, so the scheduler is free to interleave the three machine instructions of each thread.'}`,
    signal: 'info',
    state: snap(null, null),
    metrics: metrics(),
    highlights: { cameraFocusTarget: [0, 0, 0] },
  });

  const pattern: (0 | 1)[] = [0, 0, 1, 1, 0, 1];
  let pi = 0;
  const finished = (t: 0 | 1) => status[t] === 'done';
  let guard = 0;
  while ((!finished(0) || !finished(1)) && guard++ < 200) {
    // choose next runnable thread from the repeating pattern
    let t: 0 | 1 | null = null;
    for (let k = 0; k < pattern.length && t === null; k++) {
      const cand = pattern[(pi + k) % pattern.length]!;
      if (status[cand] !== 'blocked' && status[cand] !== 'done') {
        t = cand;
        pi = (pi + k + 1) % pattern.length;
      }
    }
    if (t === null) break;
    const other = (1 - t) as 0 | 1;
    const line = pc[t];
    const instr = code[t][line]!;
    status[t] = 'running';
    if (status[other] === 'running') status[other] = 'ready';
    let narr = '';
    let signal: 'run' | 'wait' | 'ok' | 'fault' = 'run';
    let mem: RaceState['mem'] = null;
    const nm = names[t]!;

    if (mutex && line === 0) {
      if (holder === null) {
        holder = t;
        pc[t]++;
        narr = `${nm} executes acquire(lock): the lock is free, so ${t === 0 ? 'T0' : 'T1'} takes it atomically and the optical gate closes behind it. Only the lock holder may enter the critical section.`;
      } else {
        status[t] = 'blocked';
        waiters.push(t);
        narr = `${nm} executes acquire(lock) but T${holder} holds it. T${t} is blocked (not spinning) and waits in the lock's queue - mutual exclusion keeps it out of the critical section.`;
        signal = 'wait';
      }
    } else if (line === off) {
      readVal[t] = counter;
      reg[t] = counter;
      mem = 'load';
      pc[t]++;
      narr = `${nm}: ${instr}. The thread loads counter (${counter}) into its private register. From now on its copy can go stale if another thread writes counter.`;
    } else if (line === off + 1) {
      reg[t] = (reg[t] ?? 0) + (t === 0 ? 1 : -1);
      pc[t]++;
      narr = `${nm}: ${instr}. The arithmetic happens only on the register, so counter in memory is still ${counter}.`;
    } else if (line === off + 2) {
      const stale = counter !== readVal[t];
      counter = reg[t] ?? counter;
      mem = 'store';
      pc[t]++;
      if (stale) {
        lost = true;
        signal = 'fault';
        narr = `${nm}: ${instr}. RACE CONDITION - the other thread changed counter after this thread read it, and this store blindly overwrites that update. One increment/decrement is lost: counter = ${counter}, but the correct value is ${expected}.`;
      } else {
        narr = `${nm}: ${instr}. The write is based on an up-to-date read, so no update is lost${mutex ? ' - the lock guarantees this' : ' (this time)'}.`;
      }
      if (!mutex) {
        if (pc[t] >= 3) status[t] = 'done';
      }
    } else {
      // release(lock)
      holder = null;
      pc[t]++;
      status[t] = 'done';
      narr = `${nm} executes release(lock): the gate opens.`;
      const w = waiters.shift();
      if (w !== undefined) {
        holder = w;
        status[w] = 'ready';
        pc[w]++;
        narr += ` The kernel wakes T${w}, which now owns the lock; its acquire() completes.`;
        signal = 'ok';
      }
    }
    if (!mutex && pc[t] >= 3) status[t] = 'done';

    tick++;
    fb.push({
      clockTick: tick,
      title: `${t === 0 ? 'T0' : 'T1'} · ${instr}`,
      narration: narr,
      signal,
      state: snap({ thread: t, line }, mem),
      metrics: metrics(),
      highlights: {
        activeIds: [`T${t}`],
        highlightedCycleIds: lost && signal === 'fault' ? ['counter'] : [],
        cameraFocusTarget: [0, 0, 0],
      },
    });
  }

  const ok = counter === expected;
  fb.push({
    clockTick: ++tick,
    title: ok ? `Final counter = ${counter} (correct)` : `Final counter = ${counter} (expected ${expected})`,
    narration: ok
      ? `Both threads finished and counter = ${counter}. ${mutex ? 'Because acquire()/release() made each read-modify-write indivisible, every interleaving gives the right answer.' : 'This particular interleaving happened to be harmless - but the outcome depends on scheduling, which is exactly what makes a race condition so hard to debug.'}`
      : `The result ${counter} is wrong. A critical section needs three guarantees: mutual exclusion, progress and bounded waiting. Turn on the mutex to restore mutual exclusion.`,
    signal: ok ? 'ok' : 'fault',
    state: snap(null, null, true),
    metrics: metrics(),
    highlights: { cameraFocusTarget: [0, 0, 0] },
  });
  return fb.frames;
}

export const RACE_PRESETS = [
  { id: 'race-none', label: 'Ch. 6.1 · counter++ / counter−− (no lock)', note: 'The textbook interleaving ends with counter = 4 instead of 5.', params: { protection: 'none' as const, initial: 5 } },
  { id: 'race-mutex', label: 'Ch. 6.5 · same program with a mutex lock', note: 'acquire()/release() serialises the critical sections.', params: { protection: 'mutex' as const, initial: 5 } },
];

/* ------------------------------------------------------------------ */
/*  Counting and binary semaphores                                     */
/* ------------------------------------------------------------------ */

export interface SemParams {
  kind: 'counting' | 'binary';
  initial: number;
  procs: number;
  hold: number;
}

export type SemProcState = 'idle' | 'blocked' | 'critical' | 'done';

export interface SemState {
  kind: 'counting' | 'binary';
  initial: number;
  value: number;
  waiters: string[];
  holders: string[];
  done: string[];
  procs: { id: string; state: SemProcState; arrival: number; leaves: number | null }[];
  op: { pid: string; kind: 'wait' | 'signal' } | null;
}

export function buildSemFrames(p: SemParams): SimulationFrame<SemState>[] {
  const fb = new FrameBuilder<SemState>();
  const initial = p.kind === 'binary' ? 1 : Math.max(1, p.initial);
  const n = Math.max(1, Math.min(8, p.procs));
  const hold = Math.max(1, p.hold);
  let value = initial;
  const procs = Array.from({ length: n }, (_, i) => ({
    id: `P${i + 1}`, state: 'idle' as SemProcState, arrival: i, leaves: null as number | null,
  }));
  const waiters: string[] = [];
  const get = (id: string) => procs.find((x) => x.id === id)!;
  const snap = (op: SemState['op']): SemState => ({
    kind: p.kind, initial, value, waiters: [...waiters],
    holders: procs.filter((x) => x.state === 'critical').map((x) => x.id),
    done: procs.filter((x) => x.state === 'done').map((x) => x.id),
    procs: procs.map((x) => ({ ...x })), op,
  });
  const metrics = () => [
    { label: 'S.value', value: String(value), tone: value < 0 ? ('wait' as const) : value === 0 ? ('fault' as const) : ('ok' as const) },
    { label: 'Blocked', value: String(waiters.length), tone: 'wait' as const },
    { label: 'In CS', value: String(procs.filter((x) => x.state === 'critical').length), tone: 'run' as const },
  ];

  fb.push({
    clockTick: 0,
    title: p.kind === 'binary' ? 'Binary semaphore (S = 1)' : `Counting semaphore (S = ${initial})`,
    narration: p.kind === 'binary'
      ? `A binary semaphore initialised to 1 behaves like a mutex lock. Each of the ${n} processes calls wait(S), uses the shared resource for ${hold} ticks and calls signal(S). Silberschatz's blocking implementation lets S.value go negative: its magnitude is the number of waiting processes.`
      : `A counting semaphore initialised to ${initial} guards ${initial} identical resource instances. Up to ${initial} processes may be inside at once; the rest block. A negative S.value counts the processes sleeping in the semaphore's waiting list.`,
    signal: 'info',
    state: snap(null),
    metrics: metrics(),
    highlights: { cameraFocusTarget: [0, 0, 0] },
  });

  let t = 0;
  const maxT = 200;
  while (procs.some((x) => x.state !== 'done') && t < maxT) {
    // signals first (processes leaving), then waits (arrivals)
    const leaving = procs.filter((x) => x.state === 'critical' && x.leaves === t);
    for (const lp of leaving) {
      value++;
      lp.state = 'done';
      lp.leaves = null;
      let narr = `${lp.id} finishes its critical work and calls signal(S): S.value++ → ${value}.`;
      let sig: 'ok' | 'run' = 'ok';
      if (value <= 0) {
        const w = waiters.shift()!;
        const wp = get(w);
        wp.state = 'critical';
        wp.leaves = t + hold;
        narr += ` Because S.value ≤ 0 someone is sleeping: the kernel removes ${w} from the waiting list and wakes it (wakeup(${w})). Its wait() returns and it enters the critical section.`;
        sig = 'run';
      } else {
        narr += ' Nobody was waiting, so the signal simply increments the count for a future wait().';
      }
      fb.push({ clockTick: t, title: `t=${t} · ${lp.id} signal(S)`, narration: narr, signal: sig, state: snap({ pid: lp.id, kind: 'signal' }), metrics: metrics(), highlights: { activeIds: [lp.id], cameraFocusTarget: [0, 0, 0] } });
    }
    const arriving = procs.filter((x) => x.state === 'idle' && x.arrival === t);
    for (const ap of arriving) {
      value--;
      if (value < 0) {
        ap.state = 'blocked';
        waiters.push(ap.id);
        fb.push({ clockTick: t, title: `t=${t} · ${ap.id} wait(S) blocks`, narration: `${ap.id} calls wait(S): S.value-- → ${value}. The value is negative, so no instance is free: ${ap.id} is placed in the semaphore's waiting list and block() moves it to the waiting state. It consumes no CPU while asleep (no busy waiting).`, signal: 'wait', state: snap({ pid: ap.id, kind: 'wait' }), metrics: metrics(), highlights: { activeIds: [ap.id], cameraFocusTarget: [0, 0, 0] } });
      } else {
        ap.state = 'critical';
        ap.leaves = t + hold;
        fb.push({ clockTick: t, title: `t=${t} · ${ap.id} wait(S) succeeds`, narration: `${ap.id} calls wait(S): S.value-- → ${value} (still ≥ 0), so an instance was free. ${ap.id} enters its critical section and will call signal(S) at t=${t + hold}.`, signal: 'run', state: snap({ pid: ap.id, kind: 'wait' }), metrics: metrics(), highlights: { activeIds: [ap.id], cameraFocusTarget: [0, 0, 0] } });
      }
    }
    t++;
  }
  fb.push({
    clockTick: t, title: 'All processes completed',
    narration: `S.value is back to its initial ${value}. wait() and signal() are atomic, so the count of free instances never drifted even though ${n} processes competed.`,
    signal: 'ok', state: snap(null), metrics: metrics(), highlights: { cameraFocusTarget: [0, 0, 0] },
  });
  return fb.frames;
}

export const SEM_PRESETS = [
  { id: 'sem-bin', label: 'Ch. 6.6 · binary semaphore (mutex)', note: 'S = 1: strict one-at-a-time access.', params: { kind: 'binary' as const, initial: 1, procs: 4, hold: 2 } },
  { id: 'sem-count', label: 'Ch. 6.6 · counting semaphore, 3 instances', note: 'Three printers shared by five processes.', params: { kind: 'counting' as const, initial: 3, procs: 5, hold: 3 } },
  { id: 'sem-count2', label: 'Counting semaphore, 2 instances, 6 processes', note: 'Heavy contention: the waiting list grows to 4.', params: { kind: 'counting' as const, initial: 2, procs: 6, hold: 4 } },
];

/* ------------------------------------------------------------------ */
/*  Bounded buffer (producer-consumer)                                 */
/* ------------------------------------------------------------------ */

export interface BufferParams {
  size: number;
  items: number;
  scenario: 'balanced' | 'producer-fast' | 'consumer-fast';
}

export interface BufThread {
  pc: number;
  status: 'ready' | 'running' | 'blocked' | 'done';
  waitingOn: 'empty' | 'full' | 'mutex' | null;
}

export interface BufferState {
  size: number;
  slots: (number | null)[];
  inPtr: number;
  outPtr: number;
  empty: number;
  full: number;
  mutex: number;
  queues: { empty: string[]; full: string[]; mutex: string[] };
  producer: BufThread;
  consumer: BufThread;
  produced: number;
  consumed: number;
  items: number;
  last: { who: 'P' | 'C'; line: number } | null;
  codeP: string[];
  codeC: string[];
  flash: { slot: number; kind: 'add' | 'remove' } | null;
}

export function buildBufferFrames(p: BufferParams): SimulationFrame<BufferState>[] {
  const fb = new FrameBuilder<BufferState>();
  const size = Math.max(2, Math.min(8, p.size));
  const total = Math.max(1, Math.min(12, p.items));
  const slots: (number | null)[] = Array(size).fill(null);
  let inP = 0, outP = 0;
  const sem = { empty: size, full: 0, mutex: 1 };
  const queues = { empty: [] as string[], full: [] as string[], mutex: [] as string[] };
  const prod: BufThread = { pc: 0, status: 'ready', waitingOn: null };
  const cons: BufThread = { pc: 0, status: 'ready', waitingOn: null };
  let produced = 0, consumed = 0;
  let nextItem = 1;
  const held: { P: number | null; C: number | null } = { P: null, C: null };
  const codeP = ['wait(empty)', 'wait(mutex)', 'buffer[in] = item; in = (in+1) % n', 'signal(mutex)', 'signal(full)'];
  const codeC = ['wait(full)', 'wait(mutex)', 'item = buffer[out]; out = (out+1) % n', 'signal(mutex)', 'signal(empty)'];

  const snap = (last: BufferState['last'], flash: BufferState['flash']): BufferState => ({
    size, slots: [...slots], inPtr: inP, outPtr: outP, empty: sem.empty, full: sem.full, mutex: sem.mutex,
    queues: { empty: [...queues.empty], full: [...queues.full], mutex: [...queues.mutex] },
    producer: { ...prod }, consumer: { ...cons }, produced, consumed, items: total, last, codeP, codeC, flash,
  });
  const metrics = () => [
    { label: 'empty', value: String(sem.empty), tone: sem.empty <= 0 ? ('fault' as const) : ('ok' as const) },
    { label: 'full', value: String(sem.full), tone: sem.full <= 0 ? ('wait' as const) : ('run' as const) },
    { label: 'mutex', value: String(sem.mutex), tone: sem.mutex <= 0 ? ('fault' as const) : undefined },
    { label: 'Items', value: `${consumed}/${total}` },
  ];

  const patterns: Record<BufferParams['scenario'], ('P' | 'C')[]> = {
    balanced: ['P', 'P', 'C', 'C'],
    'producer-fast': ['P', 'P', 'P', 'P', 'P', 'C'],
    'consumer-fast': ['C', 'C', 'C', 'C', 'C', 'P'],
  };
  const pat = patterns[p.scenario];

  let tick = 0;
  fb.push({
    clockTick: tick++,
    title: `Bounded buffer, n = ${size}`,
    narration: `A producer and a consumer share a circular buffer of ${size} slots. Three semaphores coordinate them: empty = ${size} (free slots), full = 0 (filled slots) and mutex = 1 (exclusive access to the buffer indices). The producer will make ${total} items.`,
    signal: 'info', state: snap(null, null), metrics: metrics(), highlights: { cameraFocusTarget: [0, 0, 0] },
  });

  const doWait = (name: 'empty' | 'full' | 'mutex', who: 'P' | 'C'): boolean => {
    sem[name]--;
    if (sem[name] < 0) {
      queues[name].push(who);
      return false;
    }
    return true;
  };
  const doSignal = (name: 'empty' | 'full' | 'mutex'): 'P' | 'C' | null => {
    sem[name]++;
    if (sem[name] <= 0) {
      return queues[name].shift() ?? null;
    }
    return null;
  };

  let pi = 0;
  let guard = 0;
  while ((consumed < total) && guard++ < 1200) {
    let who: 'P' | 'C' | null = null;
    for (let k = 0; k < pat.length && who === null; k++) {
      const c = pat[(pi + k) % pat.length]!;
      const th = c === 'P' ? prod : cons;
      if (th.status !== 'blocked' && th.status !== 'done') {
        who = c;
        pi = (pi + k + 1) % pat.length;
      }
    }
    if (who === null) break;
    const th = who === 'P' ? prod : cons;
    const other = who === 'P' ? cons : prod;
    th.status = 'running';
    if (other.status === 'running') other.status = 'ready';
    const line = th.pc;
    const code = who === 'P' ? codeP : codeC;
    const name = who === 'P' ? 'Producer' : 'Consumer';
    let narr = '';
    let signal: 'run' | 'wait' | 'ok' | 'fault' = 'run';
    let flash: BufferState['flash'] = null;
    const advance = () => {
      th.pc++;
      if (th.pc >= code.length) {
        th.pc = 0;
        if (who === 'P') {
          produced++;
          if (produced >= total) th.status = 'done';
        } else {
          consumed++;
          if (consumed >= total) th.status = 'done';
        }
      }
    };
    const wake = (w: 'P' | 'C' | null, via: string) => {
      if (!w) return '';
      const wt = w === 'P' ? prod : cons;
      wt.status = 'ready';
      wt.waitingOn = null;
      // woken thread's wait() completes
      wt.pc++;
      return ` ${w === 'P' ? 'Producer' : 'Consumer'} was sleeping on ${via}; it is woken and its wait() returns.`;
    };

    if (who === 'P') {
      if (line === 0) {
        if (held.P === null) { held.P = nextItem++; }
        if (doWait('empty', 'P')) { narr = `Producer: wait(empty) → empty = ${sem.empty}. A free slot is reserved for item ${held.P}.`; advance(); }
        else { th.status = 'blocked'; th.waitingOn = 'empty'; narr = `Producer: wait(empty) → empty = ${sem.empty} < 0. The buffer is FULL, so the producer blocks until the consumer frees a slot. It sleeps instead of spinning.`; signal = 'wait'; }
      } else if (line === 1) {
        if (doWait('mutex', 'P')) { narr = `Producer: wait(mutex) → mutex = ${sem.mutex}. It now has exclusive access to the buffer indices.`; advance(); }
        else { th.status = 'blocked'; th.waitingOn = 'mutex'; narr = `Producer: wait(mutex) blocks - the consumer is inside its critical section.`; signal = 'wait'; }
      } else if (line === 2) {
        const idx = inP;
        slots[idx] = held.P;
        inP = (inP + 1) % size;
        flash = { slot: idx, kind: 'add' };
        narr = `Producer stores item ${held.P} in slot ${idx} and advances in to ${inP} (modulo ${size}).`;
        held.P = null;
        advance();
      } else if (line === 3) {
        const w = doSignal('mutex');
        narr = `Producer: signal(mutex) → mutex = ${sem.mutex}.${wake(w, 'mutex')}`;
        advance();
      } else {
        const w = doSignal('full');
        narr = `Producer: signal(full) → full = ${sem.full}. One more item is available for the consumer.${wake(w, 'full')}`;
        signal = 'ok';
        advance();
      }
    } else {
      if (line === 0) {
        if (doWait('full', 'C')) { narr = `Consumer: wait(full) → full = ${sem.full}. At least one item is available.`; advance(); }
        else { th.status = 'blocked'; th.waitingOn = 'full'; narr = `Consumer: wait(full) → full = ${sem.full} < 0. The buffer is EMPTY, so the consumer blocks until the producer signals(full).`; signal = 'wait'; }
      } else if (line === 1) {
        if (doWait('mutex', 'C')) { narr = `Consumer: wait(mutex) → mutex = ${sem.mutex}. Exclusive access to the buffer indices.`; advance(); }
        else { th.status = 'blocked'; th.waitingOn = 'mutex'; narr = `Consumer: wait(mutex) blocks - the producer is inside its critical section.`; signal = 'wait'; }
      } else if (line === 2) {
        const idx = outP;
        const item = slots[idx];
        slots[idx] = null;
        outP = (outP + 1) % size;
        flash = { slot: idx, kind: 'remove' };
        narr = `Consumer removes item ${item} from slot ${idx} and advances out to ${outP}.`;
        advance();
      } else if (line === 3) {
        const w = doSignal('mutex');
        narr = `Consumer: signal(mutex) → mutex = ${sem.mutex}.${wake(w, 'mutex')}`;
        advance();
      } else {
        const w = doSignal('empty');
        narr = `Consumer: signal(empty) → empty = ${sem.empty}. A slot is free again.${wake(w, 'empty')}`;
        signal = 'ok';
        advance();
      }
    }

    fb.push({
      clockTick: tick++,
      title: `${name} · ${code[line]}`,
      narration: narr,
      signal,
      state: snap({ who, line }, flash),
      metrics: metrics(),
      highlights: { activeIds: [who === 'P' ? 'producer' : 'consumer'], cameraFocusTarget: [0, 0, 0] },
    });
  }
  fb.push({
    clockTick: tick, title: 'All items produced and consumed',
    narration: `${consumed} items passed through the ring buffer in order without loss or duplication. empty + full = ${sem.empty + sem.full} = n at quiescence, which is the invariant the semaphores enforce.`,
    signal: 'ok', state: snap(null, null), metrics: metrics(), highlights: { cameraFocusTarget: [0, 0, 0] },
  });
  return fb.frames;
}

export const BUFFER_PRESETS = [
  { id: 'buf-bal', label: 'Ch. 6.1/6.6 · balanced producer & consumer', note: 'n = 4, 6 items.', params: { size: 4, items: 6, scenario: 'balanced' as const } },
  { id: 'buf-pf', label: 'Fast producer → buffer fills, producer blocks', note: 'Watch wait(empty) put the producer to sleep.', params: { size: 4, items: 8, scenario: 'producer-fast' as const } },
  { id: 'buf-cf', label: 'Fast consumer → buffer empties, consumer blocks', note: 'Watch wait(full) put the consumer to sleep.', params: { size: 5, items: 6, scenario: 'consumer-fast' as const } },
];

/* ------------------------------------------------------------------ */
/*  Dining philosophers                                                */
/* ------------------------------------------------------------------ */

export interface PhilParams {
  mode: 'naive' | 'asymmetric';
  count: number;
}

export type PhilState = 'thinking' | 'hungry' | 'blocked' | 'eating' | 'done';

export interface PhilosophersState {
  mode: 'naive' | 'asymmetric';
  n: number;
  phil: { id: string; state: PhilState; held: number[]; wants: number | null; meals: number; order: [number, number] }[];
  chop: { id: string; owner: number | null }[];
  deadlock: boolean;
  cycle: string[];
  cycleEdges: string[];
  eating: number;
}

export function buildPhilFrames(p: PhilParams): SimulationFrame<PhilosophersState>[] {
  const fb = new FrameBuilder<PhilosophersState>();
  const n = Math.max(3, Math.min(8, p.count));
  const left = (i: number) => i;
  const right = (i: number) => (i + 1) % n;
  const order = (i: number): [number, number] =>
    p.mode === 'naive' || i % 2 === 0 ? [left(i), right(i)] : [right(i), left(i)];
  const phil = Array.from({ length: n }, (_, i) => ({
    id: `P${i}`, state: 'thinking' as PhilState, held: [] as number[], wants: null as number | null, meals: 0, order: order(i),
  }));
  const chop = Array.from({ length: n }, (_, i) => ({ id: `C${i}`, owner: null as number | null }));
  const stage = Array(n).fill(0) as number[];
  const eatLeft = Array(n).fill(0) as number[];
  const announced = Array(n).fill(false) as boolean[];
  let deadlock = false;
  let cycle: string[] = [];
  let cycleEdges: string[] = [];
  let tick = 0;

  const snap = (): PhilosophersState => ({
    mode: p.mode, n,
    phil: phil.map((x) => ({ ...x, held: [...x.held] })),
    chop: chop.map((c) => ({ ...c })),
    deadlock, cycle: [...cycle], cycleEdges: [...cycleEdges],
    eating: phil.filter((x) => x.state === 'eating').length,
  });
  const metrics = () => [
    { label: 'Eating', value: String(phil.filter((x) => x.state === 'eating').length), tone: 'run' as const },
    { label: 'Blocked', value: String(phil.filter((x) => x.state === 'blocked').length), tone: 'wait' as const },
    { label: 'Fed', value: `${phil.filter((x) => x.state === 'done').length}/${n}`, tone: 'ok' as const },
    { label: 'Deadlock', value: deadlock ? 'YES' : 'no', tone: deadlock ? ('fault' as const) : undefined },
  ];
  const push = (title: string, narration: string, signal: 'run' | 'wait' | 'ok' | 'fault' | 'info', active: string[]) => {
    fb.push({
      clockTick: tick++, title, narration, signal, state: snap(), metrics: metrics(),
      highlights: {
        activeIds: active, highlightedCycleIds: [...cycle], activeEdgeIds: [...cycleEdges],
        cameraFocusTarget: deadlock ? [0, 0, 0] : null,
      },
    });
  };

  push(
    p.mode === 'naive' ? 'Naive solution: left chopstick first' : 'Asymmetric solution',
    p.mode === 'naive'
      ? `${n} philosophers share ${n} chopsticks (one semaphore each, initially 1). Every philosopher runs: wait(left); wait(right); eat; signal(left); signal(right). Mutual exclusion holds, but nothing prevents all ${n} from grabbing their left chopstick at once.`
      : `Same table, but odd-numbered philosophers pick up the RIGHT chopstick first while even-numbered ones pick up the LEFT first. This breaks the circular-wait condition, one of the four necessary conditions for deadlock.`,
    'info', [],
  );
  for (const x of phil) x.state = 'hungry';
  push('Everyone gets hungry',
    p.mode === 'naive'
      ? 'All philosophers stop thinking at the same moment and head for their left chopstick - the worst case for this protocol.'
      : 'All philosophers become hungry at once, but their chopstick order differs.',
    'wait', phil.map((x) => x.id));

  const findCycle = (start: number): { nodes: string[]; edges: string[] } | null => {
    const seen: number[] = [];
    let cur = start;
    while (!seen.includes(cur)) {
      seen.push(cur);
      const w = phil[cur]!.wants;
      if (w === null) return null;
      const owner = chop[w]!.owner;
      if (owner === null) return null;
      cur = owner;
    }
    const startAt = seen.indexOf(cur);
    const loop = seen.slice(startAt);
    const nodes: string[] = [];
    const edges: string[] = [];
    loop.forEach((pi, k) => {
      const w = phil[pi]!.wants!;
      const nxt = loop[(k + 1) % loop.length]!;
      nodes.push(`P${pi}`, `C${w}`);
      edges.push(`req-P${pi}-C${w}`, `own-C${w}-P${nxt}`);
    });
    return { nodes, edges };
  };

  let rounds = 0;
  while (phil.some((x) => x.state !== 'done') && rounds++ < 80) {
    let progress = false;
    for (let i = 0; i < n; i++) {
      const ph = phil[i]!;
      if (ph.state === 'done') continue;
      if (ph.state === 'eating') {
        eatLeft[i]!--;
        progress = true;
        if (eatLeft[i]! <= 0) {
          const [a, b] = ph.order;
          chop[a]!.owner = null; chop[b]!.owner = null;
          ph.held = [];
          ph.meals++;
          ph.state = 'done';
          push(`P${i} finishes eating`, `P${i} calls signal() on C${a} and C${b}; both chopsticks become available to the neighbours.`, 'ok', [ph.id, `C${a}`, `C${b}`]);
        }
        continue;
      }
      const target = ph.order[stage[i]!]!;
      const lbl = target === left(i) ? 'left' : 'right';
      if (chop[target]!.owner === null) {
        chop[target]!.owner = i;
        ph.held.push(target);
        ph.wants = null;
        progress = true;
        announced[i] = false;
        if (stage[i] === 0) {
          stage[i] = 1;
          ph.state = 'hungry';
          push(`P${i} takes ${lbl} chopstick C${target}`,
            `wait(C${target}) succeeds for P${i}. ${p.mode === 'naive' ? 'It will now reach for its other chopstick.' : `As an ${i % 2 === 0 ? 'even' : 'odd'}-numbered philosopher its first choice is the ${lbl} one.`}`,
            'run', [ph.id, `C${target}`]);
        } else {
          ph.state = 'eating';
          eatLeft[i] = 2;
          push(`P${i} takes ${lbl} chopstick C${target} and starts eating`,
            `P${i} now holds both chopsticks (C${ph.order[0]} and C${ph.order[1]}), so it is inside its critical section and eats. Neighbours that need either chopstick must wait.`,
            'run', [ph.id, `C${ph.order[0]}`, `C${ph.order[1]}`]);
        }
      } else {
        ph.state = 'blocked';
        ph.wants = target;
        if (!announced[i]) {
          announced[i] = true;
          const owner = chop[target]!.owner!;
          push(`P${i} blocks on C${target}`,
            `wait(C${target}) blocks: P${owner} holds that chopstick. P${i} keeps ${ph.held.length ? `C${ph.held[0]}` : 'nothing'} while it waits (hold-and-wait).`,
            'wait', [ph.id, `C${target}`]);
        }
      }
    }
    if (!progress && phil.some((x) => x.state !== 'done')) {
      for (let i = 0; i < n && !deadlock; i++) {
        const c = findCycle(i);
        if (c) {
          deadlock = true;
          cycle = c.nodes;
          cycleEdges = c.edges;
        }
      }
      push('DEADLOCK: circular wait among philosophers',
        `No philosopher can make progress. ${cycle.length ? `The wait-for cycle is ${[...cycle, cycle[0]].join(' → ')}.` : ''} All four Coffman conditions hold: mutual exclusion (a chopstick has one owner), hold-and-wait (each holds one while waiting for another), no preemption (chopsticks cannot be taken away) and circular wait. They will starve forever unless the protocol changes.`,
        'fault', cycle);
      return fb.frames;
    }
  }
  push('Every philosopher has eaten',
    p.mode === 'asymmetric'
      ? 'The asymmetric ordering imposes a global ordering on how resources are requested, so a circular wait can never form. Some philosophers waited, but someone could always make progress: deadlock-free. (It does not by itself prevent starvation.)'
      : 'This run finished without deadlock.',
    'ok', []);
  return fb.frames;
}

export const PHIL_PRESETS = [
  { id: 'phil-naive', label: 'Ch. 8.1 · naive: everyone picks left first', note: 'Reaches circular wait after five wait() calls.', params: { mode: 'naive' as const, count: 5 } },
  { id: 'phil-asym', label: 'Ch. 7.1 · asymmetric (deadlock-free)', note: 'Odd philosophers reach right first.', params: { mode: 'asymmetric' as const, count: 5 } },
];

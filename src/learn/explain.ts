/**
 * Turns a simulation frame into a lesson: a causal chain, one plain sentence, an analogy and a
 * live rule tracker. Read-only over engine state; nothing here changes a simulation.
 */
import type { AlgoId, SimulationFrame } from '@/engine/types';
import { fmt, vecStr } from '@/engine/types';
import type { RagState } from '@/engine/rag';
import type { DetectionState } from '@/engine/detection';
import type { BankerState } from '@/engine/banker';
import type { CpuState } from '@/engine/cpu';
import type { SyscallState } from '@/engine/syscall';
import type { AmdahlState } from '@/engine/amdahl';
import type { BufferState, PhilosophersState, RaceState, SemState } from '@/engine/sync';

export type StepState = 'done' | 'now' | 'next' | 'alert' | 'good';
export interface ChainStep { text: string; state: StepState }
/** on: the rule holds. off: not (yet). warn: a condition that is present and part of the danger. bad: violated. */
export type RuleState = 'on' | 'off' | 'warn' | 'bad';
export interface Rule { name: string; state: RuleState; value: string }
export interface Lesson {
  chain: ChainStep[];
  now: string;
  analogy: { title: string; body: string };
  rules: { title: string; items: Rule[] };
}

const list = (ids: string[]) => (ids.length ? ids.join(', ') : 'none');
const step = (text: string, state: StepState): ChainStep => ({ text, state });
const rule = (name: string, state: RuleState, value: string): Rule => ({ name, state, value });

/** The last three events, oldest first: the story for queue-driven algorithms. */
function recent(frames: SimulationFrame[], i: number): ChainStep[] {
  const from = Math.max(0, i - 2);
  return frames.slice(from, i + 1).map((f, k) => step(f.title, from + k < i ? 'done' : f.signal === 'fault' ? 'alert' : 'now'));
}

/* ------------------------------ deadlock ------------------------------ */
function rag(f: SimulationFrame<RagState>, preempted: string | null): Lesson {
  const s = f.state;
  const allocs = s.edges.filter((e) => e.kind === 'alloc');
  const reqs = s.edges.filter((e) => e.kind === 'request');
  const holdWait = reqs.find((r) => allocs.some((a) => a.to === r.from));
  const held = holdWait ? allocs.find((a) => a.to === holdWait.from) : allocs[0];
  const dead = s.status === 'deadlock';
  const broken = !dead && preempted !== null;

  const chain = [
    held ? step(`${held.to} holds ${held.from}`, 'done') : step('Nothing is held yet', 'now'),
    holdWait ? step(`${holdWait.from} waits for ${holdWait.to}`, dead || broken ? 'done' : 'now') : step('Someone asks for a busy resource', 'next'),
    broken ? step(`${preempted} preempted: cycle broken`, 'good')
      : dead ? step('The waits close into a circle', 'alert')
      : s.status === 'cycle-no-deadlock' ? step('A circle, but a spare instance exists', 'now')
      : step('Do the waits close a circle?', 'next'),
  ];

  const lastReq = reqs[reqs.length - 1];
  const now = dead
    ? `${list(s.deadlocked)} each hold one thing and wait for the next one. No one can move unless the system steps in.`
    : broken
      ? `The system took a resource back from ${preempted} and gave it to the process waiting for it. That process can now finish and free the rest.`
      : lastReq
        ? `${lastReq.from} is blocked, waiting for ${lastReq.to}. It keeps what it already holds while it waits.`
        : allocs.length
          ? 'Resources are being handed out. Every request so far has been granted at once.'
          : 'An empty graph. Prisms are processes; glass sockets are resources, with their free tokens inside.';

  const analogy = broken
    ? { title: 'One car backs out', body: 'At the locked junction one driver is made to reverse. The car it was blocking drives off, and the others follow one by one.' }
    : dead
      ? { title: 'Four cars at a four-way junction', body: 'Each car has nosed into its quarter and waits for the car on its right. Every driver is being reasonable, and nobody will ever move.' }
      : { title: 'Cars rolling into a junction', body: 'Taking your own quarter of the crossing is harmless. Trouble starts when you hold it while waiting for someone else’s.' };

  return {
    chain, now, analogy,
    rules: {
      title: 'Coffman conditions: deadlock needs all four',
      items: [
        rule('Mutual exclusion', allocs.length ? 'warn' : 'off', allocs.length ? 'a token has one owner' : 'nothing held yet'),
        rule('Hold and wait', holdWait ? 'warn' : 'off', holdWait ? `${holdWait.from} holds and waits` : 'no holder is waiting'),
        rule('No preemption', broken ? 'on' : allocs.length ? 'warn' : 'off', broken ? `broken: taken from ${preempted}` : 'only the owner releases'),
        rule('Circular wait', dead ? 'bad' : 'off', dead ? `${s.deadlocked.length} processes in a ring` : s.status === 'cycle-no-deadlock' ? 'cycle, but not deadlock' : 'no ring'),
      ],
    },
  };
}

function detection(f: SimulationFrame<DetectionState>): Lesson {
  const s = f.state;
  const holds = s.allocation.some((r) => r.some((v) => v > 0));
  const holdWait = s.processes.filter((_, i) => s.allocation[i]!.some((v) => v > 0) && s.request[i]!.some((v) => v > 0));
  const stuck = s.done && s.deadlocked.length > 0;
  const cur = s.current !== null ? s.processes[s.current]! : null;
  return {
    chain: [
      step(`Start with what is free: ${vecStr(s.available)}`, s.order.length || s.done ? 'done' : 'now'),
      step(s.order.length ? `Can finish: ${s.order.join(', ')}` : 'Find a request that fits', s.done ? 'done' : s.order.length ? 'now' : 'next'),
      s.done ? (stuck ? step(`Stuck: ${list(s.deadlocked)}`, 'alert') : step('Everyone can finish', 'good')) : step('Is anyone left stuck?', 'next'),
    ],
    now: stuck
      ? `No remaining request fits in what is free, so ${list(s.deadlocked)} can never finish. They are deadlocked.`
      : s.done
        ? 'Every process could get what it asked for in some order, so nobody is deadlocked.'
        : cur
          ? s.currentOk ? `${cur}'s request fits in Work, so assume it finishes and hands everything back.` : `${cur}'s request does not fit in Work yet. Try another process first.`
          : 'Let each process that can be satisfied finish and return its resources. Whoever is left over is deadlocked.',
    analogy: { title: 'A kitchen with shared pans', body: 'Ask which cook could finish with the pans now free. That cook’s pans come back, so ask again. Cooks who are never picked are stuck.' },
    rules: {
      title: 'Coffman conditions',
      items: [
        rule('Mutual exclusion', holds ? 'warn' : 'off', 'instances are not shared'),
        rule('Hold and wait', holdWait.length ? 'warn' : 'off', holdWait.length ? list(holdWait) : 'no one'),
        rule('No preemption', holds ? 'warn' : 'off', 'returned only on finish'),
        rule('Circular wait', stuck ? 'bad' : 'off', stuck ? list(s.deadlocked) : s.done ? 'none found' : 'still checking'),
      ],
    },
  };
}

function banker(f: SimulationFrame<BankerState>): Lesson {
  const s = f.state;
  const unsafe = s.verdict === 'unsafe' || s.verdict === 'denied-unsafe';
  const safe = s.verdict === 'safe' || s.verdict === 'granted';
  const denied = s.verdict?.startsWith('denied');
  const cur = s.current !== null ? s.processes[s.current]! : null;
  const req = s.request;
  const checking = s.phase === 'safety' || s.phase === 'verdict';
  const chain = req
    ? [
        step(`${req.pid} asks for ${vecStr(req.vec)}`, s.phase === 'resource-request' ? 'now' : 'done'),
        step('Pretend to grant it', s.phase === 'pretend' ? 'now' : checking ? 'done' : 'next'),
        s.verdict === 'granted' ? step('A safe order exists: grant', 'good')
          : s.verdict === 'denied-unsafe' ? step('No safe order: refuse', 'alert')
          : s.verdict === 'denied-exceeds' ? step('More than declared: refuse', 'alert')
          : s.verdict === 'denied-wait' ? step('Not free yet: wait', 'alert')
          : step('Can everyone still finish?', s.phase === 'safety' ? 'now' : 'next'),
      ]
    : [
        step(`Free right now: ${vecStr(s.available)}`, s.phase === 'init' ? 'now' : 'done'),
        step(s.safeSeq.length ? `Safe order so far: ${s.safeSeq.join(', ')}` : 'Find a Need that fits', s.phase === 'safety' ? 'now' : safe || unsafe ? 'done' : 'next'),
        safe ? step('Every process can finish: safe', 'good') : unsafe ? step('Someone may never finish: unsafe', 'alert') : step('Can everyone finish?', 'next'),
      ];
  const now = s.verdict === 'granted' ? `Even after granting, everyone can finish in the order ${s.safeSeq.join(', ')}. The request is allowed.`
    : s.verdict === 'safe' ? `There is an order (${s.safeSeq.join(', ')}) in which every process gets its maximum and finishes. The state is safe.`
    : unsafe ? 'Handing these over could leave no way for everyone to finish, so the banker says no.'
    : s.verdict === 'denied-exceeds' ? 'The process asked for more than the maximum it declared, so the request is an error.'
    : s.verdict === 'denied-wait' ? 'There are not enough free instances right now, so the process has to wait.'
    : s.phase === 'pretend' ? 'On paper only, the resources are handed over. Now test whether that state is still safe.'
    : cur ? (s.currentOk ? `${cur} needs no more than what is free, so it can finish and return its resources.` : `${cur} might need more than is free. Skip it for now.`)
    : 'Before lending anything, the banker checks that some order still lets every customer borrow their maximum and repay.';
  return {
    chain, now,
    analogy: { title: 'A cautious bank manager', body: 'Each customer has a credit limit. The bank lends only if it could still satisfy one customer after another, even if all of them asked for their full limit.' },
    rules: {
      title: 'Coffman conditions (avoidance stops the fourth)',
      items: [
        rule('Mutual exclusion', 'warn', 'instances are not shared'),
        rule('Hold and wait', 'warn', 'holds some, may ask more'),
        rule('No preemption', 'warn', 'returned only on finish'),
        rule('Circular wait', safe ? 'on' : 'off', s.verdict === 'denied-unsafe' ? 'refused before it can form' : unsafe ? 'not formed, but possible' : safe ? 'prevented: safe order' : denied ? 'request held back' : 'being checked'),
      ],
    },
  };
}

/* ------------------------------ module 1 ------------------------------ */
function syscall(f: SimulationFrame<SyscallState>): Lesson {
  const s = f.state;
  const p = s.phase;
  const from = Math.max(0, Math.min(p - 1, s.phases.length - 3));
  const chain = s.phases.slice(from, from + 3).map((text, k) => step(text, from + k < p ? 'done' : from + k === p ? 'now' : 'next'));
  const user = s.modeBit === 1;
  const saved = [s.pcbA, s.pcbB].filter((b) => b.saved.pc !== '-').map((b) => b.pid);
  return {
    chain,
    now: user
      ? `Process ${s.actor === 'B' ? 'B' : 'A'} runs in user mode, where privileged instructions are forbidden. Only a trap or an interrupt gets into the kernel.`
      : s.transition === 'trap' ? 'The hardware flips the mode bit to 0 and jumps to a fixed kernel entry point. The program cannot choose where it lands.'
      : s.transition === 'switch' ? 'The kernel loads another process’s saved registers from its PCB. That swap is the context switch.'
      : 'The kernel is running with full privilege. It drops back to user mode when it is done.',
    analogy: s.scenario === 'timer'
      ? { title: 'A chess clock', body: 'No player decides when their turn ends. The clock rings, the position is written down, and the other player sits down.' }
      : { title: 'A restaurant kitchen', body: 'Diners never walk into the kitchen. They hand an order to the waiter, who carries it through one door and brings the food back.' },
    rules: {
      title: 'Mode bit and PCB tracker',
      items: [
        rule('Mode bit', user ? 'on' : 'warn', user ? '1: user mode' : '0: kernel mode'),
        rule('Privileged instructions', user ? 'off' : 'warn', user ? 'blocked by hardware' : 'allowed'),
        rule('Saved context', saved.length ? 'on' : 'off', saved.length ? `in PCB ${saved.join(' and ')}` : 'nothing saved yet'),
        rule('Process A state', s.pcbA.status === 'waiting' ? 'warn' : 'on', s.pcbA.status === 'kernel' ? 'in the kernel' : s.pcbA.status),
      ],
    },
  };
}

const CPU_ANALOGY: Record<string, { title: string; body: string }> = {
  fcfs: { title: 'One checkout line', body: 'People are served in the order they arrived. One full trolley at the front makes everyone holding a single item wait.' },
  sjf: { title: 'Smallest basket first', body: 'The cashier picks whoever has the fewest items. Average waiting drops, but you must know basket sizes, and a big trolley can wait forever.' },
  srtf: { title: 'A barber who takes quick trims', body: 'Halfway through a long cut, someone needs only two snips. The barber does those first, then comes back.' },
  priority: { title: 'Emergency-room triage', body: 'The most urgent patient goes next, not the one who arrived first. Without ageing, a mild case can wait all night.' },
  rr: { title: 'One swing, many children', body: 'Each child gets a fixed turn and then goes to the back of the line. Nobody waits long, but changing places takes time.' },
};

function cpu(algo: AlgoId, f: SimulationFrame<CpuState>): Lesson {
  const s = f.state;
  const running = s.running ? s.procs.find((p) => p.id === s.running)! : null;
  const done = s.procs.filter((p) => p.state === 'done');
  const last = [...s.gantt].reverse().find((g) => g.pid !== null);
  const all = done.length === s.procs.length;
  const why: Record<string, string> = {
    fcfs: 'it arrived first', sjf: 'it had the shortest next burst', srtf: 'it has the least time left',
    priority: 'it has the highest priority', rr: 'it was at the head of the queue',
  };
  return {
    chain: all
      ? [step('Every process arrived', 'done'), step('Each got the CPU', 'done'), step('All terminated', 'good')]
      : [
          step(s.readyQueue.length ? `Ready: ${s.readyQueue.join(', ')}` : 'Ready queue is empty', running ? 'done' : 'now'),
          step(running ? `Scheduler chose ${running.id}` : 'Scheduler waits for work', running ? 'done' : 'next'),
          running ? step(`${running.id} runs, ${running.remaining} left`, 'now') : step(last ? `${last.pid} ran last` : 'CPU idle', 'next'),
        ],
    now: all
      ? `All ${done.length} processes have finished. Compare the average waiting time with another policy on the same processes.`
      : running
        ? `${running.id} holds the CPU because ${why[algo]}. ${s.readyQueue.length ? `${list(s.readyQueue)} ${s.readyQueue.length === 1 ? 'waits' : 'wait'} in the ready queue.` : 'Nothing else is waiting.'}`
        : 'The CPU has nothing assigned yet. The scheduler picks a process as soon as one is ready.',
    analogy: CPU_ANALOGY[algo]!,
    rules: {
      title: 'Process state tracker',
      items: [
        rule('Running', running ? 'on' : 'off', running ? `${running.id}, ${running.remaining} tick${running.remaining === 1 ? '' : 's'} left` : 'CPU idle'),
        rule('Ready', s.readyQueue.length ? 'on' : 'off', list(s.readyQueue)),
        rule('Waiting for I/O', s.ioQueue.length ? 'warn' : 'off', list(s.ioQueue)),
        rule('Preemption', algo === 'rr' || algo === 'srtf' ? 'on' : 'off',
          algo === 'rr' ? (s.quantumLeft !== null && running ? `${s.quantumLeft} of ${s.quantum} ticks left` : `every ${s.quantum} ticks`) : algo === 'srtf' ? 'on a shorter arrival' : 'none: runs to the end'),
      ],
    },
  };
}

function amdahl(f: SimulationFrame<AmdahlState>): Lesson {
  const s = f.state;
  const serial = 1 - s.S;
  const ceiling = isFinite(s.limit) ? `${fmt(s.limit, 1)}×` : 'none';
  return {
    chain: [
      step(`${fmt(s.S * 100, 0)}% of the job can be split`, 'done'),
      step(`Share it across ${s.N} core${s.N > 1 ? 's' : ''}`, 'done'),
      step(`${fmt(s.speedup, 2)}× faster, ceiling ${ceiling}`, 'now'),
    ],
    now: serial > 0
      ? `The ${fmt(serial * 100, 0)}% that must run one step at a time never gets shorter, so extra cores help less and less.`
      : 'With nothing serial, speedup grows with every core. Real programs are never like this.',
    analogy: { title: 'Painting a house with friends', body: 'Ten painters split the walls, but only one fits through the doorway at a time. The doorway limits how fast the whole job can go.' },
    rules: {
      title: 'What limits the speedup',
      items: [
        rule('Serial part', serial > 0 ? 'warn' : 'off', `${fmt(serial * 100, 0)}%, fixed`),
        rule('Parallel part', 'on', `${fmt(s.S * 100, 0)}% ÷ ${s.N}`),
        rule('Core efficiency', s.efficiency >= 0.6 ? 'on' : 'warn', `${fmt(s.efficiency * 100, 0)}% useful`),
        rule('Hard ceiling', isFinite(s.limit) ? 'warn' : 'off', isFinite(s.limit) ? `${fmt(s.limit, 2)}×` : 'none'),
      ],
    },
  };
}

/* ------------------------------ module 2 ------------------------------ */
function race(f: SimulationFrame<RaceState>): Lesson {
  const s = f.state;
  const mutex = s.protection === 'mutex';
  const loaded = s.reg.some((r) => r !== null);
  const lost = s.lostUpdate;
  const violated = s.inCS.length > 1;
  return {
    chain: mutex
      ? [
          step('Both threads want the counter', 'done'),
          step(s.lockHolder === null ? 'One must take the lock' : `T${s.lockHolder} holds the lock`, s.finished ? 'done' : 'now'),
          s.finished ? step(`Counter is ${s.counter}: correct`, 'good') : step(s.lockWaiters.length ? `T${s.lockWaiters[0]} waits outside` : 'The other waits its turn', 'next'),
        ]
      : [
          step('Both read the same counter', loaded ? 'done' : 'now'),
          step('Each changes its own copy', lost || s.finished ? 'done' : loaded ? 'now' : 'next'),
          lost ? step('One write erases the other', 'alert') : step('Whose write lands last?', 'next'),
        ],
    now: lost
      ? `The counter shows ${s.counter} but should show ${s.expected}: one thread overwrote the other’s work without seeing it.`
      : mutex
        ? s.finished ? `Both updates survived: the counter is ${s.counter}, as expected.` : 'Only the lock holder may enter the vault. The other thread waits at the gate until the lock is released.'
        : 'counter++ is really three steps: read, change, write. Another thread can slip in between them.',
    analogy: mutex
      ? { title: 'One key to the room', body: 'The ledger is in a locked room with a single key. Whoever has the key works alone; the next person waits at the door.' }
      : { title: 'Two tellers, one balance', body: 'Both read a balance of 100. One adds a deposit, one takes out a withdrawal, and whoever writes last wipes out the other.' },
    rules: {
      title: 'Critical-section requirements',
      items: [
        rule('Mutual exclusion', violated || lost ? 'bad' : mutex ? 'on' : 'off', violated ? 'two inside' : lost ? 'violated' : mutex ? 'one at a time' : 'not enforced'),
        rule('Progress', mutex ? 'on' : 'off', mutex ? (s.lockHolder === null ? 'lock is free to take' : 'holder is advancing') : 'no protocol'),
        rule('Bounded waiting', mutex ? 'on' : 'off', mutex ? (s.lockWaiters.length ? `T${s.lockWaiters[0]} is next` : 'no one queued') : 'no protocol'),
      ],
    },
  };
}

function semaphore(f: SimulationFrame<SemState>, frames: SimulationFrame[], i: number): Lesson {
  const s = f.state;
  const full = s.holders.length >= s.initial;
  return {
    chain: recent(frames, i),
    now: s.waiters.length
      ? `All ${s.initial} permit${s.initial > 1 ? 's are' : ' is'} taken, so ${list(s.waiters)} sleep${s.waiters.length > 1 ? '' : 's'} in the queue. Each signal() wakes exactly one.`
      : full ? 'Every permit is in use. The next wait() will put its caller to sleep.'
      : `${Math.max(0, s.value)} permit${s.value === 1 ? '' : 's'} free. wait() takes one, signal() gives one back.`,
    analogy: { title: 'A car park with a counter sign', body: 'The sign shows free spaces. Arriving cars lower it; at zero they queue at the barrier until someone leaves.' },
    rules: {
      title: 'Critical-section requirements',
      items: [
        rule(s.initial === 1 ? 'Mutual exclusion' : 'Capacity respected', s.holders.length <= s.initial ? 'on' : 'bad', `${s.holders.length} of ${s.initial} inside`),
        rule('Progress', 'on', s.waiters.length ? 'waiting on a holder' : 'free permits are usable'),
        rule('Bounded waiting', 'on', s.waiters.length ? `queue: ${s.waiters.join(', ')}` : 'first come, first woken'),
      ],
    },
  };
}

function buffer(f: SimulationFrame<BufferState>, frames: SimulationFrame[], i: number): Lesson {
  const s = f.state;
  const items = s.slots.filter((v) => v !== null).length;
  const sleeper = s.producer.status === 'blocked' ? s.producer : s.consumer.status === 'blocked' ? s.consumer : null;
  const who = sleeper === s.producer ? 'The producer' : 'The consumer';
  return {
    chain: recent(frames, i),
    now: sleeper
      ? `${who} is asleep, waiting on the “${sleeper.waitingOn}” semaphore. The other side will signal when that changes.`
      : `${items} of ${s.size} slots are filled. The producer writes at “in”, the consumer reads at “out”, and both wrap around the ring.`,
    analogy: { title: 'A sushi conveyor', body: 'The chef can only put a plate on an empty spot, and you can only take one that is there. Nobody reaches onto the belt at the same moment.' },
    rules: {
      title: 'Buffer safety rules',
      items: [
        rule('One side at a time', 'on', s.mutex > 0 ? 'mutex free' : 'mutex held'),
        rule('Never overfilled', items <= s.size ? 'on' : 'bad', s.producer.waitingOn === 'empty' ? 'producer sleeping' : `${s.size - items} empty`),
        rule('Never read empty', 'on', s.consumer.waitingOn === 'full' ? 'consumer sleeping' : `${items} full`),
      ],
    },
  };
}

function philosophers(f: SimulationFrame<PhilosophersState>): Lesson {
  const s = f.state;
  const naive = s.mode === 'naive';
  const holdingOne = s.phil.filter((p) => p.held.length === 1).length;
  const fed = s.phil.filter((p) => p.meals > 0).length;
  return {
    chain: naive
      ? [
          step('Everyone gets hungry', 'done'),
          step(holdingOne ? `${holdingOne} hold one chopstick` : 'Each takes the left chopstick', s.deadlock ? 'done' : 'now'),
          s.deadlock ? step('All wait for a neighbor', 'alert') : step('Will the circle close?', 'next'),
        ]
      : [
          step('Odd seats reach left first', 'done'),
          step('Even seats reach right first', 'done'),
          step(fed === s.n ? 'Everyone has eaten' : `${fed} of ${s.n} have eaten`, fed === s.n ? 'good' : 'now'),
        ],
    now: s.deadlock
      ? 'Every philosopher holds one chopstick and waits for the one a neighbor holds. Nobody will ever eat.'
      : naive ? 'Each philosopher takes the left chopstick first, then the right. That works only while someone manages to get both.'
      : `Reversing the order for half the table means the circle cannot form. ${s.eating} eating now.`,
    analogy: naive
      ? { title: 'Everyone grabs the left fork', body: 'At a round table each guest picks up one fork and politely waits for the other. Dinner never starts.' }
      : { title: 'Half the table reaches right', body: 'Two neighbors now want the same fork first. One loses and waits empty-handed, so someone else can get both.' },
    rules: {
      title: 'Critical-section requirements',
      items: [
        rule('Mutual exclusion', 'on', 'one owner per chopstick'),
        rule('Progress', s.deadlock ? 'bad' : 'on', s.deadlock ? 'no one can eat' : s.eating ? `${s.eating} eating` : 'someone can proceed'),
        rule('Bounded waiting', s.deadlock ? 'bad' : naive ? 'off' : 'on', s.deadlock ? 'wait is endless' : naive ? 'not guaranteed' : 'neighbors alternate'),
      ],
    },
  };
}

export function explain(algo: AlgoId, frames: SimulationFrame[], index: number, preempted: string | null = null): Lesson {
  const f = frames[index] as SimulationFrame<any>;
  switch (algo) {
    case 'rag': return rag(f, preempted);
    case 'detection': return detection(f);
    case 'banker': return banker(f);
    case 'syscall': return syscall(f);
    case 'amdahl': return amdahl(f);
    case 'race': return race(f);
    case 'semaphore': return semaphore(f, frames, index);
    case 'buffer': return buffer(f, frames, index);
    case 'philosophers': return philosophers(f);
    default: return cpu(algo, f);
  }
}

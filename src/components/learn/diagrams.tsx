/** Hand-drawn SVG diagrams and primer copy, one per algorithm. Worked numbers are Silberschatz's. */
import type { ReactNode } from 'react';
import type { AlgoId } from '@/engine/types';

export interface PrimerContent { idea: string; diagram: ReactNode; steps: [string, string, string]; trap: string }

const INK = 'var(--ink)';
const DIM = 'var(--ink-3)';
const LINE = 'var(--line-strong)';
const BODY = 'var(--surface)';
const RUN = 'var(--run)';
const WAIT = 'var(--wait)';
const OK = 'var(--ok)';
const FAULT = 'var(--fault)';

function Svg({ h, label, children }: { h: number; label: string; children: ReactNode }) {
  return (
    <svg viewBox={`0 0 440 ${h}`} role="img" aria-label={label} className="block h-auto w-full" fontFamily="Inter, system-ui, sans-serif" fontSize="12">
      <defs>
        {[['a', DIM], ['r', RUN], ['w', WAIT], ['o', OK], ['f', FAULT]].map(([id, c]) => (
          <marker key={id} id={`ah-${id}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0L8 4L0 8z" fill={c} />
          </marker>
        ))}
      </defs>
      {children}
    </svg>
  );
}

const Box = ({ x, y, w, h, c = LINE, fill = BODY, r = 8, dash }: { x: number; y: number; w: number; h: number; c?: string; fill?: string; r?: number; dash?: boolean }) => (
  <rect x={x} y={y} width={w} height={h} rx={r} fill={fill} stroke={c} strokeDasharray={dash ? '4 4' : undefined} />
);
const T = ({ x, y, c = INK, a = 'middle', s, b, children }: { x: number; y: number; c?: string; a?: 'start' | 'middle' | 'end'; s?: number; b?: boolean; children: ReactNode }) => (
  <text x={x} y={y} fill={c} textAnchor={a} fontSize={s} fontWeight={b ? 600 : 400}>{children}</text>
);
const Arrow = ({ d, c = DIM, m = 'a', dash }: { d: string; c?: string; m?: string; dash?: boolean }) => (
  <path d={d} fill="none" stroke={c} strokeWidth="1.6" strokeDasharray={dash ? '5 4' : undefined} markerEnd={`url(#ah-${m})`} />
);
const Proc = ({ x, y, id, c = LINE }: { x: number; y: number; id: string; c?: string }) => (
  <g><circle cx={x} cy={y} r="19" fill={BODY} stroke={c} strokeWidth="1.6" /><T x={x} y={y + 4} b>{id}</T></g>
);
const Res = ({ x, y, id, c = LINE, dots = 1 }: { x: number; y: number; id: string; c?: string; dots?: number }) => (
  <g>
    <Box x={x - 21} y={y - 21} w={42} h={42} r={5} c={c} />
    <T x={x} y={y - 4} b>{id}</T>
    {Array.from({ length: dots }, (_, i) => <circle key={i} cx={x + (i - (dots - 1) / 2) * 9} cy={y + 9} r="3" fill={OK} />)}
  </g>
);

/** A Gantt strip drawn to scale, with the average waiting time under it. */
function Gantt({ segs, total, note }: { segs: [string, number, number][]; total: number; note: string }) {
  const x = (t: number) => 16 + (t / total) * 408;
  const colors: Record<string, string> = { P1: RUN, P2: OK, P3: WAIT, P4: 'var(--ready)', P5: 'var(--fault)' };
  return (
    <Svg h={106} label={`Gantt chart. ${note}`}>
      {segs.map(([p, from, to], i) => (
        <g key={i}>
          <rect x={x(from)} y={20} width={x(to) - x(from) - 2} height={34} rx="3" fill={BODY} stroke={colors[p]} />
          <T x={(x(from) + x(to)) / 2 - 1} y={41} b>{p}</T>
          <T x={x(from)} y={70} c={DIM} s={10.5} a={from === 0 ? 'start' : 'middle'}>{from}</T>
        </g>
      ))}
      <T x={x(total)} y={70} c={DIM} s={10.5} a="end">{total}</T>
      <T x={220} y={96} c={DIM}>{note}</T>
    </Svg>
  );
}

const amdahlRow = (y: number, n: number, speed: string) => (
  <g key={n}>
    <T x={52} y={y + 16} c={DIM} a="end">{n} core{n > 1 ? 's' : ''}</T>
    <Box x={62} y={y} w={70} h={24} r={4} c={WAIT} />
    <Box x={135} y={y} w={210 / n} h={24} r={4} c={RUN} />
    <T x={135 + 210 / n + 10} y={y + 16} a="start" b>{speed}</T>
  </g>
);

const phil = Array.from({ length: 5 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
  const b = a + Math.PI / 5;
  return { i, px: 220 + Math.cos(a) * 92, py: 118 + Math.sin(a) * 92, c1x: 220 + Math.cos(b) * 62, c1y: 118 + Math.sin(b) * 62, c2x: 220 + Math.cos(b) * 98, c2y: 118 + Math.sin(b) * 98 };
});

const cpuSteps = (pick: string): [string, string, string] => [
  'Arriving processes join the ready queue.',
  pick,
  'Waiting time is everything spent in the ready queue; compare its average.',
];

export const PRIMERS: Record<AlgoId, PrimerContent> = {
  syscall: {
    idea: 'User programs cannot touch hardware. To get anything done they cross one guarded door into the kernel, and a mode bit records which side the CPU is on.',
    diagram: (
      <Svg h={170} label="A user process traps into the kernel, which saves its registers in the PCB, serves the request and returns">
        <Box x={8} y={10} w={424} h={60} c={RUN} fill="none" /><T x={20} y={28} a="start" c={RUN}>User mode, mode bit 1</T>
        <Box x={8} y={96} w={424} h={66} c={WAIT} fill="none" /><T x={20} y={154} a="start" c={WAIT}>Kernel mode, mode bit 0</T>
        <Box x={40} y={34} w={110} h={28} /><T x={95} y={52}>read()</T>
        <Box x={296} y={34} w={110} h={28} /><T x={351} y={52}>continues</T>
        <Box x={60} y={108} w={96} h={30} /><T x={108} y={127}>save to PCB</T>
        <Box x={178} y={108} w={96} h={30} /><T x={226} y={127}>sys_read</T>
        <Box x={296} y={108} w={96} h={30} /><T x={344} y={127}>restore</T>
        <Arrow d="M95 62 L95 106" c={WAIT} m="w" /><T x={104} y={88} a="start" c={DIM}>trap</T>
        <Arrow d="M156 123 L176 123" /><Arrow d="M274 123 L294 123" />
        <Arrow d="M344 108 L344 64" c={RUN} m="r" /><T x={353} y={88} a="start" c={DIM}>return</T>
      </Svg>
    ),
    steps: ['A trap or interrupt flips the mode bit to 0.', 'The kernel saves the registers in the process control block.', 'It serves the request, restores registers and drops back to user mode.'],
    trap: 'A mode switch is not a context switch. A system call can return to the same process without switching to another.',
  },
  amdahl: {
    idea: 'Adding cores only shrinks the parallel part of a job. The serial part stays exactly as long, so it caps the speedup.',
    diagram: (
      <Svg h={140} label="With 25 percent serial work, two cores give 1.6 times speedup and four give 2.29">
        {amdahlRow(10, 1, '1×')}{amdahlRow(42, 2, '1.6×')}{amdahlRow(74, 4, '2.29×')}
        <T x={97} y={118} c={WAIT}>serial 25%</T><T x={240} y={118} c={RUN}>parallel 75%</T>
        <T x={220} y={136} c={DIM}>ceiling with unlimited cores: 4×</T>
      </Svg>
    ),
    steps: ['Split the job into a serial share and a parallel share S.', 'Divide only the parallel share by the N cores.', 'Speedup is 1 / ((1 − S) + S / N).'],
    trap: 'With S = 0.75 the limit is 4×, not 75×. The limit is 1 / (1 − S).',
  },
  fcfs: {
    idea: 'First come, first served: whoever arrives first keeps the CPU until its burst ends.',
    diagram: <Gantt segs={[['P1', 0, 24], ['P2', 24, 27], ['P3', 27, 30]]} total={30} note="Average wait (0 + 24 + 27) / 3 = 17" />,
    steps: cpuSteps('The CPU always takes the head of the queue and never takes it back.'),
    trap: 'One long burst at the front makes all short ones wait (the convoy effect). Serve P2 and P3 first and the average drops to 3.',
  },
  sjf: {
    idea: 'Shortest job first: of the processes waiting now, run the one with the shortest next CPU burst.',
    diagram: <Gantt segs={[['P4', 0, 3], ['P1', 3, 9], ['P3', 9, 16], ['P2', 16, 24]]} total={24} note="Average wait (3 + 16 + 9 + 0) / 4 = 7" />,
    steps: cpuSteps('The scheduler picks the smallest next burst and lets it finish.'),
    trap: 'SJF is optimal for average waiting time, but the next burst length can only be predicted.',
  },
  srtf: {
    idea: 'Shortest remaining time first is preemptive SJF: a newcomer with less work left takes the CPU immediately.',
    diagram: <Gantt segs={[['P1', 0, 1], ['P2', 1, 5], ['P4', 5, 10], ['P1', 10, 17], ['P3', 17, 26]]} total={26} note="P2 arrives at 1 and preempts P1. Average wait 6.5" />,
    steps: cpuSteps('On every arrival, compare remaining times and switch if the newcomer is shorter.'),
    trap: 'Compare the time left, not the original burst.',
  },
  priority: {
    idea: 'Every process carries a priority; the most urgent ready process runs next. Here a smaller number is more urgent.',
    diagram: <Gantt segs={[['P2', 0, 1], ['P5', 1, 6], ['P1', 6, 16], ['P3', 16, 18], ['P4', 18, 19]]} total={19} note="Average wait 8.2" />,
    steps: cpuSteps('The scheduler picks the best priority, breaking ties by arrival.'),
    trap: 'Low-priority processes can starve. Ageing, which slowly raises their priority, fixes it.',
  },
  rr: {
    idea: 'Round robin gives each process a fixed time slice, then moves it to the back of the queue.',
    diagram: <Gantt segs={[['P1', 0, 4], ['P2', 4, 7], ['P3', 7, 10], ['P1', 10, 14], ['P1', 14, 18], ['P1', 18, 22], ['P1', 22, 26], ['P1', 26, 30]]} total={30} note="Quantum 4. Average wait 17 / 3 = 5.67" />,
    steps: cpuSteps('The head of the queue runs for one quantum, or less if it finishes.'),
    trap: 'A huge quantum turns round robin into FCFS; a tiny one wastes time on context switches.',
  },
  race: {
    idea: 'counter++ is not one instruction. If two threads interleave their load, change and store steps, one update disappears.',
    diagram: (
      <Svg h={130} label="Both threads read 5; one writes 6, then the other writes 4, so the increment is lost">
        <T x={24} y={38} c={DIM}>T0</T><T x={24} y={88} c={DIM}>T1</T>
        {([[44, 20, 'load 5'], [164, 20, 'add: 6'], [284, 20, 'store 6'], [104, 70, 'load 5'], [224, 70, 'sub: 4'], [344, 70, 'store 4']] as const).map(([x, y, l], i) => (
          <g key={i}><Box x={x} y={y} w={74} h={28} c={l === 'store 4' ? FAULT : LINE} /><T x={x + 37} y={y + 18}>{l}</T></g>
        ))}
        <T x={220} y={122} c={FAULT}>counter ends at 4. It should be 5.</T>
      </Svg>
    ),
    steps: ['Each thread copies counter into its own register.', 'Each changes only its private copy.', 'The last store wins and silently erases the other.'],
    trap: 'A correct solution needs all three: mutual exclusion, progress and bounded waiting.',
  },
  semaphore: {
    idea: 'A semaphore is a counter you may only change with wait() and signal(). When no permit is left, callers sleep in a queue.',
    diagram: (
      <Svg h={120} label="Processes queue at a semaphore with a counter before entering the critical section">
        <Proc x={36} y={50} id="P4" c={WAIT} /><Proc x={82} y={50} id="P3" c={WAIT} /><T x={59} y={96} c={WAIT}>sleeping</T>
        <Arrow d="M106 50 L150 50" />
        <Box x={154} y={22} w={84} h={56} /><T x={196} y={46} c={DIM}>S</T><T x={196} y={66} s={18} b>0</T>
        <T x={196} y={96} c={DIM}>wait() / signal()</T>
        <Arrow d="M240 50 L284 50" />
        <Box x={288} y={18} w={140} h={64} c={OK} fill="none" /><Proc x={328} y={50} id="P1" c={RUN} /><Proc x={388} y={50} id="P2" c={RUN} />
        <T x={358} y={102} c={OK}>critical section</T>
      </Svg>
    ),
    steps: ['wait() takes a permit, or puts the caller to sleep if none is left.', 'The holder works in the critical section.', 'signal() returns the permit and wakes one sleeper.'],
    trap: 'A binary semaphore starts at 1; a counting semaphore starts at the number of instances.',
  },
  buffer: {
    idea: 'A producer fills a ring of n slots and a consumer empties it. Three semaphores keep them from colliding.',
    diagram: (
      <Svg h={132} label="Producer writes into a buffer of five slots that the consumer reads from">
        <Proc x={36} y={56} id="P" c={RUN} /><T x={36} y={94} c={DIM}>producer</T>
        <Proc x={404} y={56} id="C" c={WAIT} /><T x={404} y={94} c={DIM}>consumer</T>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}><Box x={94 + i * 52} y={34} w={44} h={44} r={5} />{i < 3 && <circle cx={116 + i * 52} cy={56} r="9" fill={OK} />}</g>
        ))}
        <Arrow d="M57 56 L90 56" c={RUN} m="r" /><Arrow d="M350 56 L381 56" c={WAIT} m="w" />
        <T x={274} y={24} c={RUN}>in</T><T x={116} y={24} c={WAIT}>out</T>
        <T x={220} y={118} c={DIM}>mutex = 1 · empty = 2 · full = 3</T>
      </Svg>
    ),
    steps: ['The producer waits on empty, then on mutex, and writes.', 'It signals mutex, then full.', 'The consumer mirrors this with full, mutex and empty.'],
    trap: 'Swapping the order of wait(mutex) and wait(empty) can deadlock a full buffer.',
  },
  philosophers: {
    idea: 'Five philosophers share five chopsticks. Each needs both neighbors’ sticks to eat, so grabbing one and waiting can freeze the whole table.',
    diagram: (
      <Svg h={236} label="Five philosophers around a table with one chopstick between each pair">
        <circle cx="220" cy="118" r="52" fill={BODY} stroke={LINE} />
        {phil.map((p) => (
          <g key={p.i}>
            <line x1={p.c1x} y1={p.c1y} x2={p.c2x} y2={p.c2y} stroke={DIM} strokeWidth="4" strokeLinecap="round" />
            <Proc x={p.px} y={p.py} id={`P${p.i}`} />
          </g>
        ))}
        <T x={220} y={122} c={DIM}>rice</T>
      </Svg>
    ),
    steps: ['Everyone picks up the left chopstick.', 'Everyone waits for the right one, which a neighbor holds.', 'Fix it by letting odd and even seats reach in opposite order.'],
    trap: 'Deadlock-free is not the same as starvation-free.',
  },
  rag: {
    idea: 'A resource-allocation graph draws who holds what and who waits for what. A circle in that graph is the warning sign.',
    diagram: (
      <Svg h={210} label="P1 holds R1 and requests R2, while P2 holds R2 and requests R1, forming a cycle">
        <Res x={90} y={44} id="R1" /><Proc x={350} y={44} id="P2" c={FAULT} />
        <Proc x={90} y={158} id="P1" c={FAULT} /><Res x={350} y={158} id="R2" />
        <Arrow d="M90 67 L90 137" c={OK} m="o" /><T x={100} y={106} a="start" c={OK}>held by</T>
        <Arrow d="M111 158 L325 158" c={WAIT} m="w" dash /><T x={220} y={150} c={WAIT}>wants</T>
        <Arrow d="M350 135 L350 67" c={OK} m="o" /><T x={340} y={106} a="end" c={OK}>held by</T>
        <Arrow d="M329 44 L115 44" c={WAIT} m="w" dash /><T x={220} y={36} c={WAIT}>wants</T>
        <T x={220} y={200} c={FAULT}>cycle: P1 → R2 → P2 → R1 → P1</T>
      </Svg>
    ),
    steps: ['An arrow from resource to process means it is held.', 'An arrow from process to resource means it is being waited for.', 'With one instance per resource, a cycle means deadlock.'],
    trap: 'With several instances, a cycle is necessary but not sufficient: another holder may release one.',
  },
  detection: {
    idea: 'Detection lets deadlock happen, then looks for it: pretend each satisfiable process finishes and see who is left.',
    diagram: (
      <Svg h={130} label="Work vector loop: find a request that fits, release that process, repeat until no one fits">
        <Box x={12} y={34} w={104} h={44} /><T x={64} y={53}>Work =</T><T x={64} y={69}>Available</T>
        <Box x={162} y={34} w={116} h={44} c={RUN} /><T x={220} y={53}>Request ≤</T><T x={220} y={69}>Work?</T>
        <Box x={324} y={34} w={104} h={44} c={OK} /><T x={376} y={53}>finishes,</T><T x={376} y={69}>returns all</T>
        <Arrow d="M118 56 L158 56" /><Arrow d="M280 56 L320 56" c={OK} m="o" /><T x={300} y={46} c={OK}>yes</T>
        <Arrow d="M376 34 C376 8 220 8 220 32" />
        <Arrow d="M220 80 L220 108" c={FAULT} m="f" /><T x={232} y={100} a="start" c={FAULT}>nobody fits: the rest are deadlocked</T>
      </Svg>
    ),
    steps: ['Start with what is available.', 'Release any process whose current request fits, adding its allocation back.', 'Processes never released are deadlocked.'],
    trap: 'Detection uses the current Request matrix, not the maximum Need that the banker uses.',
  },
  banker: {
    idea: 'The banker grants a request only if the system stays in a safe state: some order still lets every process finish.',
    diagram: (
      <Svg h={190} label="Deadlock states lie inside unsafe states, which are separate from safe states">
        <Box x={10} y={14} w={420} h={164} r={14} c={LINE} fill="none" />
        <Box x={22} y={28} w={176} h={136} r={12} c={OK} fill="color-mix(in srgb, var(--ok) 9%, transparent)" /><T x={110} y={92} c={OK} b>Safe</T><T x={110} y={112} c={DIM}>the banker stays here</T>
        <Box x={210} y={28} w={208} h={136} r={12} c={WAIT} fill="color-mix(in srgb, var(--wait) 9%, transparent)" /><T x={314} y={52} c={WAIT} b>Unsafe</T><T x={314} y={70} c={DIM}>may or may not deadlock</T>
        <Box x={246} y={88} w={136} h={62} r={10} c={FAULT} fill="color-mix(in srgb, var(--fault) 13%, transparent)" /><T x={314} y={123} c={FAULT} b>Deadlock</T>
      </Svg>
    ),
    steps: ['Need = Max − Allocation.', 'Pretend to grant the request, then look for a safe sequence.', 'Grant it only if every process can still finish.'],
    trap: 'Unsafe does not mean deadlocked. It means the system can no longer guarantee avoiding it.',
  },
};

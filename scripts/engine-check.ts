/* Deterministic engine self-checks against Silberschatz's worked examples. Run: npm test */
import { buildCpuFrames, CPU_PRESETS, type CpuAlgo } from '../src/engine/cpu';
import { buildAmdahlFrames } from '../src/engine/amdahl';
import { buildRaceFrames, buildSemFrames, buildBufferFrames, buildPhilFrames, RACE_PRESETS, SEM_PRESETS, BUFFER_PRESETS } from '../src/engine/sync';
import { buildRagFrames, RAG_PRESETS } from '../src/engine/rag';
import { buildDetectionFrames, DETECTION_PRESETS } from '../src/engine/detection';
import { buildBankerFrames, BANKER_PRESETS } from '../src/engine/banker';
import { buildSyscallFrames } from '../src/engine/syscall';
import { choosePreemption, preemptedVictim, withPreemption, withoutPreemption } from '../src/learn/preempt';

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  got=${JSON.stringify(got)} want=${JSON.stringify(want)}`}`);
};
const near = (name: string, got: number, want: number) => eq(name, Math.round(got * 100) / 100, want);

// ---- CPU scheduling (Ch. 5) -------------------------------------------
const avgWait = (algo: CpuAlgo, idx = 0) => {
  const fr = buildCpuFrames(CPU_PRESETS[algo][idx]!.params);
  const s = fr[fr.length - 1]!.state;
  return s.procs.reduce((a, x) => a + x.waitTime, 0) / s.procs.length;
};
near('FCFS avg wait = 17', avgWait('fcfs'), 17);
near('FCFS reordered avg wait = 3', avgWait('fcfs', 1), 3);
near('SJF avg wait = 7', avgWait('sjf'), 7);
near('SRTF avg wait = 6.5', avgWait('srtf'), 6.5);
near('Priority avg wait = 8.2', avgWait('priority'), 8.2);
near('RR(q=4) avg wait = 5.67', avgWait('rr'), 5.67);
for (const algo of Object.keys(CPU_PRESETS) as CpuAlgo[]) {
  for (const pr of CPU_PRESETS[algo]) {
    const fr = buildCpuFrames(pr.params);
    const s = fr[fr.length - 1]!.state;
    eq(`${pr.id}: all processes terminate`, s.procs.every((x) => x.state === 'done'), true);
    eq(`${pr.id}: stepIndex contiguous`, fr.every((f, i) => f.stepIndex === i), true);
  }
}

// ---- Amdahl (Ch. 4) ------------------------------------------------------
{
  const fr = buildAmdahlFrames({ parallelPct: 75, cores: 2 });
  near('Amdahl 75% / 2 cores = 1.6x', fr[fr.length - 1]!.state.speedup, 1.6);
  const f4 = buildAmdahlFrames({ parallelPct: 75, cores: 4 });
  near('Amdahl 75% / 4 cores = 2.29x', f4[f4.length - 1]!.state.speedup, 2.29);
  near('Amdahl limit = 4x', f4[0]!.state.limit, 4);
}

// ---- Synchronisation (Ch. 6) --------------------------------------------
{
  const fr = buildRaceFrames(RACE_PRESETS[0]!.params);
  eq('Race: textbook interleaving ends with counter = 4', fr[fr.length - 1]!.state.counter, 4);
  const fm = buildRaceFrames(RACE_PRESETS[1]!.params);
  eq('Mutex: counter = 5', fm[fm.length - 1]!.state.counter, 5);
  eq('Mutex: never two threads in CS', fm.every((f) => f.state.inCS.length <= 1), true);
  eq('Race: two threads in CS at some frame', fr.some((f) => f.state.inCS.length === 2), true);
}
for (const pr of SEM_PRESETS) {
  const fr = buildSemFrames(pr.params);
  const last = fr[fr.length - 1]!.state;
  eq(`${pr.id}: final value = initial`, last.value, last.initial);
  eq(`${pr.id}: holders never exceed S`, fr.every((f) => f.state.holders.length <= f.state.initial), true);
  eq(`${pr.id}: everyone done`, last.done.length, pr.params.procs);
}
for (const pr of BUFFER_PRESETS) {
  const fr = buildBufferFrames(pr.params);
  const last = fr[fr.length - 1]!.state;
  eq(`${pr.id}: consumed all items`, last.consumed, pr.params.items);
  eq(`${pr.id}: empty+full = n`, last.empty + last.full, pr.params.size);
  eq(`${pr.id}: buffer drained`, last.slots.every((x) => x === null), true);
}
{
  const naive = buildPhilFrames({ mode: 'naive', count: 5 });
  const l = naive[naive.length - 1]!.state;
  eq('Philosophers naive: deadlock', l.deadlock, true);
  eq('Philosophers naive: 10-node cycle', l.cycle.length, 10);
  const asym = buildPhilFrames({ mode: 'asymmetric', count: 5 });
  const a = asym[asym.length - 1]!.state;
  eq('Philosophers asymmetric: no deadlock', a.deadlock, false);
  eq('Philosophers asymmetric: all fed', a.phil.every((x) => x.state === 'done'), true);
  eq('Philosophers: no chopstick shared by two eaters', asym.every((f) => f.state.chop.every((c) => c.owner === null || f.state.phil[c.owner]!.held.includes(Number(c.id.slice(1))))), true);
}

// ---- Deadlock (Ch. 8) ---------------------------------------------------
{
  const fr = buildRagFrames(RAG_PRESETS[0]!.params);
  const l = fr[fr.length - 1]!.state;
  eq('RAG circ4: status deadlock', l.status, 'deadlock');
  eq('RAG circ4: cycle', l.cycle, ['P1', 'R2', 'P2', 'R3', 'P3', 'R4', 'P4', 'R1']);
  eq('RAG circ4: earlier frames not deadlocked', fr.slice(0, -1).every((f) => f.state.status !== 'deadlock'), true);
  const multi = buildRagFrames(RAG_PRESETS[3]!.params);
  eq('RAG multi-instance: cycle but never deadlock', multi.some((f) => f.state.status === 'cycle-no-deadlock') && multi.every((f) => f.state.status !== 'deadlock'), true);
  const safe = buildRagFrames(RAG_PRESETS[2]!.params);
  eq('RAG chain: no deadlock', safe.every((f) => f.state.status !== 'deadlock'), true);
}
{
  const s = buildDetectionFrames(DETECTION_PRESETS[0]!.params);
  eq('Detection: no deadlock in textbook state', s[s.length - 1]!.state.deadlocked, []);
  const d = buildDetectionFrames(DETECTION_PRESETS[1]!.params);
  eq('Detection: P1-P4 deadlocked', d[d.length - 1]!.state.deadlocked, ['P1', 'P2', 'P3', 'P4']);
}
{
  const verdict = (i: number) => {
    const fr = buildBankerFrames(BANKER_PRESETS[i]!.params);
    return fr[fr.length - 1]!.state;
  };
  const base = verdict(0);
  eq('Banker base: safe', base.verdict, 'safe');
  eq('Banker base: textbook safe sequence', base.safeSeq, ['P1', 'P3', 'P4', 'P0', 'P2']);
  eq('Banker P1(1,0,2): granted', verdict(1).verdict, 'granted');
  eq('Banker P4(3,3,0): denied unsafe', fr(2), 'denied-unsafe');
  function fr(i: number) { const f = buildBankerFrames(BANKER_PRESETS[i]!.params); return f.find((x) => x.state.verdict === 'denied-unsafe') ? 'denied-unsafe' : f[f.length - 1]!.state.verdict; }
  eq('Banker P0(0,0,3): must wait', verdict(4).verdict, 'denied-wait');
  eq('Banker P2(1,0,1): exceeds claim', verdict(5).verdict, 'denied-exceeds');
  const need = base.need;
  eq('Banker Need(P0) = (7,4,3)', need[0], [7, 4, 3]);
}

// ---- Syscall -------------------------------------------------------------
{
  const fr = buildSyscallFrames({ scenario: 'read' });
  eq('Syscall: mode bit toggles 1→0→1', fr.some((f) => f.state.modeBit === 0) && fr[0]!.state.modeBit === 1 && fr[fr.length - 1]!.state.modeBit === 1, true);
}

// ---- Preemption recovery (UI helper over the unchanged RAG engine) -------
{
  const base = RAG_PRESETS[0]!.params;
  const dead = buildRagFrames(base);
  const victim = choosePreemption(dead[dead.length - 1]!.state)!;
  eq('Preemption: victim is P4 holding R4', victim, { p: 'P4', r: 'R4' });
  const healed = withPreemption(base, victim);
  const after = buildRagFrames(healed);
  eq('Preemption: circular wait resolved', after[after.length - 1]!.state.status, 'safe');
  eq('Preemption: victim is recorded', preemptedVictim(healed), 'P4');
  eq('Preemption: can be undone', withoutPreemption(healed).ops, base.ops);
}

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll engine checks passed');
process.exit(failed ? 1 : 0);

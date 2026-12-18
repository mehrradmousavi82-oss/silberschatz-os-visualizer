import type { AlgoId, ModuleId, SimulationFrame } from './types';
import { buildCpuFrames, CPU_PRESETS, type CpuAlgo, type CpuParams } from './cpu';
import { buildAmdahlFrames, AMDAHL_PRESETS } from './amdahl';
import { buildSyscallFrames, SYSCALL_PRESETS } from './syscall';
import {
  buildRaceFrames, RACE_PRESETS, buildSemFrames, SEM_PRESETS,
  buildBufferFrames, BUFFER_PRESETS, buildPhilFrames, PHIL_PRESETS,
} from './sync';
import { buildRagFrames, RAG_PRESETS } from './rag';
import { buildDetectionFrames, DETECTION_PRESETS } from './detection';
import { buildBankerFrames, BANKER_PRESETS } from './banker';

export interface Preset<P = unknown> { id: string; label: string; note: string; params: P }

/** Every algorithm registers as: params -> immutable frames. UI never touches simulation state. */
export interface AlgoMeta<P = any> {
  id: AlgoId;
  module: ModuleId;
  label: string;
  blurb: string;
  chapter: string;
  presets: Preset<P>[];
  build: (p: P) => SimulationFrame<any>[];
}

export interface ModuleMeta {
  id: ModuleId;
  n: number;
  title: string;
  short: string;
  chapters: string;
  status: 'live' | 'stub';
  planned?: string[];
  algos: AlgoId[];
}

const cpu = (algo: CpuAlgo, label: string, blurb: string, chapter: string): AlgoMeta<CpuParams> => ({
  id: algo, module: 'm1', label, blurb, chapter,
  presets: CPU_PRESETS[algo],
  build: buildCpuFrames,
});

export const ALGOS: Record<AlgoId, AlgoMeta> = {
  syscall: { id: 'syscall', module: 'm1', label: 'System Call & Interrupt', blurb: 'Dual-mode operation, trap, PCB save, context switch', chapter: 'Ch. 1.4 · 2.3 · 3.2', presets: SYSCALL_PRESETS, build: buildSyscallFrames },
  amdahl: { id: 'amdahl', module: 'm1', label: "Amdahl's Law", blurb: 'Serial fraction limits multicore speedup', chapter: 'Ch. 4.2', presets: AMDAHL_PRESETS, build: buildAmdahlFrames },
  fcfs: cpu('fcfs', 'FCFS', 'First-come, first-served', 'Ch. 5.3.1'),
  sjf: cpu('sjf', 'SJF', 'Shortest job first (non-preemptive)', 'Ch. 5.3.2'),
  srtf: cpu('srtf', 'SRTF', 'Shortest remaining time first (preemptive)', 'Ch. 5.3.2'),
  priority: cpu('priority', 'Priority', 'Priority scheduling', 'Ch. 5.3.3'),
  rr: cpu('rr', 'Round Robin', 'Time-quantum scheduling', 'Ch. 5.3.4'),
  race: { id: 'race', module: 'm2', label: 'Race vs Mutex', blurb: 'Lost update on a shared counter, fixed by a lock', chapter: 'Ch. 6.1 · 6.5', presets: RACE_PRESETS, build: buildRaceFrames },
  semaphore: { id: 'semaphore', module: 'm2', label: 'Semaphores', blurb: 'wait() and signal() with a blocked queue', chapter: 'Ch. 6.6', presets: SEM_PRESETS, build: buildSemFrames },
  buffer: { id: 'buffer', module: 'm2', label: 'Bounded Buffer', blurb: 'Producer-consumer ring with empty/full/mutex', chapter: 'Ch. 6.7.1', presets: BUFFER_PRESETS, build: buildBufferFrames },
  philosophers: { id: 'philosophers', module: 'm2', label: 'Dining Philosophers', blurb: 'Naive deadlock vs asymmetric solution', chapter: 'Ch. 6.7.3', presets: PHIL_PRESETS, build: buildPhilFrames },
  rag: { id: 'rag', module: 'm3', label: 'Resource-Allocation Graph', blurb: 'Circular wait and cycle detection', chapter: 'Ch. 8.3', presets: RAG_PRESETS, build: buildRagFrames },
  detection: { id: 'detection', module: 'm3', label: 'Deadlock Detection', blurb: 'Work / Finish vectors, multiple instances', chapter: 'Ch. 8.6', presets: DETECTION_PRESETS, build: buildDetectionFrames },
  banker: { id: 'banker', module: 'm3', label: "Banker's Algorithm", blurb: 'Safety algorithm and request simulation', chapter: 'Ch. 8.5', presets: BANKER_PRESETS, build: buildBankerFrames },
};

export const MODULES: ModuleMeta[] = [
  { id: 'm1', n: 1, title: 'Processes, Interrupts & CPU Scheduling', short: 'Processes', chapters: 'Ch. 1-5', status: 'live', algos: ['syscall', 'amdahl', 'fcfs', 'sjf', 'srtf', 'priority', 'rr'] },
  { id: 'm2', n: 2, title: 'Process Synchronization', short: 'Sync', chapters: 'Ch. 6-7', status: 'live', algos: ['race', 'semaphore', 'buffer', 'philosophers'] },
  { id: 'm3', n: 3, title: 'Deadlock', short: 'Deadlock', chapters: 'Ch. 8', status: 'live', algos: ['rag', 'detection', 'banker'] },
  { id: 'm4', n: 4, title: 'Main Memory', short: 'Memory', chapters: 'Ch. 9', status: 'stub', algos: [], planned: ['Contiguous allocation: first / best / worst fit', 'Paging and the TLB', 'Segmentation and address translation'] },
  { id: 'm5', n: 5, title: 'Virtual Memory', short: 'Virtual', chapters: 'Ch. 10', status: 'stub', algos: [], planned: ['Demand paging and page faults', 'FIFO / LRU / Optimal replacement', 'Thrashing and working sets'] },
  { id: 'm6', n: 6, title: 'Mass-Storage & Disk Scheduling', short: 'Storage', chapters: 'Ch. 11', status: 'stub', algos: [], planned: ['FCFS, SSTF, SCAN, C-SCAN, LOOK head movement', 'Seek-time telemetry on a 3D platter', 'RAID layouts'] },
];

export const moduleOf = (algo: AlgoId): ModuleMeta => MODULES.find((m) => m.id === ALGOS[algo].module)!;
export const firstAlgo = (m: ModuleId): AlgoId | null => MODULES.find((x) => x.id === m)?.algos[0] ?? null;

export function defaultParams(algo: AlgoId): unknown {
  return structuredClone(ALGOS[algo].presets[0]!.params);
}

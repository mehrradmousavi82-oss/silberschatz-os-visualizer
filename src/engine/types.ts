/**
 * Core engine contracts.
 *
 * Every algorithm is a pure function `params -> SimulationFrame[]`.
 * Frames are immutable snapshots, so playback is nothing more than an index into an array:
 * stepping forward, stepping backward and scrubbing can never desynchronise.
 */

export type ModuleId = 'm1' | 'm2' | 'm3' | 'm4' | 'm5' | 'm6';

export type AlgoId =
  | 'syscall'
  | 'amdahl'
  | 'fcfs'
  | 'sjf'
  | 'srtf'
  | 'priority'
  | 'rr'
  | 'race'
  | 'semaphore'
  | 'buffer'
  | 'philosophers'
  | 'rag'
  | 'detection'
  | 'banker';

/** Semantic signal channel used by narration chips and HUD accents. */
export type Signal = 'run' | 'wait' | 'ok' | 'fault' | 'info';

export type Vec3 = [number, number, number];

export interface FrameHighlights {
  /** Node ids that belong to a detected deadlock cycle. */
  highlightedCycleIds: string[];
  /** Edge ids (or row ids) the narration currently refers to. */
  activeEdgeIds: string[];
  /** Entity ids (processes, rows, threads) in focus for this step. */
  activeIds: string[];
  /** Optional world-space point the camera should drift towards. */
  cameraFocusTarget: Vec3 | null;
}

export interface Metric {
  label: string;
  value: string;
  tone?: Signal;
}

export interface SimulationFrame<S = unknown> {
  stepIndex: number;
  clockTick: number;
  /** Short headline of the event (shown on the narrator card). */
  title: string;
  /** Educational explanation of why the kernel made this transition. */
  narration: string;
  signal: Signal;
  /** Complete, immutable entity state for this step. */
  state: S;
  highlights: FrameHighlights;
  metrics: Metric[];
}

export const noHighlights = (): FrameHighlights => ({
  highlightedCycleIds: [],
  activeEdgeIds: [],
  activeIds: [],
  cameraFocusTarget: null,
});

/** Builds a frame list while keeping stepIndex consistent. */
export class FrameBuilder<S> {
  readonly frames: SimulationFrame<S>[] = [];

  push(f: Omit<SimulationFrame<S>, 'stepIndex' | 'highlights' | 'metrics'> & {
    highlights?: Partial<FrameHighlights>;
    metrics?: Metric[];
  }): void {
    this.frames.push({
      ...f,
      stepIndex: this.frames.length,
      highlights: { ...noHighlights(), ...f.highlights },
      metrics: f.metrics ?? [],
    });
  }
}

export const vecStr = (v: readonly number[]): string => `(${v.join(', ')})`;
export const vecLe = (a: readonly number[], b: readonly number[]): boolean =>
  a.every((x, i) => x <= (b[i] ?? 0));
export const vecAdd = (a: readonly number[], b: readonly number[]): number[] =>
  a.map((x, i) => x + (b[i] ?? 0));
export const vecSub = (a: readonly number[], b: readonly number[]): number[] =>
  a.map((x, i) => x - (b[i] ?? 0));
export const fmt = (n: number, d = 2): string =>
  Number.isInteger(n) ? String(n) : n.toFixed(d).replace(/\.?0+$/, '');

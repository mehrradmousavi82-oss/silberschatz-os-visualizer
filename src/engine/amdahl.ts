import { FrameBuilder, fmt, type SimulationFrame } from './types';

export interface AmdahlParams {
  /** Parallel fraction S, 0..100 (percent). */
  parallelPct: number;
  /** Processing cores N, 1..64. */
  cores: number;
}

export interface AmdahlState {
  S: number;
  N: number;
  speedup: number;
  limit: number;
  efficiency: number;
  serialTime: number;
  parallelTime: number;
  totalTime: number;
  busyCores: number;
  curve: { n: number; speedup: number }[];
  sweep: number[];
}

/** Amdahl's Law with S = parallel portion: speedup <= 1 / ((1 - S) + S / N).
 *  (Silberschatz writes the same law with S as the serial fraction; the lab's slider exposes
 *  the parallel share so that "more parallel" reads as "more to the right".) */
export const amdahl = (parallel: number, n: number): number =>
  1 / (1 - parallel + parallel / n);

export function buildAmdahlFrames(p: AmdahlParams): SimulationFrame<AmdahlState>[] {
  const fb = new FrameBuilder<AmdahlState>();
  const P = Math.min(1, Math.max(0, p.parallelPct / 100));
  const N = Math.max(1, Math.min(64, Math.round(p.cores)));
  const limit = P >= 1 ? Infinity : 1 / (1 - P);
  const curve = Array.from({ length: 64 }, (_, i) => ({ n: i + 1, speedup: amdahl(P, i + 1) }));

  const sweep: number[] = [];
  for (let n = 1; n < N; n *= 2) sweep.push(n);
  sweep.push(N);

  sweep.forEach((n, i) => {
    const sp = amdahl(P, n);
    const serialTime = 1 - P;
    const parallelTime = P / n;
    const first = i === 0;
    const last = i === sweep.length - 1;
    fb.push({
      clockTick: n,
      title: first ? 'Baseline: 1 core' : last ? `Chosen configuration: N = ${n}` : `Scale to N = ${n} cores`,
      narration: first
        ? `With one core the program takes 1.00 time units: ${fmt((1 - P) * 100, 1)}% must run serially and ${fmt(P * 100, 1)}% could run in parallel. Speedup is 1× by definition.`
        : `Splitting the parallel ${fmt(P * 100, 1)}% across ${n} cores shrinks it to ${fmt(parallelTime, 3)}, but the serial ${fmt(serialTime, 3)} cannot be divided. Total time ${fmt(serialTime + parallelTime, 3)} → speedup ${fmt(sp, 2)}×${
            isFinite(limit) ? `, capped by 1/(1−P) = ${fmt(limit, 2)}× no matter how many cores you add.` : '. With a fully parallel program speedup grows linearly (no serial bottleneck).'
          }`,
      signal: last ? 'ok' : 'run',
      state: {
        S: P, N: n, speedup: sp, limit, efficiency: sp / n,
        serialTime, parallelTime, totalTime: serialTime + parallelTime,
        busyCores: n, curve, sweep,
      },
      metrics: [
        { label: 'Speedup', value: `${fmt(sp, 2)}×`, tone: 'run' },
        { label: 'Limit N→∞', value: isFinite(limit) ? `${fmt(limit, 2)}×` : '∞', tone: 'wait' },
        { label: 'Efficiency', value: `${fmt((sp / n) * 100, 1)}%`, tone: 'ok' },
        { label: 'Cores', value: String(n) },
      ],
      highlights: { activeIds: [`core-${n}`], cameraFocusTarget: [0, 0, 0] },
    });
  });
  return fb.frames;
}

export const AMDAHL_PRESETS = [
  { id: 'a-75-2', label: 'Ch. 4.2 · 75% parallel, 2 cores', note: 'Textbook example: speedup 1.6×.', params: { parallelPct: 75, cores: 2 } },
  { id: 'a-75-4', label: 'Ch. 4.2 · 75% parallel, 4 cores', note: 'Speedup 2.28×; the limit is 4×.', params: { parallelPct: 75, cores: 4 } },
  { id: 'a-95-64', label: '95% parallel, 64 cores', note: 'Even 95% parallel code tops out at 20×.', params: { parallelPct: 95, cores: 64 } },
  { id: 'a-50-16', label: '50% parallel, 16 cores', note: 'Half-serial code barely benefits from more cores.', params: { parallelPct: 50, cores: 16 } },
];

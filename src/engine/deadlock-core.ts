import { vecLe, vecAdd } from './types';

/** Deadlock-detection algorithm for multiple instances (Silberschatz 7.4.2). */
export function detectDeadlock(
  allocation: number[][],
  request: number[][],
  available: number[],
): { deadlocked: number[]; order: number[] } {
  const n = allocation.length;
  const work = [...available];
  const finish = allocation.map((row) => row.every((x) => x === 0));
  const order: number[] = [];
  let progressed = true;
  while (progressed) {
    progressed = false;
    for (let i = 0; i < n; i++) {
      if (!finish[i] && vecLe(request[i]!, work)) {
        const w = vecAdd(work, allocation[i]!);
        w.forEach((v, k) => (work[k] = v));
        finish[i] = true;
        order.push(i);
        progressed = true;
      }
    }
  }
  return { deadlocked: finish.map((f, i) => (f ? -1 : i)).filter((i) => i >= 0), order };
}

export const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

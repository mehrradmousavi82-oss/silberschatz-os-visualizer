import type { Signal } from '@/engine/types';

/** Semantic colour constants. Signal colours always carry meaning, never decoration. */
export const C = {
  bg: '#090B10',
  panel: '#10131C',
  steel: '#2a3142',
  steel2: '#232a38',
  edge: '#3a4457',
  text: '#F1F5F9',
  mute: '#94A3B8',
  run: '#38BDF8',
  wait: '#F59E0B',
  ok: '#10B981',
  fault: '#F43F5E',
  dim: '#4a5468',
} as const;

export const signalColor = (s: Signal | undefined): string =>
  s === 'run' ? C.run : s === 'wait' ? C.wait : s === 'ok' ? C.ok : s === 'fault' ? C.fault : C.mute;

export const signalLabel: Record<Signal, string> = {
  run: 'Executing',
  wait: 'Waiting',
  ok: 'Allocated / safe',
  fault: 'Fault',
  info: 'Overview',
};

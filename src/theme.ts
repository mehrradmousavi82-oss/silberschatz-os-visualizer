import type { Signal } from '@/engine/types';

/** Semantic colour constants. Signal colours always carry meaning, never decoration. */
export const C = {
  bg: '#080A0F',
  panel: '#11131A',
  steel: '#1A1F2B',
  steel2: '#232a38',
  edge: '#3a4457',
  text: '#E6E9F0',
  mute: '#7B8394',
  run: '#38BDF8',
  wait: '#F59E0B',
  ok: '#10B981',
  fault: '#F43F5E',
  dim: '#4a5468',
} as const;

export const signalColor = (s: Signal | undefined): string =>
  s === 'run' ? C.run : s === 'wait' ? C.wait : s === 'ok' ? C.ok : s === 'fault' ? C.fault : C.mute;

export const signalLabel: Record<Signal, string> = {
  run: 'EXECUTING',
  wait: 'WAITING',
  ok: 'ALLOCATED / SAFE',
  fault: 'FAULT',
  info: 'INFO',
};

import type { Signal } from '@/engine/types';

export type Theme = 'light' | 'dark';

/**
 * Mesh colours, one set per theme. Scenes read `C` while they render; the stage swaps the set and
 * remounts its contents when the theme changes. Dark values are the reference hues, light values
 * are one shade deeper so thin conduits still read on the pale stage.
 */
const PALETTES = {
  dark: { run: '#2DD4BF', ok: '#2DD4BF', wait: '#FBBF24', fault: '#F43F5E', ready: '#60A5FA', dim: '#4B5261', stage: '#000000' },
  light: { run: '#14B8A6', ok: '#14B8A6', wait: '#F59E0B', fault: '#F43F5E', ready: '#3B82F6', dim: '#9CA3AF', stage: '#F4F4F6' },
};

export const C: Record<keyof typeof PALETTES.dark, string> = { ...PALETTES.light };

export const applyScenePalette = (theme: Theme) => Object.assign(C, PALETTES[theme]);

/** DOM colours are CSS variables, so text stays readable in both themes. */
export const signalColor = (s: Signal | undefined): string =>
  s === 'run' ? 'var(--run)' : s === 'wait' ? 'var(--wait)' : s === 'ok' ? 'var(--ok)' : s === 'fault' ? 'var(--fault)' : 'var(--ink-3)';

/** A translucent wash of any CSS colour. */
export const tint = (color: string, pct = 10) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

export const signalLabel: Record<Signal, string> = {
  run: 'Executing',
  wait: 'Waiting',
  ok: 'Allocated / safe',
  fault: 'Fault',
  info: 'Overview',
};

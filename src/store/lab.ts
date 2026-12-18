import { create } from 'zustand';
import type { AlgoId, SimulationFrame } from '@/engine/types';
import { ALGOS, defaultParams } from '@/engine/registry';

export type CameraMode = 'iso' | 'top';
export type Speed = 0.5 | 1 | 2;

interface LabState {
  /** null means the curriculum home page. */
  algoId: AlgoId | null;
  params: Partial<Record<AlgoId, any>>;
  frames: SimulationFrame[];
  index: number;
  playing: boolean;
  speed: Speed;
  camera: CameraMode;
  presetId: Record<string, string>;
  /** Bumps whenever frames are rebuilt, so scenes can reset transient animation. */
  rev: number;

  openAlgo: (a: AlgoId | null) => void;
  setParams: (patch: any, opts?: { jumpToEnd?: boolean }) => void;
  applyPreset: (id: string) => void;
  step: (d: number) => void;
  seek: (i: number) => void;
  togglePlay: () => void;
  setPlaying: (p: boolean) => void;
  setSpeed: (s: Speed) => void;
  setCamera: (c: CameraMode) => void;
}

const build = (algo: AlgoId, params: unknown): SimulationFrame[] => {
  try {
    return ALGOS[algo].build(params);
  } catch (e) {
    console.error('Engine error', e);
    return [];
  }
};

/** `#/m3/rag` is a lesson; `#/`, `#/curriculum` and `#/roadmap` are the home page. */
export function parseHash(): { a: AlgoId | null; section: 'curriculum' | 'roadmap' | null } {
  const [, first, second] = location.hash.replace('#', '').split('/');
  if (second && second in ALGOS) return { a: second as AlgoId, section: null };
  return { a: null, section: first === 'curriculum' || first === 'roadmap' ? first : null };
}

export const lessonHref = (a: AlgoId) => `#/${ALGOS[a].module}/${a}`;

export const useLab = create<LabState>((set, get) => ({
  algoId: null,
  params: {},
  frames: [],
  index: 0,
  playing: false,
  speed: 1,
  camera: 'iso',
  presetId: {},
  rev: 0,

  openAlgo: (a) => {
    const st = get();
    if (a === st.algoId) return;
    if (!a) {
      set({ algoId: null, frames: [], index: 0, playing: false });
      return;
    }
    const params = st.params[a] ?? defaultParams(a);
    set({
      algoId: a, params: { ...st.params, [a]: params },
      frames: build(a, params), index: 0, playing: false, camera: 'iso', rev: st.rev + 1,
    });
  },

  setParams: (patch, opts) => {
    const st = get();
    if (!st.algoId) return;
    const cur = st.params[st.algoId];
    const next = typeof patch === 'function' ? patch(cur) : { ...cur, ...patch };
    const frames = build(st.algoId, next);
    set({
      params: { ...st.params, [st.algoId]: next },
      frames,
      index: opts?.jumpToEnd ? Math.max(0, frames.length - 1) : Math.min(st.index, Math.max(0, frames.length - 1)),
      rev: st.rev + 1,
    });
  },

  applyPreset: (id) => {
    const st = get();
    if (!st.algoId) return;
    const preset = ALGOS[st.algoId].presets.find((p) => p.id === id);
    if (!preset) return;
    const params = structuredClone(preset.params);
    set({
      params: { ...st.params, [st.algoId]: params },
      presetId: { ...st.presetId, [st.algoId]: id },
      frames: build(st.algoId, params), index: 0, playing: false, rev: st.rev + 1,
    });
  },

  step: (d) => {
    const { index, frames } = get();
    const i = Math.max(0, Math.min(frames.length - 1, index + d));
    set({ index: i, playing: i >= frames.length - 1 ? false : get().playing });
  },
  seek: (i) => set({ index: Math.max(0, Math.min(get().frames.length - 1, Math.round(i))) }),
  togglePlay: () => {
    const { playing, index, frames } = get();
    if (!playing && index >= frames.length - 1) set({ index: 0, playing: true });
    else set({ playing: !playing });
  },
  setPlaying: (p) => set({ playing: p }),
  setSpeed: (speed) => set({ speed }),
  setCamera: (camera) => set({ camera }),
}));

export const useFrame = () => {
  const frames = useLab((s) => s.frames);
  const index = useLab((s) => s.index);
  return { frame: frames[Math.min(index, frames.length - 1)], frames, index };
};

import { create } from 'zustand';
import type { AlgoId, ModuleId, SimulationFrame } from '@/engine/types';
import { ALGOS, MODULES, defaultParams, firstAlgo } from '@/engine/registry';

export type CameraMode = 'iso' | 'top';
export type Speed = 0.5 | 1 | 2;

interface LabState {
  moduleId: ModuleId;
  algoId: AlgoId | null;
  params: Partial<Record<AlgoId, any>>;
  frames: SimulationFrame[];
  index: number;
  playing: boolean;
  speed: Speed;
  camera: CameraMode;
  presentation: boolean;
  drawerOpen: boolean;
  /** The "How it works" slide-over. */
  primerOpen: boolean;
  presetId: Record<string, string>;
  /** Bumps whenever frames are rebuilt, so scenes can reset transient animation. */
  rev: number;

  selectModule: (m: ModuleId) => void;
  selectAlgo: (a: AlgoId) => void;
  setParams: (patch: any, opts?: { jumpToEnd?: boolean }) => void;
  applyPreset: (id: string) => void;
  step: (d: number) => void;
  seek: (i: number) => void;
  togglePlay: () => void;
  setPlaying: (p: boolean) => void;
  setSpeed: (s: Speed) => void;
  setCamera: (c: CameraMode) => void;
  togglePresentation: () => void;
  setDrawer: (o: boolean) => void;
  setPrimer: (o: boolean) => void;
}

const build = (algo: AlgoId, params: unknown): SimulationFrame[] => {
  try {
    return ALGOS[algo].build(params);
  } catch (e) {
    console.error('Engine error', e);
    return [];
  }
};

const writeHash = (m: ModuleId, a: AlgoId | null) => {
  const h = a ? `#/${m}/${a}` : `#/${m}`;
  if (location.hash !== h) history.replaceState(null, '', h);
};

export function parseHash(): { m: ModuleId; a: AlgoId | null } {
  const [, m, a] = location.hash.replace('#', '').split('/');
  const mod = MODULES.find((x) => x.id === m);
  if (!mod) return { m: 'm1', a: 'fcfs' };
  if (mod.status === 'stub') return { m: mod.id, a: null };
  const algo = (mod.algos as string[]).includes(a ?? '') ? (a as AlgoId) : mod.algos[0]!;
  return { m: mod.id, a: algo };
}

const init = parseHash();
const initParams = init.a ? { [init.a]: defaultParams(init.a) } : {};

export const useLab = create<LabState>((set, get) => ({
  moduleId: init.m,
  algoId: init.a,
  params: initParams,
  frames: init.a ? build(init.a, initParams[init.a]) : [],
  index: 0,
  playing: false,
  speed: 1,
  camera: 'iso',
  presentation: false,
  drawerOpen: false,
  primerOpen: false,
  presetId: {},
  rev: 0,

  selectModule: (m) => {
    const mod = MODULES.find((x) => x.id === m)!;
    if (mod.status === 'stub') {
      set({ moduleId: m, algoId: null, frames: [], index: 0, playing: false, drawerOpen: false });
      writeHash(m, null);
      return;
    }
    get().selectAlgo(firstAlgo(m)!);
  },

  selectAlgo: (a) => {
    const st = get();
    const params = st.params[a] ?? defaultParams(a);
    const frames = build(a, params);
    set({
      moduleId: ALGOS[a].module, algoId: a, params: { ...st.params, [a]: params },
      frames, index: 0, playing: false, rev: st.rev + 1,
    });
    writeHash(ALGOS[a].module, a);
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
    const frames = build(st.algoId, params);
    set({
      params: { ...st.params, [st.algoId]: params },
      presetId: { ...st.presetId, [st.algoId]: id },
      frames, index: 0, playing: false, rev: st.rev + 1,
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
  togglePresentation: () => set((s) => ({ presentation: !s.presentation, drawerOpen: false })),
  setDrawer: (drawerOpen) => set({ drawerOpen }),
  setPrimer: (primerOpen) => set(primerOpen ? { primerOpen, playing: false } : { primerOpen }),
}));

export const useFrame = () => {
  const frames = useLab((s) => s.frames);
  const index = useLab((s) => s.index);
  return { frame: frames[Math.min(index, frames.length - 1)], frames, index };
};

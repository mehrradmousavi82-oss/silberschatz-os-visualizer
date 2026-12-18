import type { SimulationFrame } from '@/engine/types';
import type { CameraMode } from '@/store/lab';
import type { SceneView } from './Stage';

export interface SceneProps<S = any, P = any> {
  frame: SimulationFrame<S>;
  frames: SimulationFrame<S>[];
  index: number;
  params: P;
  mode: CameraMode;
}

export interface SceneDef<S = any, P = any> {
  Scene: (p: SceneProps<S, P>) => React.ReactElement | null;
  view: SceneView;
}

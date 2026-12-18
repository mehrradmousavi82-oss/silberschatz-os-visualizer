import { Suspense, useEffect, useRef, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Grid, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { Vec3 } from '@/engine/types';
import type { CameraMode } from '@/store/lab';
import { applyScenePalette, C, type Theme } from '@/theme';
import { applySceneNeutrals } from './kit';

export interface SceneView {
  /** Isometric viewing direction (camera offset from the target; its length is ignored). */
  iso: Vec3;
  target: Vec3;
  /** World-space width and depth the scene must fit inside. */
  w: number;
  d: number;
  /** Distance multiplier while the camera is focused on an event (default 0.82). */
  focusZoom?: number;
}

const FOV = 36;
const TAN = Math.tan((FOV / 2) * (Math.PI / 180));

/** Distance at which a w x d footprint fits the viewport. */
function fitDistance(view: SceneView, aspect: number, mode: CameraMode, narrow: boolean): number {
  const needV = mode === 'top' ? view.d + 2.4 : view.d * 0.78 + 3.2;
  const needH = view.w + (narrow ? 0.4 : 1);
  return Math.max(needH / 2 / (TAN * aspect), needV / 2 / TAN) * 1.04;
}

/** Eases camera + orbit target to a goal; hands control back to the user as soon as they drag. */
function CameraRig({
  view, mode, focus, controls,
}: { view: SceneView; mode: CameraMode; focus: Vec3 | null; controls: React.RefObject<any> }) {
  const { camera, size, gl } = useThree();
  const aspect = size.width / Math.max(1, size.height);
  const anim = useRef(2.4);
  const key = `${mode}|${view.iso.join()}|${view.w}|${view.d}|${view.target.join()}|${aspect.toFixed(2)}|${focus ? focus.map((v) => v.toFixed(1)).join() : 'none'}`;
  const goal = useRef({ pos: new THREE.Vector3(), tgt: new THREE.Vector3() });
  const first = useRef(true);

  useEffect(() => {
    const tgt = new THREE.Vector3(...view.target);
    if (focus) tgt.set(focus[0], view.target[1], focus[2]);
    const zoom = focus ? view.focusZoom ?? 0.82 : 1;
    const dist = fitDistance(view, aspect, mode, size.width < 640) * zoom;
    if (mode === 'top') {
      goal.current.pos.set(tgt.x, tgt.y + dist, tgt.z + 0.0001);
    } else {
      const dir = new THREE.Vector3(...view.iso).normalize();
      goal.current.pos.copy(tgt).addScaledVector(dir, dist);
    }
    goal.current.tgt.copy(tgt);
    if (first.current) {
      camera.position.copy(goal.current.pos);
      first.current = false;
      if (controls.current) { controls.current.target.copy(tgt); controls.current.update(); }
    }
    anim.current = 2.4;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useFrame((_, dt) => {
    const c = controls.current;
    if (!c || anim.current <= 0) return;
    const d = Math.min(dt, 0.05);
    anim.current -= d;
    camera.position.x = THREE.MathUtils.damp(camera.position.x, goal.current.pos.x, 3.4, d);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, goal.current.pos.y, 3.4, d);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, goal.current.pos.z, 3.4, d);
    c.target.x = THREE.MathUtils.damp(c.target.x, goal.current.tgt.x, 3.4, d);
    c.target.y = THREE.MathUtils.damp(c.target.y, goal.current.tgt.y, 3.4, d);
    c.target.z = THREE.MathUtils.damp(c.target.z, goal.current.tgt.z, 3.4, d);
    c.update();
  });

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const stop = () => { anim.current = 0; };
    c.addEventListener('start', stop);
    // OrbitControls claims every touch; give vertical swipes back to the page.
    gl.domElement.style.touchAction = 'pan-y';
    return () => c.removeEventListener('start', stop);
  }, [controls, gl]);
  return null;
}

function Studio({ theme, mode }: { theme: Theme; mode: CameraMode }) {
  const dark = theme === 'dark';
  const top = mode === 'top';
  return (
    <>
      <color attach="background" args={[C.stage!]} />
      <hemisphereLight args={['#ffffff', dark ? '#444a57' : '#c3c6ce', 1.9]} />
      <directionalLight position={[7, 12, 6]} intensity={1.7} />
      <directionalLight position={[-8, 6, -5]} intensity={0.6} />
      <Grid
        position={[0, -0.005, 0]} args={[80, 80]} infiniteGrid fadeStrength={1.6} fadeDistance={top ? 80 : 54}
        cellSize={0.5} cellThickness={0.5} cellColor={dark ? (top ? '#1f232b' : '#14171d') : (top ? '#d6d8de' : '#e4e5e9')}
        sectionSize={2.5} sectionThickness={0.9} sectionColor={dark ? (top ? '#333946' : '#22262f') : (top ? '#c0c3cc' : '#d5d7de')}
      />
    </>
  );
}

export function Stage({
  view, mode, focus, theme, active, zoomable, children,
}: {
  view: SceneView; mode: CameraMode; focus: Vec3 | null; theme: Theme;
  /** false while the figure is off screen, so nothing renders for nobody. */
  active: boolean;
  /** Wheel zoom would hijack page scrolling, so it is only on in full screen. */
  zoomable: boolean;
  children: ReactNode;
}) {
  const controls = useRef<any>(null);
  // Scenes read these while rendering; the keyed group below remounts them on a theme switch.
  applyScenePalette(theme);
  applySceneNeutrals(theme);
  return (
    <Canvas
      frameloop={active ? 'always' : 'never'} dpr={[1, 2]}
      camera={{ fov: FOV, near: 0.1, far: 200, position: [view.iso[0] * 3, view.iso[1] * 3, view.iso[2] * 3] }}
      gl={{ antialias: true, toneMapping: THREE.NoToneMapping }}
      aria-label={mode === 'iso' ? 'Three-dimensional view of the simulation' : 'Top-down view of the simulation'} role="img"
    >
      <Suspense fallback={null}>
        <Studio theme={theme} mode={mode} />
        <CameraRig view={view} mode={mode} focus={focus} controls={controls} />
        <OrbitControls
          ref={controls} makeDefault enableDamping dampingFactor={0.09} enableRotate={mode === 'iso'} enableZoom={zoomable} screenSpacePanning
          minDistance={4} maxDistance={90} maxPolarAngle={Math.PI / 2.08} zoomSpeed={0.8} panSpeed={0.8}
        />
        <group key={theme}>{children}</group>
      </Suspense>
    </Canvas>
  );
}

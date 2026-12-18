import { Suspense, useEffect, useRef, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Grid, Lightformer, OrbitControls } from '@react-three/drei';
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import type { Vec3 } from '@/engine/types';
import type { CameraMode } from '@/store/lab';
import { C } from '@/theme';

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

/** Distance at which a w x d footprint fits the viewport, leaving room for the dock and HUD. */
function fitDistance(view: SceneView, aspect: number, mode: CameraMode, narrow: boolean): number {
  const needV = mode === 'top' ? view.d + 3 : view.d * 0.72 + 4.2;
  const needH = view.w + (narrow ? 0.5 : 2);
  return Math.max(needH / 2 / (TAN * aspect), needV / 2 / TAN) * 1.06;
}

/** Eases camera + orbit target to a goal; hands control back to the user as soon as they drag. */
function CameraRig({
  view, mode, focus, controls,
}: { view: SceneView; mode: CameraMode; focus: Vec3 | null; controls: React.RefObject<any> }) {
  const { camera, size } = useThree();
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
    return () => c.removeEventListener('start', stop);
  }, [controls]);
  return null;
}

function Studio({ mode }: { mode: CameraMode }) {
  return (
    <>
      <color attach="background" args={[C.bg]} />
      <fog attach="fog" args={[C.bg, 40, 95]} />
      <hemisphereLight args={['#dde3ee', '#191b20', 1.1]} />
      <directionalLight position={[7, 12, 6]} intensity={2.1} color="#f4f6fa" />
      <directionalLight position={[-8, 5, -7]} intensity={0.9} color="#b9c4d8" />
      {/* softbox studio: these panels are what the metal and glass reflect */}
      <Environment resolution={256}>
        <Lightformer form="rect" intensity={2.6} position={[0, 7, 0]} rotation-x={Math.PI / 2} scale={[12, 5, 1]} color="#f2f4f8" />
        <Lightformer form="rect" intensity={2} position={[-9, 3, 2]} rotation-y={Math.PI / 2} scale={[10, 1.2, 1]} color="#d5dceb" />
        <Lightformer form="rect" intensity={1.4} position={[9, 2, -2]} rotation-y={-Math.PI / 2} scale={[10, 0.8, 1]} color="#dfe7f5" />
        <Lightformer form="rect" intensity={1.1} position={[0, 2.5, -10]} scale={[16, 0.6, 1]} color="#ffffff" />
        <Lightformer form="ring" intensity={0.8} position={[0, 4, 9]} scale={[3, 3, 1]} color="#cfdcf2" />
      </Environment>
      <Grid
        position={[0, -0.005, 0]} args={[80, 80]} cellSize={0.5} cellThickness={0.5} cellColor={mode === 'top' ? '#262a33' : '#191c23'}
        sectionSize={2.5} sectionThickness={1} sectionColor={mode === 'top' ? '#383e4b' : '#242832'} fadeDistance={mode === 'top' ? 80 : 54} fadeStrength={1.4}
        infiniteGrid
      />
    </>
  );
}

export function Stage({
  view, mode, focus, children,
}: { view: SceneView; mode: CameraMode; focus: Vec3 | null; children: ReactNode }) {
  const controls = useRef<any>(null);
  return (
    <div className="absolute inset-0" style={{ isolation: 'isolate' }}>
      <Canvas
        dpr={[1, 1.75]} camera={{ fov: FOV, near: 0.1, far: 200, position: [view.iso[0] * 3, view.iso[1] * 3, view.iso[2] * 3] }}
        gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.NoToneMapping }}
        style={{ touchAction: 'none' }}
        aria-label={mode === 'iso' ? '3D isometric simulation stage' : '2D top-down whiteboard stage'} role="img"
      >
        <Suspense fallback={null}>
          <Studio mode={mode} />
          <CameraRig view={view} mode={mode} focus={focus} controls={controls} />
          <OrbitControls
            ref={controls} makeDefault enableDamping dampingFactor={0.09} enableRotate={mode === 'iso'} screenSpacePanning
            minDistance={4} maxDistance={90} maxPolarAngle={Math.PI / 2.08} zoomSpeed={0.8} panSpeed={0.8}
          />
          {children}
          {/* selective bloom: only colours pushed above 1.0 (lit signals) cross the threshold */}
          <EffectComposer multisampling={4}>
            <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.12} intensity={0.75} radius={0.62} />
            <Vignette offset={0.3} darkness={0.3} />
            <ToneMapping mode={ToneMappingMode.LINEAR} />
          </EffectComposer>
        </Suspense>
      </Canvas>
    </div>
  );
}

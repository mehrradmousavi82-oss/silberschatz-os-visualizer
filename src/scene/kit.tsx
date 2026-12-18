import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Edges, Line, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { C } from '@/theme';
import type { Vec3 } from '@/engine/types';
import { labelPos, useLabels } from './labels';

const damp = THREE.MathUtils.damp;

/** Light pulses hold still when the visitor asks for reduced motion. */
export const stillMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Neutral body colours per theme. Signal colour comes from `C`. */
const NEUTRAL = {
  dark: { anodized: '#8b93a5', anodizedDark: '#4a505f', plate: '#1b1e26', hairline: '#596173', steel: '#c2c8d4', board: '#14171f', die: '#232936', well: '#2a303d' },
  light: { anodized: '#b7bdc9', anodizedDark: '#99a1b0', plate: '#e3e4e9', hairline: '#a9b0bd', steel: '#7d8596', board: '#dcdee4', die: '#cfd3dc', well: '#b9bfca' },
};
export const M = { ...NEUTRAL.light };
export const applySceneNeutrals = (theme: 'light' | 'dark') => Object.assign(M, NEUTRAL[theme]);

const isSignal = (c: string) => c === C.run || c === C.wait || c === C.ok || c === C.fault || c === C.ready;

/* ------------------------------------------------------------------ */
/*  Micro-tag with leader line (real DOM text, see labels.tsx)          */
/* ------------------------------------------------------------------ */
let tagCounter = 0;
const _v = new THREE.Vector3();

export function Tag({
  position, children, tone, big, ghost, offset = [0, 0, 0],
}: {
  position: Vec3; children: ReactNode; tone?: 'run' | 'wait' | 'ok' | 'fault'; big?: boolean; ghost?: boolean; offset?: Vec3;
}) {
  const id = useRef(`t${++tagCounter}`).current;
  const base = useRef<THREE.Object3D>(null);
  const tip = useRef<THREE.Object3D>(null);
  const { camera, size } = useThree();
  const leader = !ghost && !big && offset[1] > 0.4;
  useEffect(() => {
    useLabels.getState().upsert(id, { children, tone, big, ghost, leader });
  });
  useEffect(() => () => {
    useLabels.getState().remove(id);
    labelPos.delete(id);
  }, [id]);
  useFrame(() => {
    if (!base.current || !tip.current) return;
    tip.current.getWorldPosition(_v);
    _v.project(camera);
    const x = (_v.x * 0.5 + 0.5) * size.width;
    const y = (-_v.y * 0.5 + 0.5) * size.height;
    const visible = _v.z < 1 && _v.z > -1;
    base.current.getWorldPosition(_v);
    // anchor slightly above the object's footprint so the line starts on its surface
    _v.y += leader ? offset[1] * 0.45 : 0;
    _v.project(camera);
    labelPos.set(id, { x, y, ax: (_v.x * 0.5 + 0.5) * size.width, ay: (-_v.y * 0.5 + 0.5) * size.height, visible });
  });
  return (
    <object3D ref={base} position={position}>
      <object3D ref={tip} position={offset} />
    </object3D>
  );
}

/* ------------------------------------------------------------------ */
/*  Smoothly moving group                                               */
/* ------------------------------------------------------------------ */
export function Move({
  to, lambda = 4, children, rotY, scale = 1,
}: { to: Vec3; lambda?: number; children?: ReactNode; rotY?: number; scale?: number }) {
  const ref = useRef<THREE.Group>(null);
  const first = useRef(true);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    if (first.current) {
      g.position.set(to[0], to[1], to[2]);
      first.current = false;
    }
    const d = Math.min(dt, 0.05);
    g.position.x = damp(g.position.x, to[0], lambda, d);
    g.position.y = damp(g.position.y, to[1], lambda, d);
    g.position.z = damp(g.position.z, to[2], lambda, d);
    if (rotY !== undefined) g.rotation.y = damp(g.rotation.y, rotY, lambda, d);
    g.scale.setScalar(damp(g.scale.x, scale, lambda, d));
  });
  return <group ref={ref}>{children}</group>;
}

/* ------------------------------------------------------------------ */
/*  Materials                                                           */
/* ------------------------------------------------------------------ */
/** Studio body material. A signal paints the body outright, so colour reads at a glance. */
export function Anodized({ color, signal, roughness = 0.45, opacity = 1 }: {
  color?: string; signal?: string; roughness?: number; opacity?: number;
}) {
  const ref = useRef<THREE.MeshStandardMaterial>(null);
  const target = useMemo(() => new THREE.Color(), []);
  const want = signal && isSignal(signal) ? signal : color ?? M.anodized;
  const initial = useRef(want).current;
  useFrame((_, dt) => {
    const m = ref.current;
    if (!m) return;
    target.set(want);
    m.color.lerp(target, 1 - Math.exp(-dt * 8));
  });
  return <meshStandardMaterial ref={ref} color={initial} metalness={0.15} roughness={roughness} transparent={opacity < 1} opacity={opacity} />;
}

/** Flat unlit colour for lamps, rings and pointers; eases between states. */
export function GlowMaterial({ color, opacity = 1 }: { color: string; opacity?: number }) {
  const ref = useRef<THREE.MeshBasicMaterial>(null);
  const t = useMemo(() => new THREE.Color(), []);
  const initial = useRef(color).current;
  useFrame((_, dt) => {
    if (!ref.current) return;
    t.set(color);
    ref.current.color.lerp(t, 1 - Math.exp(-dt * 8));
  });
  return <meshBasicMaterial ref={ref} color={initial} transparent={opacity < 1} opacity={opacity} toneMapped={false} depthWrite={opacity >= 1} />;
}

/** Clear glass without a transmission pass: it must not dim what is inside. */
export function Glass({ tint, opacity = 0.2 }: { tint?: string; opacity?: number }) {
  return <meshStandardMaterial color={tint ?? M.steel} roughness={0.15} metalness={0} transparent opacity={opacity} depthWrite={false} />;
}

/* ------------------------------------------------------------------ */
/*  Process core: machined prism, glass lens, signal ring              */
/* ------------------------------------------------------------------ */
export function Core({
  position, sides = 8, radius = 0.55, height = 0.5, signal = C.dim, label, sub, tone, fraction, ghost, lift = 0, lambda = 4, labelOffset = [0, 1.35, 0], hideLabel,
}: {
  position: Vec3; sides?: number; radius?: number; height?: number; signal?: string; label?: ReactNode; sub?: ReactNode;
  tone?: 'run' | 'wait' | 'ok' | 'fault'; fraction?: number; ghost?: boolean; lift?: number; lambda?: number; labelOffset?: Vec3; hideLabel?: boolean;
}) {
  const ring = useMemo(() => {
    const f = fraction === undefined ? 1 : Math.max(0.001, Math.min(1, fraction));
    // positive sweep so the face points up; it starts at twelve o'clock and drains clockwise
    return new THREE.RingGeometry(radius * 0.56, radius * 0.74, 48, 1, Math.PI / 2, Math.PI * 2 * f);
  }, [fraction, radius]);
  const alpha = ghost ? 0.45 : 1;
  return (
    <Move to={[position[0], position[1] + lift, position[2]]} lambda={lambda}>
      {/* foot */}
      <mesh position={[0, 0.05, 0]}>
        <cylinderGeometry args={[radius * 1.06, radius * 1.12, 0.1, sides]} />
        <Anodized color={M.anodizedDark} opacity={alpha} />
      </mesh>
      {/* body */}
      <mesh position={[0, 0.1 + height / 2, 0]} castShadow>
        <cylinderGeometry args={[radius * 0.86, radius * 0.94, height, sides]} />
        <Anodized signal={signal} opacity={alpha} />
        <Edges color={M.hairline} threshold={25} />
      </mesh>
      {/* signal ring on the top face */}
      <mesh position={[0, 0.112 + height, 0]} rotation={[-Math.PI / 2, 0, 0]} geometry={ring}>
        <GlowMaterial color={signal === C.dim ? M.hairline : '#ffffff'} opacity={ghost ? 0.4 : 1} />
      </mesh>
      {/* glass lens */}
      <mesh position={[0, 0.1 + height, 0]} scale={[1, 0.45, 1]}>
        <sphereGeometry args={[radius * 0.48, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <Glass tint="#ffffff" opacity={ghost ? 0.15 : 0.35} />
      </mesh>
      {!hideLabel && label !== undefined && (
        <Tag position={[0, 0, 0]} offset={labelOffset} tone={tone} ghost={ghost}>
          {label}{sub !== undefined && sub !== '' && <span className="hud-sub"> {sub}</span>}
        </Tag>
      )}
    </Move>
  );
}

/* ------------------------------------------------------------------ */
/*  Hardware block with capacity lamps                                  */
/* ------------------------------------------------------------------ */
export function HwBlock({
  position, slots, used, size = [1.3, 0.7, 0.9], label, tone, signal = C.dim, sub, waiting = 0,
}: {
  position: Vec3; slots: number; used: number; size?: Vec3; label: ReactNode; tone?: 'run' | 'wait' | 'ok' | 'fault'; signal?: string; sub?: ReactNode; waiting?: number;
}) {
  const sw = Math.min(0.34, (size[0] - 0.3) / Math.max(1, slots) - 0.05);
  return (
    <group position={position}>
      <RoundedBox args={size} radius={0.09} smoothness={4} position={[0, size[1] / 2, 0]} castShadow>
        <Anodized color={M.anodizedDark} />
      </RoundedBox>
      {Array.from({ length: slots }, (_, i) => {
        const x = (i - (slots - 1) / 2) * (sw + 0.07);
        const on = i < used;
        return (
          <mesh key={i} position={[x, size[1] + 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[sw, size[2] * 0.4]} />
            <GlowMaterial color={on ? signal : M.well} />
          </mesh>
        );
      })}
      <mesh position={[0, size[1] * 0.45, size[2] / 2 + 0.004]}>
        <planeGeometry args={[size[0] * 0.6, 0.025]} />
        <GlowMaterial color={signal} />
      </mesh>
      {waiting > 0 && (
        <mesh position={[0, size[1] + 0.012, size[2] / 2 - 0.1]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[size[0] * 0.8, 0.05]} />
          <GlowMaterial color={C.wait} />
        </mesh>
      )}
      <Tag position={[0, 0, 0]} offset={[0, size[1] + 0.75, 0]} tone={tone}>
        {label}{sub !== undefined && <span className="hud-sub"> {sub}</span>}
      </Tag>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  Zone plate                                                          */
/* ------------------------------------------------------------------ */
export function Slab({
  position, size, color, edge, height = 0.08, label, tone, labelAt = 'front',
}: {
  position: Vec3; size: [number, number]; color?: string; edge?: string; height?: number; label?: ReactNode; tone?: 'run' | 'wait' | 'ok' | 'fault'; labelAt?: 'front' | 'back';
}) {
  return (
    <group position={position}>
      <RoundedBox args={[size[0], height, size[1]]} radius={Math.min(height / 2.2, 0.05)} smoothness={3} position={[0, height / 2, 0]} receiveShadow>
        <meshStandardMaterial color={color ?? M.plate} metalness={0.05} roughness={0.8} />
      </RoundedBox>
      {/* hairline inlay; a lit edge only when the zone carries a signal */}
      <mesh position={[0, height + 0.004, size[1] / 2 - 0.12]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[size[0] - 0.24, 0.022]} />
        <GlowMaterial color={edge ?? M.hairline} />
      </mesh>
      {label !== undefined && (
        <Tag position={[0, 0, labelAt === 'front' ? size[1] / 2 : -size[1] / 2]} offset={[0, 0.12, labelAt === 'front' ? 0.3 : -0.3]} tone={tone} ghost>
          {label}
        </Tag>
      )}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  Frosted glass chamber in a machined frame                           */
/* ------------------------------------------------------------------ */
export function GlassBox({ position, size, tone = C.run }: { position: Vec3; size: Vec3; tone?: string }) {
  const [w, h, d] = size;
  return (
    <group position={[position[0], position[1], position[2]]}>
      <mesh position={[0, h / 2 + 0.02, 0]}>
        <boxGeometry args={size} />
        <Glass opacity={0.1} />
        <Edges color={M.hairline} threshold={20} />
      </mesh>
      {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => (
        <mesh key={`${sx}${sz}`} position={[(sx * w) / 2, h / 2, (sz * d) / 2]}>
          <boxGeometry args={[0.09, h, 0.09]} />
          <Anodized color={M.anodized} />
        </mesh>
      )))}
      <mesh position={[0, 0.095, d / 2 + 0.01]}>
        <planeGeometry args={[w, 0.035]} />
        <GlowMaterial color={tone} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  Mechanical + optical gate                                           */
/* ------------------------------------------------------------------ */
export function LockGate({
  position, closed, width = 2.2, height = 1.4, signal = C.ok,
}: { position: Vec3; closed: boolean; width?: number; height?: number; signal?: string }) {
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const beam = useRef<THREE.Group>(null);
  const leaf = width / 2;
  useFrame((_, dt) => {
    const d = Math.min(dt, 0.05);
    const target = closed ? leaf / 2 : leaf * 1.3;
    if (left.current) left.current.position.x = damp(left.current.position.x, -target, 6, d);
    if (right.current) right.current.position.x = damp(right.current.position.x, target, 6, d);
    if (beam.current) beam.current.scale.x = damp(beam.current.scale.x, closed ? 1 : 0.001, 9, d);
  });
  return (
    <group position={position}>
      {[left, right].map((r, i) => (
        <group key={i} ref={r} position={[(i === 0 ? -1 : 1) * leaf * 1.3, 0, 0]}>
          <mesh position={[0, height / 2, 0]}>
            <boxGeometry args={[leaf * 0.96, height * 0.92, 0.09]} />
            <Glass opacity={0.3} />
            <Edges color={M.steel} threshold={20} />
          </mesh>
          <mesh position={[0, height * 0.96, 0]}>
            <boxGeometry args={[leaf, 0.08, 0.14]} />
            <Anodized />
          </mesh>
        </group>
      ))}
      {/* posts */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * (width * 0.5 + 0.12), 0, 0]}>
          <mesh position={[0, height / 2, 0]}>
            <boxGeometry args={[0.18, height, 0.24]} />
            <Anodized />
          </mesh>
          <mesh position={[0, height + 0.05, 0]}>
            <sphereGeometry args={[0.09, 16, 16]} />
            <GlowMaterial color={signal} />
          </mesh>
        </group>
      ))}
      {/* optical interlock beam */}
      <group ref={beam} position={[0, height * 0.55, 0.08]}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.022, 0.022, width + 0.24, 8]} />
          <GlowMaterial color={signal} />
        </mesh>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  Curved conduit with directional light pulses                        */
/* ------------------------------------------------------------------ */
export function Conduit({
  from, to, kind, color, frozen = false, lift = 0.5, arc = 0.9, bend = 0, trim = 0.7, pulses = 3,
}: {
  from: Vec3; to: Vec3; kind: 'alloc' | 'request' | 'plain'; color: string; frozen?: boolean;
  /** Height of both ends above the floor. */ lift?: number;
  /** Extra height of the curve's control point. */ arc?: number;
  /** Sideways offset of the control point, to separate parallel conduits. */ bend?: number;
  trim?: number; pulses?: number;
}) {
  const curve = useMemo(() => {
    const A = new THREE.Vector3(from[0], from[1] + lift, from[2]);
    const B = new THREE.Vector3(to[0], to[1] + lift, to[2]);
    const dir = B.clone().sub(A);
    const len = dir.length();
    dir.normalize();
    const cut = Math.min(trim, len * 0.3);
    const a = A.clone().addScaledVector(dir, cut);
    const b = B.clone().addScaledVector(dir, -cut);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    mid.y += arc;
    mid.addScaledVector(new THREE.Vector3(-dir.z, 0, dir.x), bend);
    return new THREE.QuadraticBezierCurve3(a, mid, b);
  }, [from[0], from[1], from[2], to[0], to[1], to[2], lift, arc, bend, trim]); // eslint-disable-line react-hooks/exhaustive-deps

  const geo = useMemo(() => new THREE.TubeGeometry(curve, 40, kind === 'alloc' ? 0.05 : 0.028, 10), [curve, kind]);
  const head = useMemo(() => {
    const at = curve.getPointAt(0.985);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), curve.getTangentAt(0.985).normalize());
    return { at, q };
  }, [curve]);
  const dots = useRef<(THREE.Mesh | null)[]>([]);
  const t = useRef(0);
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const place = () => {
    for (let i = 0; i < pulses; i++) {
      const m = dots.current[i];
      if (!m) continue;
      const u = (t.current + i / pulses) % 1;
      curve.getPointAt(u, m.position);
      m.quaternion.setFromUnitVectors(up, curve.getTangentAt(u).normalize());
    }
  };
  useFrame((_, dt) => {
    if (!frozen && !stillMotion()) t.current = (t.current + Math.min(dt, 0.05) * (kind === 'request' ? 0.55 : 0.32)) % 1;
    place();
  });

  return (
    <group>
      <mesh geometry={geo}>
        <meshBasicMaterial color={color} toneMapped={false} transparent opacity={frozen ? 1 : kind === 'request' ? 0.6 : 0.85} />
      </mesh>
      {Array.from({ length: pulses }, (_, i) => (
        <mesh key={i} ref={(el) => { dots.current[i] = el; }}>
          <capsuleGeometry args={[kind === 'alloc' ? 0.07 : 0.055, kind === 'request' ? 0.16 : 0.24, 4, 10]} />
          <GlowMaterial color={color} />
        </mesh>
      ))}
      {kind !== 'plain' && (
        <mesh position={head.at} quaternion={head.q}>
          <coneGeometry args={[0.12, 0.28, 16]} />
          <GlowMaterial color={color} />
        </mesh>
      )}
    </group>
  );
}

/** Token / key orb: one instance of a resource. */
export function Orb({ color, r = 0.17, lit = true }: { color: string; r?: number; lit?: boolean }) {
  return (
    <group>
      <mesh>
        <sphereGeometry args={[r, 24, 24]} />
        <GlowMaterial color={lit ? color : M.well} />
      </mesh>
      <mesh>
        <torusGeometry args={[r * 1.35, r * 0.09, 8, 32]} />
        <Anodized color={M.steel} roughness={0.2} />
      </mesh>
    </group>
  );
}

/** Machined groove on the floor (lanes, tracks). */
export function Rail({ from, to, color, width = 1.2, dashed = false }: { from: Vec3; to: Vec3; color?: string; width?: number; dashed?: boolean }) {
  return <Line points={[from, to]} color={color ?? M.hairline} lineWidth={width} dashed={dashed} dashSize={0.2} gapSize={0.16} transparent opacity={0.9} />;
}

/** Vertical gauge column with eased height. */
export function Bar({
  position, height, width = 0.22, color, base = 0.02, ghost,
}: { position: Vec3; height: number; width?: number; color: string; base?: number; ghost?: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    g.scale.y = damp(g.scale.y, Math.max(base, height), 7, Math.min(dt, 0.05));
  });
  return (
    <group position={position}>
      <group ref={ref} scale={[1, Math.max(base, height), 1]}>
        <mesh position={[0, 0.5, 0]}>
          <boxGeometry args={[width, 1, width]} />
          {ghost ? <Glass tint={color} opacity={0.35} /> : <Anodized color={color} />}
          <Edges color={ghost ? color : M.hairline} threshold={20} />
        </mesh>
        <mesh position={[0, 1.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[width * 0.8, width * 0.8]} />
          <GlowMaterial color={color} opacity={ghost ? 0.3 : 1} />
        </mesh>
      </group>
    </group>
  );
}

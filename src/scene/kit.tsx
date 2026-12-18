import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Edges, Line } from '@react-three/drei';
import * as THREE from 'three';
import { C } from '@/theme';
import type { Vec3 } from '@/engine/types';
import { labelPos, useLabels } from './labels';

const damp = THREE.MathUtils.damp;

/* ------------------------------------------------------------------ */
/*  Sharp DOM label in 3D space                                         */
/* ------------------------------------------------------------------ */
let tagCounter = 0;
const _v = new THREE.Vector3();

export function Tag({
  position, children, tone, big, ghost, offset = [0, 0, 0],
}: {
  position: Vec3; children: ReactNode; tone?: 'run' | 'wait' | 'ok' | 'fault'; big?: boolean; ghost?: boolean; offset?: Vec3;
}) {
  const id = useRef(`t${++tagCounter}`).current;
  const anchor = useRef<THREE.Object3D>(null);
  const { camera, size } = useThree();
  useEffect(() => {
    useLabels.getState().upsert(id, { children, tone, big, ghost });
  });
  useEffect(() => () => {
    useLabels.getState().remove(id);
    labelPos.delete(id);
  }, [id]);
  useFrame(() => {
    const a = anchor.current;
    if (!a) return;
    a.getWorldPosition(_v);
    _v.project(camera);
    labelPos.set(id, {
      x: (_v.x * 0.5 + 0.5) * size.width,
      y: (-_v.y * 0.5 + 0.5) * size.height,
      visible: _v.z < 1 && _v.z > -1,
    });
  });
  return <object3D ref={anchor} position={[position[0] + offset[0], position[1] + offset[1], position[2] + offset[2]]} />;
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
/*  Material whose emissive colour eases to a signal colour             */
/* ------------------------------------------------------------------ */
export function SigMaterial({
  signal = C.dim, intensity = 0.3, base = C.steel, metalness = 0.7, roughness = 0.4, opacity = 1,
}: { signal?: string; intensity?: number; base?: string; metalness?: number; roughness?: number; opacity?: number }) {
  const ref = useRef<THREE.MeshStandardMaterial>(null);
  const target = useMemo(() => new THREE.Color(), []);
  useFrame((_, dt) => {
    const m = ref.current;
    if (!m) return;
    target.set(signal);
    m.emissive.lerp(target, 1 - Math.exp(-dt * 8));
    m.emissiveIntensity = damp(m.emissiveIntensity, intensity, 8, Math.min(dt, 0.05));
  });
  return (
    <meshStandardMaterial
      ref={ref} color={base} metalness={metalness} roughness={roughness} emissive={signal} emissiveIntensity={intensity}
      transparent={opacity < 1} opacity={opacity} envMapIntensity={0.9}
    />
  );
}

/** Emissive flat colour that eases to a target colour (used for rings and lamps). */
export function GlowMaterial({ color, opacity = 1 }: { color: string; opacity?: number }) {
  const ref = useRef<THREE.MeshBasicMaterial>(null);
  const t = useMemo(() => new THREE.Color(), []);
  useFrame((_, dt) => {
    if (!ref.current) return;
    t.set(color);
    ref.current.color.lerp(t, 1 - Math.exp(-dt * 8));
  });
  return <meshBasicMaterial ref={ref} color={color} transparent={opacity < 1} opacity={opacity} toneMapped={false} />;
}

/* ------------------------------------------------------------------ */
/*  Process core: polygon prism with signal ring and remaining gauge    */
/* ------------------------------------------------------------------ */
export function Core({
  position, sides = 8, radius = 0.55, height = 0.5, signal = C.dim, label, sub, tone, fraction, ghost, lift = 0, lambda = 4, labelOffset = [0, 1.15, 0], hideLabel,
}: {
  position: Vec3; sides?: number; radius?: number; height?: number; signal?: string; label?: ReactNode; sub?: ReactNode;
  tone?: 'run' | 'wait' | 'ok' | 'fault'; fraction?: number; ghost?: boolean; lift?: number; lambda?: number; labelOffset?: Vec3; hideLabel?: boolean;
}) {
  const ring = useMemo(() => {
    const f = fraction === undefined ? 1 : Math.max(0.001, Math.min(1, fraction));
    return new THREE.RingGeometry(radius * 0.5, radius * 0.7, 48, 1, Math.PI / 2, -Math.PI * 2 * f);
  }, [fraction, radius]);
  return (
    <Move to={[position[0], position[1] + lift, position[2]]} lambda={lambda}>
      <mesh position={[0, height / 2, 0]} castShadow>
        <cylinderGeometry args={[radius * 0.9, radius, height, sides]} />
        <SigMaterial signal={signal} intensity={ghost ? 0.05 : 0.22} opacity={ghost ? 0.35 : 1} />
        <Edges color={signal} threshold={25} />
      </mesh>
      <mesh position={[0, height + 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]} geometry={ring}>
        <GlowMaterial color={signal} opacity={ghost ? 0.35 : 1} />
      </mesh>
      <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[radius * 1.35, 40]} />
        <GlowMaterial color={signal} opacity={ghost ? 0.05 : 0.16} />
      </mesh>
      {!hideLabel && label !== undefined && (
        <Tag position={[0, 0, 0]} offset={labelOffset} tone={tone} ghost={ghost}>
          {label}{sub !== undefined && <span style={{ opacity: 0.7 }}> {sub}</span>}
        </Tag>
      )}
    </Move>
  );
}

/* ------------------------------------------------------------------ */
/*  Hardware block with illuminated capacity slots                      */
/* ------------------------------------------------------------------ */
export function HwBlock({
  position, slots, used, size = [1.3, 0.7, 0.9], label, tone, signal = C.dim, sub, waiting = 0,
}: {
  position: Vec3; slots: number; used: number; size?: Vec3; label: ReactNode; tone?: 'run' | 'wait' | 'ok' | 'fault'; signal?: string; sub?: ReactNode; waiting?: number;
}) {
  const sw = Math.min(0.34, (size[0] - 0.3) / Math.max(1, slots) - 0.05);
  return (
    <group position={position}>
      <mesh position={[0, size[1] / 2, 0]} castShadow>
        <boxGeometry args={size} />
        <SigMaterial base="#161b26" signal={signal} intensity={0.12} metalness={0.8} roughness={0.35} />
        <Edges color={signal} threshold={20} />
      </mesh>
      {Array.from({ length: slots }, (_, i) => {
        const x = (i - (slots - 1) / 2) * (sw + 0.07);
        const on = i < used;
        return (
          <mesh key={i} position={[x, size[1] + 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[sw, size[2] * 0.42]} />
            <GlowMaterial color={on ? signal : '#20283a'} />
          </mesh>
        );
      })}
      {waiting > 0 && (
        <mesh position={[0, size[1] + 0.02, size[2] / 2 - 0.1]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[size[0] * 0.8, 0.07]} />
          <GlowMaterial color={C.wait} />
        </mesh>
      )}
      <Tag position={[0, 0, 0]} offset={[0, size[1] + 0.55, 0]} tone={tone}>
        {label}{sub !== undefined && <span style={{ opacity: 0.7 }}> {sub}</span>}
      </Tag>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  Flat slab / zone floor                                              */
/* ------------------------------------------------------------------ */
export function Slab({
  position, size, color = '#141925', edge = '#35405a', height = 0.08, label, tone, labelAt = 'front',
}: {
  position: Vec3; size: [number, number]; color?: string; edge?: string; height?: number; label?: ReactNode; tone?: 'run' | 'wait' | 'ok' | 'fault'; labelAt?: 'front' | 'back';
}) {
  return (
    <group position={position}>
      <mesh position={[0, height / 2, 0]} receiveShadow>
        <boxGeometry args={[size[0], height, size[1]]} />
        <meshStandardMaterial color={color} metalness={0.5} roughness={0.6} />
        <Edges color={edge} threshold={20} />
      </mesh>
      {label !== undefined && (
        <Tag position={[0, 0, labelAt === 'front' ? size[1] / 2 : -size[1] / 2]} offset={[0, 0.12, labelAt === 'front' ? 0.28 : -0.28]} tone={tone} ghost>
          {label}
        </Tag>
      )}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  Translucent glass chamber                                           */
/* ------------------------------------------------------------------ */
export function GlassBox({
  position, size, tone = C.run, opacity = 0.1,
}: { position: Vec3; size: Vec3; tone?: string; opacity?: number }) {
  return (
    <mesh position={[position[0], position[1] + size[1] / 2, position[2]]}>
      <boxGeometry args={size} />
      <meshPhysicalMaterial color={tone} transparent opacity={opacity} roughness={0.08} metalness={0} clearcoat={1} depthWrite={false} side={THREE.DoubleSide} />
      <Edges color={tone} threshold={20} />
    </mesh>
  );
}

/* ------------------------------------------------------------------ */
/*  Optical lock gate                                                   */
/* ------------------------------------------------------------------ */
export function LockGate({
  position, closed, width = 2.2, height = 1.4, signal = C.ok,
}: { position: Vec3; closed: boolean; width?: number; height?: number; signal?: string }) {
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const curtain = useRef<THREE.MeshBasicMaterial>(null);
  const t = useMemo(() => new THREE.Color(), []);
  useFrame((_, dt) => {
    const d = Math.min(dt, 0.05);
    const target = closed ? 0.03 : width / 2;
    if (left.current) left.current.position.x = damp(left.current.position.x, -target, 6, d);
    if (right.current) right.current.position.x = damp(right.current.position.x, target, 6, d);
    if (curtain.current) {
      curtain.current.opacity = damp(curtain.current.opacity, closed ? 0.28 : 0, 6, d);
      t.set(signal);
      curtain.current.color.lerp(t, 1 - Math.exp(-dt * 8));
    }
  });
  return (
    <group position={position}>
      <mesh position={[0, height / 2, 0]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial ref={curtain} color={signal} transparent opacity={0} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
      </mesh>
      {[left, right].map((r, i) => (
        <group key={i} ref={r} position={[i === 0 ? -width / 2 : width / 2, 0, 0]}>
          <mesh position={[0, height / 2, 0]}>
            <boxGeometry args={[0.07, height, 0.07]} />
            <GlowMaterial color={closed ? signal : '#2a3345'} />
          </mesh>
          <mesh position={[0, 0.05, 0]}>
            <boxGeometry args={[0.2, 0.1, 0.2]} />
            <meshStandardMaterial color="#202737" metalness={0.8} roughness={0.35} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  Directed beams: solid (allocation) or dashed pulse (request)        */
/* ------------------------------------------------------------------ */
export function Beam({
  from, to, kind, color, frozen = false, width = 2.4, lift = 0.55, arrow = true, trim = 0.7,
}: { from: Vec3; to: Vec3; kind: 'alloc' | 'request' | 'plain'; color: string; frozen?: boolean; width?: number; lift?: number; arrow?: boolean; trim?: number }) {
  const lineRef = useRef<any>(null);
  const dot = useRef<THREE.Mesh>(null);
  const clock = useRef(Math.random());
  const { a, b, quat, tip } = useMemo(() => {
    const A = new THREE.Vector3(from[0], from[1] + lift, from[2]);
    const B = new THREE.Vector3(to[0], to[1] + lift, to[2]);
    const dir = B.clone().sub(A);
    const len = dir.length();
    dir.normalize();
    const a = A.clone().addScaledVector(dir, Math.min(trim, len * 0.3));
    const b = B.clone().addScaledVector(dir, -Math.min(trim, len * 0.3));
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    return { a, b, quat: q, tip: b.clone() };
  }, [from, to, lift, trim]);

  useFrame((_, dt) => {
    if (frozen) return;
    if (kind === 'request' && lineRef.current?.material) lineRef.current.material.dashOffset -= dt * 0.9;
    clock.current = (clock.current + dt * 0.45) % 1;
    if (kind === 'alloc' && dot.current) dot.current.position.lerpVectors(a, b, clock.current);
  });

  return (
    <group>
      {kind === 'alloc' && (
        <Line points={[a, b]} color={color} lineWidth={width * 2.6} transparent opacity={0.16} />
      )}
      <Line
        ref={lineRef} points={[a, b]} color={color} lineWidth={width}
        dashed={kind === 'request'} dashSize={0.3} gapSize={0.22} transparent opacity={kind === 'request' ? 0.95 : 1}
      />
      {kind === 'alloc' && (
        <mesh ref={dot} position={a.toArray()}>
          <sphereGeometry args={[0.07, 10, 10]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
      )}
      {arrow && (
        <mesh position={tip.toArray()} quaternion={quat}>
          <coneGeometry args={[0.12, 0.3, 12]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

/** Plain straight line on the floor (lanes, rails). */
export function Rail({ from, to, color = '#3a4457', width = 1.2, dashed = false }: { from: Vec3; to: Vec3; color?: string; width?: number; dashed?: boolean }) {
  return <Line points={[from, to]} color={color} lineWidth={width} dashed={dashed} dashSize={0.2} gapSize={0.16} transparent opacity={0.9} />;
}

/** Vertical bar (gauge column) with eased height. */
export function Bar({
  position, height, width = 0.22, color, base = 0.02, ghost,
}: { position: Vec3; height: number; width?: number; color: string; base?: number; ghost?: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    const m = ref.current;
    if (!m) return;
    const h = Math.max(base, height);
    m.scale.y = damp(m.scale.y, h, 7, Math.min(dt, 0.05));
    m.position.y = m.scale.y / 2;
  });
  return (
    <group position={position}>
      <mesh ref={ref} scale={[1, Math.max(base, height), 1]}>
        <boxGeometry args={[width, 1, width]} />
        {ghost ? (
          <meshBasicMaterial color={color} transparent opacity={0.22} depthWrite={false} toneMapped={false} />
        ) : (
          <SigMaterial signal={color} intensity={0.45} base="#1a2030" metalness={0.5} roughness={0.35} />
        )}
      </mesh>
    </group>
  );
}

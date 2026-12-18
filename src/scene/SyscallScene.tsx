import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Edges, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { C } from '@/theme';
import type { PcbStatus, SyscallState } from '@/engine/syscall';
import type { Vec3 } from '@/engine/types';
import { Anodized, Conduit, Core, GlowMaterial, HwBlock, M, Move, stillMotion, Tag } from './kit';
import type { SceneDef, SceneProps } from './types';

const pcbColor: Record<PcbStatus, string> = { running: C.run, ready: C.ok, waiting: C.wait, kernel: C.wait };

/** Top of the raised kernel die. */
const DIE_Y = 0.55;
const DIE_X = 2.6;
const A_HOME: Vec3 = [-7.2, 0.3, 1.9];
const B_HOME: Vec3 = [-7.2, 0.3, -1.9];
const CPU_AT: Vec3 = [4.8, DIE_Y, 0];
const PCB_X = 0.2;

/** The five saved registers travelling from the CPU into a PCB's slots. */
function RegisterPackets({ from, to }: { from: Vec3; to: Vec3 }) {
  const curve = useMemo(() => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    mid.y += 2.2;
    return new THREE.QuadraticBezierCurve3(a, mid, b);
  }, [from[0], from[1], from[2], to[0], to[1], to[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const t = useRef(0);
  useFrame((_, dt) => {
    t.current = stillMotion() ? 1.35 : (t.current + Math.min(dt, 0.05) * 0.55) % 1.35;
    refs.current.forEach((m, i) => {
      if (!m) return;
      const u = Math.max(0, Math.min(1, t.current - i * 0.09));
      curve.getPointAt(u, m.position);
      m.position.x += (i - 2) * 0.36 * u;
      m.rotation.y = u * Math.PI;
    });
  });
  return (
    <group>
      {Array.from({ length: 5 }, (_, i) => (
        <mesh key={i} ref={(el) => { refs.current[i] = el; }}>
          <boxGeometry args={[0.24, 0.1, 0.24]} />
          <GlowMaterial color={C.wait} />
        </mesh>
      ))}
    </group>
  );
}

function Pcb({ z, name, view }: { z: number; name: string; view: SyscallState['pcbA'] }) {
  const lit = view.saved.pc !== '-';
  const color = view.justSaved ? C.wait : lit ? C.ok : M.hairline;
  return (
    <group position={[PCB_X, DIE_Y, z]}>
      <RoundedBox args={[2.4, 0.24, 1.2]} radius={0.06} smoothness={3} position={[0, 0.12, 0]}>
        <Anodized color={M.anodizedDark} />
      </RoundedBox>
      {[0, 1, 2, 3, 4].map((i) => (
        <group key={i} position={[-0.9 + i * 0.45, 0.245, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.36, 0.82]} />
            <meshBasicMaterial color="#07090d" />
          </mesh>
          <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.2, 0.62]} />
            <GlowMaterial color={lit ? color : '#1d2434'} />
          </mesh>
        </group>
      ))}
      <Tag position={[0, 0, 0]} offset={[0, 1.15, 0]} tone={view.justSaved ? 'wait' : lit ? 'ok' : undefined}>
        PCB {name} <span style={{ color: '#94a3b8' }}>{lit ? `pc ${view.saved.pc}` : 'empty'}</span>
      </Tag>
    </group>
  );
}

function SyscallScene({ frame }: SceneProps<SyscallState>) {
  const s = frame.state;
  const user = s.modeBit === 1;
  const ring = user ? C.run : C.wait;
  const cpuAt: Vec3 = s.actor === 'kernel' ? CPU_AT : s.actor === 'A' ? A_HOME : B_HOME;
  const procPos = (who: 'A' | 'B') => (who === 'A' ? A_HOME : B_HOME);
  const trapFrom = s.actor === 'kernel' ? (s.pcbA.status === 'kernel' ? A_HOME : B_HOME) : null;
  const saved = s.pcbA.justSaved ? 1.9 : s.pcbB.justSaved ? -1.9 : null;

  return (
    <group>
      {/* layer 1: substrate, ring 3 */}
      <RoundedBox args={[21, 0.3, 9.6]} radius={0.12} smoothness={4} position={[0.6, 0.15, 0]} receiveShadow>
        <meshPhysicalMaterial color="#171d2c" metalness={0.7} roughness={0.5} clearcoat={0.3} />
      </RoundedBox>
      <Tag position={[-6.6, 0.3, 4.8]} offset={[0, 0.1, 0.4]} tone="run" ghost>Ring 3: user space, mode bit 1</Tag>
      {/* bus traces from the user ring to the die */}
      {Array.from({ length: 13 }, (_, i) => (
        <mesh key={i} position={[-4.4, 0.305, -3 + i * 0.5]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.2, 0.025]} />
          <GlowMaterial color="#2c313c" />
        </mesh>
      ))}

      {/* layer 2: raised kernel die, ring 0, with a lit privilege boundary */}
      <RoundedBox args={[10.6, 0.25, 7.4]} radius={0.08} smoothness={4} position={[DIE_X, DIE_Y - 0.125, 0]}>
        <meshPhysicalMaterial color="#283047" metalness={0.85} roughness={0.34} clearcoat={0.7} />
        <Edges color={M.hairline} threshold={30} />
      </RoundedBox>
      {([[0, 3.82, 10.9, 0.09], [0, -3.82, 10.9, 0.09], [5.42, 0, 0.09, 7.7], [-5.42, 0, 0.09, 7.7]] as const).map(([x, z, w, d], i) => (
        <mesh key={i} position={[DIE_X + x, 0.34, z]}>
          <boxGeometry args={[w, 0.07, d]} />
          <GlowMaterial color={ring} />
        </mesh>
      ))}
      <Tag position={[DIE_X + 1.4, DIE_Y, 3.8]} offset={[0, 0.1, 0.5]} tone="wait" ghost>Ring 0: kernel, mode bit 0</Tag>
      <Tag position={[DIE_X - 5.4, DIE_Y, 0]} offset={[0, 2.6, 0]} tone={user ? 'run' : 'wait'} big>Mode bit = {s.modeBit}</Tag>
      {s.trap && <Tag position={[DIE_X - 5.4, DIE_Y, -3.2]} offset={[0, 0.9, 0]} tone="wait">{s.trap}</Tag>}

      <Core position={A_HOME} sides={8} radius={0.62} height={0.5} signal={pcbColor[s.pcbA.status === 'kernel' ? 'running' : s.pcbA.status]} tone={s.pcbA.status === 'waiting' ? 'wait' : s.pcbA.status === 'ready' ? 'ok' : 'run'} label="Process A" sub={s.pcbA.status === 'kernel' ? 'in syscall' : s.pcbA.status} />
      <Core position={B_HOME} sides={6} radius={0.62} height={0.5} signal={pcbColor[s.pcbB.status === 'kernel' ? 'running' : s.pcbB.status]} tone={s.pcbB.status === 'waiting' ? 'wait' : s.pcbB.status === 'ready' ? 'ok' : 'run'} label="Process B" sub={s.pcbB.status === 'kernel' ? 'interrupted' : s.pcbB.status} />

      {/* kernel code */}
      <RoundedBox args={[1.4, 0.7, 3.2]} radius={0.1} smoothness={4} position={[6.7, DIE_Y + 0.35, 0]}>
        <Anodized signal={s.actor === 'kernel' ? C.wait : undefined} intensity={0.14} />
      </RoundedBox>
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} position={[6.7, DIE_Y + 0.705, -1.25 + i * 0.5]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.95, 0.06]} />
          <GlowMaterial color={s.actor === 'kernel' ? C.wait : '#2a3348'} />
        </mesh>
      ))}
      <Tag position={[6.7, DIE_Y, 0]} offset={[0, 1.6, 0]}>kernel code</Tag>

      <Pcb z={1.9} name="A" view={s.pcbA} />
      <Pcb z={-1.9} name="B" view={s.pcbB} />

      <HwBlock position={[9.9, 0.3, 2.8]} slots={1} used={s.diskBusy ? 1 : 0} size={[1.3, 0.5, 0.9]} label="Disk" sub={s.diskBusy ? 'busy' : 'idle'} tone={s.diskBusy ? 'wait' : undefined} signal={s.diskBusy ? C.wait : C.dim} />
      {s.diskQueue.length > 0 && <Tag position={[9.9, 0.3, 2.8]} offset={[0, 0.2, 1.1]} tone="wait">queue: {s.diskQueue.join(', ')}</Tag>}
      {s.readyQueue.length > 0 && <Tag position={[-7.2, 0.3, 0]} offset={[0, 0.12, 0]} tone="ok" ghost>ready queue: {s.readyQueue.join(', ')}</Tag>}

      {/* CPU execution token */}
      <Move to={[cpuAt[0], cpuAt[1] + 1.35, cpuAt[2]]} lambda={3.4}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.42, 0.05, 10, 40]} />
          <GlowMaterial color={ring} />
        </mesh>
        <mesh>
          <octahedronGeometry args={[0.22]} />
          <GlowMaterial color={ring} />
        </mesh>
        <Tag position={[0, 0, 0]} offset={[0, 0.55, 0]} tone={user ? 'run' : 'wait'}>CPU, pc {s.cpu.pc}</Tag>
      </Move>

      {s.transition === 'trap' && trapFrom && <Conduit from={trapFrom} to={[CPU_AT[0], DIE_Y - 0.3, 0]} kind="request" color={C.wait} lift={0.9} arc={1.6} />}
      {s.transition === 'return' && s.actor !== 'kernel' && <Conduit from={[CPU_AT[0], DIE_Y - 0.3, 0]} to={procPos(s.actor)} kind="alloc" color={C.run} lift={0.9} arc={1.6} />}
      {s.transition === 'switch' && <Conduit from={[PCB_X, DIE_Y - 0.3, s.actor === 'kernel' && s.pcbB.status === 'running' ? -1.9 : 1.9]} to={[CPU_AT[0], DIE_Y - 0.3, 0]} kind="alloc" color={C.ok} lift={0.8} />}
      {saved !== null && <RegisterPackets from={[CPU_AT[0], DIE_Y + 1.2, 0]} to={[PCB_X, DIE_Y + 0.3, saved]} />}
    </group>
  );
}

export const syscallScene: SceneDef<SyscallState> = {
  Scene: SyscallScene,
  view: { iso: [0, 0.78, 0.62], target: [0.6, 0, 0.2], w: 21, d: 10.5 },
};

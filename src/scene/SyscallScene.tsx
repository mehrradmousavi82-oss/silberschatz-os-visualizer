import { C } from '@/theme';
import type { PcbStatus, SyscallState } from '@/engine/syscall';
import { Beam, Core, GlassBox, GlowMaterial, HwBlock, Move, Slab, Tag } from './kit';
import type { SceneDef, SceneProps } from './types';

const pcbColor: Record<PcbStatus, string> = { running: C.run, ready: C.ok, waiting: C.wait, kernel: C.wait };

const A_HOME: [number, number, number] = [-7.2, 0, 1.9];
const B_HOME: [number, number, number] = [-7.2, 0, -1.9];

function Pcb({ x, z, name, view }: { x: number; z: number; name: string; view: SyscallState['pcbA'] }) {
  const lit = view.saved.pc !== '-';
  const color = view.justSaved ? C.wait : lit ? C.ok : C.dim;
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.2, 0]} castShadow>
        <boxGeometry args={[2.3, 0.4, 1.3]} />
        <meshStandardMaterial color="#161b26" metalness={0.7} roughness={0.4} />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} position={[-0.88 + i * 0.44, 0.412, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.34, 0.8]} />
          <GlowMaterial color={color} opacity={lit ? 1 : 0.5} />
        </mesh>
      ))}
      <Tag position={[0, 0, 0]} offset={[0, 0.95, 0]} tone={view.justSaved ? 'wait' : lit ? 'ok' : undefined}>
        PCB·{name} <span style={{ opacity: 0.7 }}>{lit ? `pc ${view.saved.pc}` : 'empty'}</span>
      </Tag>
    </group>
  );
}

function SyscallScene({ frame }: SceneProps<SyscallState>) {
  const s = frame.state;
  const user = s.modeBit === 1;
  const cpuAt: [number, number, number] =
    s.actor === 'kernel' ? [6.4, 0, 0] : s.actor === 'A' ? A_HOME : B_HOME;
  const procPos = (who: 'A' | 'B'): [number, number, number] => (who === 'A' ? A_HOME : B_HOME);
  const trapFrom = s.actor === 'kernel' ? (s.pcbA.status === 'kernel' ? A_HOME : B_HOME) : null;

  return (
    <group>
      <Slab position={[-6.2, 0, 0]} size={[8.6, 7]} color="#0c1520" edge={C.run} label="USER SPACE · mode bit = 1" tone="run" />
      <Slab position={[6.2, 0, 0]} size={[8.6, 7]} color="#17130c" edge="#8a6a20" label="KERNEL SPACE · mode bit = 0" tone="wait" />
      <GlassBox position={[0, 0, 0]} size={[0.16, 2.2, 7]} tone={user ? C.run : C.wait} opacity={0.14} />
      <Tag position={[0, 3.3, 0]} tone={user ? 'run' : 'wait'} big>MODE BIT = {s.modeBit}</Tag>
      <Tag position={[0, 0, 3.6]} offset={[0, 0.4, 0.4]} ghost>trap gate</Tag>
      {s.trap && <Tag position={[0, 0, 0]} offset={[0, 2.3, 0]} tone="wait">{s.trap}</Tag>}

      {/* user processes */}
      <Core position={A_HOME} sides={8} radius={0.62} height={0.55} signal={pcbColor[s.pcbA.status === 'kernel' ? 'running' : s.pcbA.status]} tone={s.pcbA.status === 'waiting' ? 'wait' : s.pcbA.status === 'ready' ? 'ok' : 'run'} label="Process A" sub={s.pcbA.status === 'kernel' ? 'in syscall' : s.pcbA.status} />
      <Core position={B_HOME} sides={6} radius={0.62} height={0.55} signal={pcbColor[s.pcbB.status === 'kernel' ? 'running' : s.pcbB.status]} tone={s.pcbB.status === 'waiting' ? 'wait' : s.pcbB.status === 'ready' ? 'ok' : 'run'} label="Process B" sub={s.pcbB.status === 'kernel' ? 'interrupted' : s.pcbB.status} />

      {/* kernel */}
      <mesh position={[9.2, 0.5, 0]} castShadow>
        <boxGeometry args={[1.6, 1, 3.4]} />
        <meshStandardMaterial color="#1a1f2b" metalness={0.8} roughness={0.35} emissive={C.wait} emissiveIntensity={s.actor === 'kernel' ? 0.18 : 0.02} />
      </mesh>
      <Tag position={[9.2, 0, 0]} offset={[0, 1.5, 0]}>kernel</Tag>
      <Pcb x={4.4} z={1.9} name="A" view={s.pcbA} />
      <Pcb x={4.4} z={-1.9} name="B" view={s.pcbB} />
      <HwBlock position={[9.2, 0, 3.0]} slots={1} used={s.diskBusy ? 1 : 0} size={[1.3, 0.5, 0.9]} label="DISK" sub={s.diskBusy ? 'busy' : 'idle'} tone={s.diskBusy ? 'wait' : undefined} signal={s.diskBusy ? C.wait : C.dim} />
      {s.diskQueue.length > 0 && <Tag position={[9.2, 0, 3.0]} offset={[0, 0.2, 1.0]} tone="wait">queue: {s.diskQueue.join(', ')}</Tag>}
      {s.readyQueue.length > 0 && <Tag position={[-6.2, 0, 0]} offset={[0, 0.12, 0]} tone="ok" ghost>ready queue: {s.readyQueue.join(', ')}</Tag>}

      {/* CPU execution token */}
      <Move to={[cpuAt[0], 1.55, cpuAt[2]]} lambda={3.4}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.32, 0.46, 32]} />
          <GlowMaterial color={user ? C.run : C.wait} />
        </mesh>
        <mesh>
          <octahedronGeometry args={[0.2]} />
          <GlowMaterial color={user ? C.run : C.wait} />
        </mesh>
        <Tag position={[0, 0, 0]} offset={[0, 0.5, 0]} tone={user ? 'run' : 'wait'}>pc {s.cpu.pc}</Tag>
      </Move>

      {/* transitions */}
      {s.transition === 'trap' && trapFrom && <Beam from={trapFrom} to={[7.4, 0, 0]} kind="request" color={C.wait} lift={0.9} />}
      {s.transition === 'return' && s.actor !== 'kernel' && <Beam from={[6.4, 0, 0]} to={procPos(s.actor)} kind="alloc" color={C.run} lift={0.9} />}
      {s.transition === 'switch' && <Beam from={[4.4, 0, s.actor === 'kernel' && s.pcbB.status === 'running' ? -1.9 : 1.9]} to={[6.4, 0, 0]} kind="alloc" color={C.ok} lift={0.7} />}
    </group>
  );
}

export const syscallScene: SceneDef<SyscallState> = {
  Scene: SyscallScene,
  view: { iso: [0, 0.78, 0.62], target: [0.5, 0, 0], w: 21, d: 8.2 },
};

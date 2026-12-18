import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Edges } from '@react-three/drei';
import * as THREE from 'three';
import { C } from '@/theme';
import type { RagState } from '@/engine/rag';
import type { DetectionState } from '@/engine/detection';
import type { BankerState } from '@/engine/banker';
import { Anodized, Bar, Conduit, Core, Glass, GlowMaterial, M, Move, Orb, Slab, Tag } from './kit';
import type { SceneDef, SceneProps } from './types';
import type { Vec3 } from '@/engine/types';

/* ------------------------------------------------------------------ */
/*  Resource-allocation graph: tokens in sockets, conduits, interlock    */
/* ------------------------------------------------------------------ */

/** Crimson machinery that closes around the processes and resources of a circular wait. */
function InterlockRing({ nodes }: { nodes: Vec3[] }) {
  const ref = useRef<THREE.Group>(null);
  const cx = nodes.reduce((a, p) => a + p[0], 0) / nodes.length;
  const cz = nodes.reduce((a, p) => a + p[2], 0) / nodes.length;
  const radius = Math.max(...nodes.map((p) => Math.hypot(p[0] - cx, p[2] - cz))) + 0.75;
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const k = THREE.MathUtils.damp(g.scale.x, 1, 4, Math.min(dt, 0.05));
    g.scale.set(k, 1, k);
  });
  const seg = (Math.PI * 2) / 8;
  return (
    <group ref={ref} position={[cx, 0.12, cz]} scale={[1.35, 1, 1.35]}>
      {Array.from({ length: 8 }, (_, i) => (
        <group key={i} rotation={[0, i * seg, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <torusGeometry args={[radius, 0.11, 10, 24, seg * 0.82]} />
            <Anodized signal={C.fault} intensity={0.25} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.11, 0]}>
            <torusGeometry args={[radius, 0.028, 6, 24, seg * 0.82]} />
            <GlowMaterial color={C.fault} />
          </mesh>
          <mesh position={[radius, 0.03, 0]}>
            <boxGeometry args={[0.34, 0.3, 0.16]} />
            <Anodized />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Resource: machined plinth with a glass socket that holds its free tokens. */
function Socket({ position, id, instances, used, inCycle }: { position: Vec3; id: string; instances: number; used: number; inCycle: boolean }) {
  const lamp = inCycle ? C.fault : used > 0 ? C.ok : M.hairline;
  const radius = 0.62 + Math.max(0, instances - 1) * 0.16;
  return (
    <group position={position}>
      <mesh position={[0, 0.2, 0]} castShadow>
        <cylinderGeometry args={[radius, radius + 0.14, 0.4, 6]} />
        <Anodized />
        <Edges color={M.hairline} threshold={25} />
      </mesh>
      <mesh position={[0, 0.41, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[radius * 0.68, radius * 0.76, 48]} />
        <GlowMaterial color={lamp} />
      </mesh>
      <mesh position={[0, 0.4, 0]}>
        <sphereGeometry args={[radius * 0.66, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <Glass roughness={0.04} thickness={0.2} />
      </mesh>
      <Tag position={[0, 0, 0]} offset={[0, 1.6, 0]} tone={inCycle ? 'fault' : used > 0 ? 'ok' : undefined}>
        {id} <span style={{ color: '#94a3b8' }}>{instances - used} of {instances} free</span>
      </Tag>
    </group>
  );
}

function RagScene({ frame }: SceneProps<RagState>) {
  const s = frame.state;
  const dead = s.status === 'deadlock';
  const cycle = new Set(s.cycle);
  const cycleEdges = new Set(s.cycleEdges);
  const suspect = new Set(s.suspect);

  const pendingBy = (pid: string) => s.edges.some((e) => e.kind === 'request' && e.from === pid);
  const holdsBy = (pid: string) => s.edges.some((e) => e.kind === 'alloc' && e.to === pid);
  const held = new Map<string, number>();
  const ringNodes = s.cycle.map((id) => s.layout[id]).filter(Boolean) as Vec3[];

  return (
    <group>
      {dead && ringNodes.length > 1 && <InterlockRing nodes={ringNodes} />}
      {s.processes.map((id) => {
        const pos = s.layout[id]!;
        const stuck = cycle.has(id) || s.deadlocked.includes(id);
        const signal = stuck ? C.fault : pendingBy(id) ? C.wait : holdsBy(id) ? C.run : C.dim;
        const tone = stuck ? 'fault' : pendingBy(id) ? 'wait' : holdsBy(id) ? 'run' : undefined;
        return (
          <Core key={id} position={pos} sides={8} radius={0.66} height={0.55} signal={signal} tone={tone} label={id}
            sub={suspect.has(id) ? 'in a cycle' : pendingBy(id) ? 'blocked' : holdsBy(id) ? 'running' : 'idle'}
            ghost={!holdsBy(id) && !pendingBy(id)} labelOffset={[0, 2.05, 0]} />
        );
      })}
      {s.resources.map((r, j) => {
        const pos = s.layout[r.id]!;
        const holders = s.processes.flatMap((pid, i) => Array.from({ length: s.allocation[i]![j]! }, () => pid));
        const inCycle = cycle.has(r.id);
        const tokens = Array.from({ length: r.instances }, (_, k) => {
          const owner = holders[k];
          if (!owner) {
            const free = r.instances - holders.length;
            const f = k - holders.length;
            return { to: [pos[0] + (f - (free - 1) / 2) * 0.34, 0.6, pos[2]] as Vec3, color: M.steel as string, lit: false };
          }
          const at = s.layout[owner]!;
          const n = held.get(owner) ?? 0;
          held.set(owner, n + 1);
          return { to: [at[0] + (n % 2 ? 0.4 : -0.4) * Math.ceil(n / 2), 1.2, at[2]] as Vec3, color: cycle.has(owner) ? C.fault : C.ok, lit: true };
        });
        return (
          <group key={r.id}>
            <Socket position={pos} id={r.id} instances={r.instances} used={holders.length} inCycle={inCycle} />
            {tokens.map((t, k) => (
              <Move key={k} to={t.to} lambda={3}>
                <Orb color={t.color} lit={t.lit} />
              </Move>
            ))}
          </group>
        );
      })}
      {s.edges.map((e) => {
        const a = s.layout[e.from];
        const b = s.layout[e.to];
        if (!a || !b) return null;
        const inCycle = cycleEdges.has(e.id) || (dead && cycle.has(e.from) && cycle.has(e.to) && s.cycleEdges.length === 0);
        const color = inCycle ? C.fault : e.kind === 'alloc' ? C.ok : C.wait;
        return <Conduit key={e.id} from={a} to={b} kind={e.kind} color={color} frozen={inCycle} lift={0.4} arc={e.kind === 'alloc' ? 0.7 : 1.3} bend={e.kind === 'alloc' ? 0.35 : -0.35} trim={0.85} />;
      })}
      {dead && <Tag position={[0, 2.6, 0]} big tone="fault">Deadlock: circular wait</Tag>}
    </group>
  );
}
export const ragScene: SceneDef<RagState> = { Scene: RagScene, view: { iso: [0, 0.82, 0.57], target: [0, 0, 0.3], w: 14.5, d: 14, focusZoom: 0.94 } };

/* ------------------------------------------------------------------ */
/*  Shared rack scene for detection + banker                            */
/* ------------------------------------------------------------------ */
interface RackProps {
  names: string[];
  res: string[];
  allocation: number[][];
  /** Need (banker) or Request (detection): ghost bars. */
  pending: number[][];
  pendingLabel: string;
  work: number[];
  total: number[];
  finish: boolean[];
  current: number | null;
  currentOk: boolean | null;
  order: string[];
  deadlocked: string[];
  banner?: { text: string; tone: 'ok' | 'fault' | 'wait' | 'run' };
  requestRow?: number | null;
  requestVec?: number[] | null;
  workLabel: string;
  phase?: string;
}

const ROW = 1.75;
const rowZ = (i: number, n: number) => (i - (n - 1) / 2) * ROW;
const colX = (j: number) => -1.9 + j * 1.55;

function Rack(p: RackProps) {
  const n = p.names.length;
  const m = p.res.length;
  const maxV = Math.max(1, ...p.total);
  const hs = Math.min(0.16, 1.5 / maxV);
  const towerX = (j: number) => 5.6 + j * 1.5;
  return (
    <group>
      <Slab position={[-1.3, 0, 0]} size={[7.2, n * ROW + 0.9]} label={`Allocation (metal) and ${p.pendingLabel.toLowerCase()} (glass)`} />
      <Slab position={[7.2, 0, 0]} size={[5.0, 4.6]} edge={C.run} label={`${p.workLabel[0]}${p.workLabel.slice(1).toLowerCase()} vector`} tone="run" />
      {p.res.map((r, j) => (
        <Tag key={r} position={[colX(j), 0.12, rowZ(0, n) - 1.05]} ghost>{r}</Tag>
      ))}
      {p.names.map((id, i) => {
        const z = rowZ(i, n);
        const isCur = p.current === i;
        const fin = p.finish[i]!;
        const dead = p.deadlocked.includes(id);
        const signal = dead ? C.fault : isCur ? (p.currentOk ? C.ok : C.wait) : fin ? C.ok : C.dim;
        const seq = p.order.indexOf(id);
        return (
          <group key={id}>
            {isCur && (
              <mesh position={[-1.3, 0.115, z]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[7.0, ROW - 0.3]} />
                <GlowMaterial color={p.currentOk ? C.ok : C.wait} opacity={0.13} />
              </mesh>
            )}
            <Core position={[-4.1, 0.08, z]} sides={8} radius={0.52} height={0.46} signal={signal}
              tone={dead ? 'fault' : isCur ? (p.currentOk ? 'ok' : 'wait') : fin ? 'ok' : undefined}
              label={id} sub={seq >= 0 ? `#${seq + 1}` : dead ? '✗' : ''} ghost={!fin && !isCur && !dead} labelOffset={[0, 1.1, 0]} lift={isCur ? 0.2 : 0} />
            {Array.from({ length: m }, (_, j) => {
              const a = p.allocation[i]![j]!;
              const q = p.pending[i]![j]!;
              return (
                <group key={j}>
                  <Bar position={[colX(j) - 0.24, 0.1, z]} height={a * hs} width={0.36} color={C.ok} base={0.02} />
                  <Bar position={[colX(j) + 0.24, 0.1, z]} height={q * hs} width={0.36} color={C.wait} base={0.02} ghost />
                  {(a > 0 || q > 0) && <Tag position={[colX(j), 0.1, z]} offset={[0, 0.06, 0.66]} ghost>{a}|{q}</Tag>}
                </group>
              );
            })}
          </group>
        );
      })}
      {Array.from({ length: m }, (_, j) => (
        <group key={j}>
          <Bar position={[towerX(j), 0.1, 0]} height={(p.work[j] ?? 0) * hs * 2.2} width={0.8} color={C.run} />
          <Bar position={[towerX(j), 0.1, 0]} height={(p.total[j] ?? 0) * hs * 2.2} width={0.9} color="#7b8394" ghost />
          <Tag position={[towerX(j), 0.1, 1.6]} tone="run">{p.res[j]} = {p.work[j]}</Tag>
        </group>
      ))}
      <Tag position={[7.2, 0.1, -3.6]} ghost>glass column = total instances</Tag>
      {p.requestRow !== null && p.requestRow !== undefined && p.requestVec && (
        <>
          <Move to={[-7.6, 0.2, rowZ(p.requestRow, n)]} lambda={4}>
            <mesh position={[0, 0.2, 0]}>
              <boxGeometry args={[0.9, 0.4, 0.9]} />
              <Anodized signal={C.wait} intensity={0.45} />
            </mesh>
            <Tag position={[0, 0.8, 0]} tone="wait">request ({p.requestVec.join(', ')})</Tag>
          </Move>
          <Conduit from={[-7.6, 0, rowZ(p.requestRow, n)]} to={[-4.1, 0, rowZ(p.requestRow, n)]} kind="request" color={C.wait} lift={0.45} trim={0.5} />
        </>
      )}
      {p.banner && <Tag position={[0.8, 2.6, -n * ROW * 0.5 - 0.6]} big tone={p.banner.tone}>{p.banner.text}</Tag>}
    </group>
  );
}

function DetectionScene({ frame }: SceneProps<DetectionState>) {
  const s = frame.state;
  return (
    <Rack
      names={s.processes} res={s.resources} allocation={s.allocation} pending={s.request} pendingLabel="REQUEST"
      work={s.work} total={s.total} finish={s.finish} current={s.current} currentOk={s.currentOk} order={s.order}
      deadlocked={s.deadlocked} workLabel="WORK"
      banner={s.done ? (s.deadlocked.length ? { text: `Deadlocked: ${s.deadlocked.join(', ')}`, tone: 'fault' } : { text: `No deadlock: <${s.order.join(', ')}>`, tone: 'ok' }) : undefined}
    />
  );
}
export const detectionScene: SceneDef<DetectionState> = { Scene: DetectionScene, view: { iso: [0, 0.8, 0.6], target: [1.2, 0, 0.5], w: 17.4, d: 11 } };

function BankerScene({ frame }: SceneProps<BankerState>) {
  const s = frame.state;
  const unsafe = s.verdict === 'unsafe' || s.verdict === 'denied-unsafe';
  const banner =
    s.verdict === 'safe' ? { text: `Safe: <${s.safeSeq.join(', ')}>`, tone: 'ok' as const }
    : s.verdict === 'granted' ? { text: `Granted: <${s.safeSeq.join(', ')}>`, tone: 'ok' as const }
    : unsafe ? { text: 'Unsafe state: request denied', tone: 'fault' as const }
    : s.verdict === 'denied-exceeds' ? { text: 'Denied: exceeds maximum claim', tone: 'fault' as const }
    : s.verdict === 'denied-wait' ? { text: 'Must wait: not available', tone: 'wait' as const }
    : s.pretend ? { text: 'Pretend allocation (not granted yet)', tone: 'wait' as const } : undefined;
  return (
    <Rack
      names={s.processes} res={s.resources} allocation={s.allocation} pending={s.need} pendingLabel="NEED"
      work={s.phase === 'safety' || (s.phase === 'verdict' && s.safeSeq.length) ? s.work : s.available} total={s.total}
      finish={s.finish} current={s.current} currentOk={s.currentOk} order={s.safeSeq}
      deadlocked={unsafe ? s.processes.filter((_, i) => !s.finish[i]) : []} workLabel={s.phase === 'safety' ? 'WORK' : 'AVAILABLE'}
      banner={banner} requestRow={s.request && s.phase !== 'verdict' && s.phase !== 'safety' ? s.requestRow : null} requestVec={s.request?.vec ?? null}
    />
  );
}
export const bankerScene: SceneDef<BankerState> = { Scene: BankerScene, view: { iso: [0, 0.8, 0.6], target: [1.2, 0, 0.5], w: 17.4, d: 11 } };

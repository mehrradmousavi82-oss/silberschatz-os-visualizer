import { useMemo } from 'react';
import { Line } from '@react-three/drei';
import { C } from '@/theme';
import type { RagState } from '@/engine/rag';
import type { DetectionState } from '@/engine/detection';
import type { BankerState } from '@/engine/banker';
import { Bar, Beam, Core, GlowMaterial, HwBlock, Move, Slab, Tag } from './kit';
import type { SceneDef, SceneProps } from './types';
import type { Vec3 } from '@/engine/types';

/* ------------------------------------------------------------------ */
/*  Resource-allocation graph                                           */
/* ------------------------------------------------------------------ */
function RagScene({ frame }: SceneProps<RagState>) {
  const s = frame.state;
  const dead = s.status === 'deadlock';
  const cycle = new Set(s.cycle);
  const cycleEdges = new Set(s.cycleEdges);
  const suspect = new Set(s.suspect);
  const loop = useMemo(() => {
    if (!dead || s.cycle.length < 2) return null;
    const pts = s.cycle.map((id) => s.layout[id]).filter(Boolean).map((p) => [p![0], 0.06, p![2]] as Vec3);
    pts.push(pts[0]!);
    return pts;
  }, [dead, s.cycle, s.layout]);

  const pendingBy = (pid: string) => s.edges.some((e) => e.kind === 'request' && e.from === pid);
  const holdsBy = (pid: string) => s.edges.some((e) => e.kind === 'alloc' && e.to === pid);

  return (
    <group>
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.35, 2.4, 96]} />
        <GlowMaterial color="#2a3346" />
      </mesh>
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[5.0, 5.05, 96]} />
        <GlowMaterial color="#1f2736" />
      </mesh>
      {loop && <Line points={loop} color={C.fault} lineWidth={5} transparent opacity={0.45} />}
      {dead && (
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[2.4, 64]} />
          <GlowMaterial color={C.fault} opacity={0.07} />
        </mesh>
      )}
      {s.processes.map((id) => {
        const pos = s.layout[id]!;
        const inCycle = cycle.has(id);
        const signal = inCycle || s.deadlocked.includes(id) ? C.fault : pendingBy(id) ? C.wait : holdsBy(id) ? C.run : C.dim;
        const tone = inCycle || s.deadlocked.includes(id) ? 'fault' : pendingBy(id) ? 'wait' : holdsBy(id) ? 'run' : undefined;
        return (
          <Core key={id} position={pos} sides={8} radius={0.62} height={0.6} signal={signal} tone={tone} label={id}
            sub={suspect.has(id) ? 'cycle?' : pendingBy(id) ? 'blocked' : ''} ghost={!holdsBy(id) && !pendingBy(id)} labelOffset={[0, 1.3, 0]} />
        );
      })}
      {s.resources.map((r, j) => {
        const pos = s.layout[r.id]!;
        const used = s.allocation.reduce((a, row) => a + row[j]!, 0);
        const inCycle = cycle.has(r.id);
        const signal = inCycle ? C.fault : used > 0 ? C.ok : C.dim;
        return (
          <HwBlock key={r.id} position={pos} slots={r.instances} used={used} label={r.id} sub={`${used}/${r.instances}`}
            tone={inCycle ? 'fault' : used > 0 ? 'ok' : undefined} signal={signal} size={[Math.max(1.2, 0.55 * r.instances + 0.5), 0.6, 0.9]} />
        );
      })}
      {s.edges.map((e) => {
        const a = s.layout[e.from];
        const b = s.layout[e.to];
        if (!a || !b) return null;
        const inCycle = cycleEdges.has(e.id) || (dead && cycle.has(e.from) && cycle.has(e.to) && s.cycleEdges.length === 0);
        const color = inCycle ? C.fault : e.kind === 'alloc' ? C.ok : C.wait;
        return <Beam key={e.id} from={a} to={b} kind={e.kind} color={color} frozen={inCycle} lift={e.kind === 'alloc' ? 0.45 : 0.62} width={e.kind === 'alloc' ? 2.6 : 2.2} trim={e.kind === 'alloc' ? 0.85 : 0.75} />;
      })}
      {dead && <Tag position={[0, 2.8, 0]} big tone="fault">DEADLOCK · circular wait</Tag>}
    </group>
  );
}
export const ragScene: SceneDef<RagState> = { Scene: RagScene, view: { iso: [0, 0.82, 0.57], target: [0, 0, 0.2], w: 15, d: 13.5 } };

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
      <Slab position={[-1.3, 0, 0]} size={[7.2, n * ROW + 0.9]} label={`ALLOCATION (solid) · ${p.pendingLabel} (ghost)`} />
      <Slab position={[7.2, 0, 0]} size={[5.0, 4.6]} color="#0d1620" edge={C.run} label={`${p.workLabel} VECTOR`} tone="run" />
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
              label={id} sub={seq >= 0 ? `#${seq + 1}` : dead ? '✗' : ''} ghost={!fin && !isCur && !dead} labelOffset={[0, 0.95, 0]} lift={isCur ? 0.2 : 0} />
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
      <Tag position={[7.2, 0.1, -1.9]} ghost>ghost = total instances</Tag>
      {p.requestRow !== null && p.requestRow !== undefined && p.requestVec && (
        <>
          <Move to={[-7.6, 0.2, rowZ(p.requestRow, n)]} lambda={4}>
            <mesh position={[0, 0.2, 0]}>
              <boxGeometry args={[0.9, 0.4, 0.9]} />
              <meshStandardMaterial color="#2a1f0a" emissive={C.wait} emissiveIntensity={0.6} />
            </mesh>
            <Tag position={[0, 0.8, 0]} tone="wait">request ({p.requestVec.join(', ')})</Tag>
          </Move>
          <Beam from={[-7.6, 0, rowZ(p.requestRow, n)]} to={[-4.1, 0, rowZ(p.requestRow, n)]} kind="request" color={C.wait} lift={0.45} trim={0.5} />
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
      banner={s.done ? (s.deadlocked.length ? { text: `DEADLOCKED: ${s.deadlocked.join(', ')}`, tone: 'fault' } : { text: `NO DEADLOCK · <${s.order.join(', ')}>`, tone: 'ok' }) : undefined}
    />
  );
}
export const detectionScene: SceneDef<DetectionState> = { Scene: DetectionScene, view: { iso: [0, 0.8, 0.6], target: [1.2, 0, 0.5], w: 17.4, d: 11 } };

function BankerScene({ frame }: SceneProps<BankerState>) {
  const s = frame.state;
  const unsafe = s.verdict === 'unsafe' || s.verdict === 'denied-unsafe';
  const banner =
    s.verdict === 'safe' ? { text: `SAFE · <${s.safeSeq.join(', ')}>`, tone: 'ok' as const }
    : s.verdict === 'granted' ? { text: `GRANTED · <${s.safeSeq.join(', ')}>`, tone: 'ok' as const }
    : unsafe ? { text: 'UNSAFE STATE · request denied', tone: 'fault' as const }
    : s.verdict === 'denied-exceeds' ? { text: 'DENIED · exceeds max claim', tone: 'fault' as const }
    : s.verdict === 'denied-wait' ? { text: 'MUST WAIT · not available', tone: 'wait' as const }
    : s.pretend ? { text: 'HYPOTHETICAL STATE (pretend allocation)', tone: 'wait' as const } : undefined;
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

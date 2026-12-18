import { C } from '@/theme';
import type { BufferState, PhilosophersState, RaceState, SemState, ThreadStatus } from '@/engine/sync';
import { Beam, Core, GlassBox, GlowMaterial, HwBlock, LockGate, Move, Slab, Tag } from './kit';
import type { SceneDef, SceneProps } from './types';
import type { Vec3 } from '@/engine/types';

const thColor: Record<ThreadStatus, string> = { ready: C.ok, running: C.run, blocked: C.wait, done: '#56627a' };
const thTone = (s: ThreadStatus) => (s === 'ready' ? 'ok' : s === 'running' ? 'run' : s === 'blocked' ? 'wait' : undefined) as 'ok' | 'run' | 'wait' | undefined;

/* ------------------------------------------------------------------ */
/*  Race condition / mutex                                              */
/* ------------------------------------------------------------------ */
function RaceScene({ frame }: SceneProps<RaceState>) {
  const s = frame.state;
  const mutex = s.protection === 'mutex';
  const violated = s.inCS.length > 1;
  const chamberTone = violated ? C.fault : s.lostUpdate && s.finished ? C.fault : C.ok;
  const home = (t: 0 | 1): Vec3 => [-6.2, 0, t === 0 ? 3 : -3];
  const inside = (t: 0 | 1): Vec3 => [-1.1, 0, t === 0 ? 1.7 : -1.7];
  const posOf = (t: 0 | 1) => (s.inCS.includes(t) ? inside(t) : home(t));
  const counterTone = s.lostUpdate ? 'fault' : 'ok';
  const last = s.last;

  return (
    <group>
      <Slab position={[-6.2, 0, 0]} size={[3.4, 8.4]} label="THREADS" />
      <Slab position={[0.6, 0, 0]} size={[5.4, 6.4]} color="#0e1520" edge={chamberTone} label="SHARED MEMORY" />
      <GlassBox position={[0.6, 0, 0]} size={[5.0, 2.2, 6.0]} tone={chamberTone} opacity={violated ? 0.2 : 0.08} />
      <Tag position={[0.6, 2.7, 0]} tone={violated ? 'fault' : 'ok'}>CRITICAL SECTION{violated ? ' · 2 THREADS INSIDE' : ''}</Tag>

      {mutex ? (
        <group position={[-3.4, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <LockGate position={[0, 0, 0]} closed={s.gate === 'closed'} width={6} height={1.8} signal={s.gate === 'closed' ? C.wait : C.ok} />
        </group>
      ) : (
        <Tag position={[-3.4, 0.6, 0]} ghost>no lock · gate absent</Tag>
      )}
      {mutex && <Tag position={[-3.4, 2.1, 0]} tone={s.gate === 'closed' ? 'wait' : 'ok'}>lock: {s.lockHolder === null ? 'free' : `held by T${s.lockHolder}`}</Tag>}

      {/* shared counter */}
      <mesh position={[1.7, 0.45, 0]} castShadow>
        <boxGeometry args={[1.5, 0.9, 1.5]} />
        <meshStandardMaterial color="#161b26" metalness={0.8} roughness={0.35} emissive={s.lostUpdate ? C.fault : C.run} emissiveIntensity={0.18} />
      </mesh>
      <Tag position={[1.7, 1.1, 0]} big tone={counterTone}>counter = {s.counter}</Tag>
      <Tag position={[1.7, 0.3, 1.3]} ghost>expected {s.expected}</Tag>

      {([0, 1] as const).map((t) => (
        <group key={t}>
          <Core
            position={posOf(t)} sides={t === 0 ? 8 : 6} radius={0.62} height={0.55}
            signal={thColor[s.status[t]]} tone={thTone(s.status[t])} label={`T${t}`}
            sub={s.status[t] === 'blocked' ? 'blocked' : s.reg[t] !== null ? `reg=${s.reg[t]}` : ''} lift={s.status[t] === 'running' ? 0.12 : 0}
          />
        </group>
      ))}
      {last && s.mem === 'load' && <Beam from={[1.7, 0, 0]} to={posOf(last.thread)} kind="alloc" color={C.run} lift={0.6} />}
      {last && s.mem === 'store' && <Beam from={posOf(last.thread)} to={[1.7, 0, 0]} kind="alloc" color={s.lostUpdate ? C.fault : C.ok} lift={0.6} />}
    </group>
  );
}
export const raceScene: SceneDef<RaceState> = { Scene: RaceScene, view: { iso: [0, 0.78, 0.62], target: [-1.5, 0, 0], w: 14, d: 9 } };

/* ------------------------------------------------------------------ */
/*  Semaphores                                                          */
/* ------------------------------------------------------------------ */
function SemScene({ frame }: SceneProps<SemState>) {
  const s = frame.state;
  const idle = s.procs.filter((p) => p.state === 'idle');
  const pos = (id: string): Vec3 => {
    const p = s.procs.find((x) => x.id === id)!;
    if (p.state === 'idle') return [-11, 0, (idle.indexOf(p) - (idle.length - 1) / 2) * 1.3];
    if (p.state === 'blocked') return [-4.7 - s.waiters.indexOf(id) * 1.15, 0, 0];
    if (p.state === 'critical') { const k = s.holders.indexOf(id); return [-0.4 + (k % 3) * 1.45, 0.02, -0.8 + Math.floor(k / 3) * 1.6]; }
    const k = s.done.indexOf(id);
    return [6.4 + (k % 3) * 1.2, 0, -1 + Math.floor(k / 3) * 1.25];
  };
  const full = s.holders.length >= s.initial;
  return (
    <group>
      <Slab position={[-11, 0, 0]} size={[2, 6]} label="NOT YET ARRIVED" />
      <Slab position={[-7.2, 0, 0]} size={[5.6, 1.5]} color="#17130c" edge="#5d4414" label="WAITING LIST (S < 0)" tone="wait" />
      <Slab position={[1.6, 0, 0]} size={[5.2, 4.2]} color="#0e1520" edge={full ? C.wait : C.ok} label="CRITICAL RESOURCE" />
      <GlassBox position={[1.6, 0, 0]} size={[5, 1.9, 4]} tone={full ? C.wait : C.ok} opacity={0.08} />
      <group position={[-1.0, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <LockGate position={[0, 0, 0]} closed={full} width={4} height={1.7} signal={C.wait} />
      </group>
      <Slab position={[7.7, 0, 0]} size={[4.6, 3.6]} color="#0d1115" label="DONE" />
      <HwBlock
        position={[1.6, 0, -4.2]} slots={s.initial} used={Math.max(0, Math.min(s.initial, s.initial - Math.max(0, s.value)))}
        size={[Math.max(2.2, s.initial * 0.62), 0.7, 1.1]} label={`S.value = ${s.value}`} tone={s.value < 0 ? 'wait' : s.value === 0 ? 'fault' : 'ok'}
        signal={s.value < 0 ? C.wait : s.value === 0 ? C.fault : C.ok} sub={s.kind}
      />
      {s.procs.map((p, i) => (
        <Core
          key={p.id} position={pos(p.id)} sides={[8, 6, 5, 7, 4, 3, 9, 10][i % 8]} radius={0.5} height={0.46}
          signal={p.state === 'idle' ? C.dim : p.state === 'blocked' ? C.wait : p.state === 'critical' ? C.run : '#56627a'}
          tone={p.state === 'blocked' ? 'wait' : p.state === 'critical' ? 'run' : undefined}
          ghost={p.state === 'idle'} label={p.id} sub={p.state === 'blocked' ? 'asleep' : p.state === 'critical' ? 'in CS' : p.state === 'done' ? '✓' : `@${p.arrival}`}
          lift={p.state === 'critical' ? 0.25 : 0}
        />
      ))}
    </group>
  );
}
export const semScene: SceneDef<SemState> = { Scene: SemScene, view: { iso: [0, 0.78, 0.62], target: [-2, 0, -0.8], w: 21, d: 10.5 } };

/* ------------------------------------------------------------------ */
/*  Bounded buffer                                                      */
/* ------------------------------------------------------------------ */
function BufferScene({ frame }: SceneProps<BufferState>) {
  const s = frame.state;
  const n = s.size;
  const R = 3.3;
  const ang = (i: number) => -Math.PI / 2 + (i / n) * Math.PI * 2;
  const slotPos = (i: number): Vec3 => [Math.cos(ang(i)) * R, 0, Math.sin(ang(i)) * R];
  const prodPos: Vec3 = [-8.2, 0, 0];
  const consPos: Vec3 = [8.2, 0, 0];
  const prodColor = thColor[s.producer.status];
  const consColor = thColor[s.consumer.status];
  return (
    <group>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[R - 0.9, R + 0.9, 64]} />
        <meshStandardMaterial color="#0f131b" metalness={0.5} roughness={0.7} />
      </mesh>
      <Tag position={[0, 0.1, 0]} ghost>RING BUFFER · n = {n}</Tag>
      <Tag position={[0, 0.1, 0.9]} ghost>{s.produced} produced · {s.consumed} consumed</Tag>
      {Array.from({ length: n }, (_, i) => {
        const p = slotPos(i);
        const item = s.slots[i];
        const flash = s.flash?.slot === i;
        return (
          <group key={i} position={p}>
            <mesh position={[0, 0.1, 0]}>
              <boxGeometry args={[1.05, 0.2, 1.05]} />
              <meshStandardMaterial color="#171c28" metalness={0.7} roughness={0.4} emissive={flash ? (s.flash?.kind === 'add' ? C.ok : C.wait) : '#000'} emissiveIntensity={flash ? 0.6 : 0} />
            </mesh>
            {item !== null && item !== undefined && (
              <Move to={[0, 0.58, 0]} lambda={8}>
                <mesh castShadow>
                  <boxGeometry args={[0.72, 0.72, 0.72]} />
                  <meshStandardMaterial color="#12241f" metalness={0.5} roughness={0.35} emissive={C.ok} emissiveIntensity={0.45} />
                </mesh>
                <Tag position={[0, 0.7, 0]} tone="ok">#{item}</Tag>
              </Move>
            )}
            <Tag position={[0, 0, 0]} offset={[0, 0.02, 0.78]} ghost>{i}</Tag>
          </group>
        );
      })}
      {/* in / out pointers */}
      <Move to={[Math.cos(ang(s.inPtr)) * (R + 1.55), 0.55, Math.sin(ang(s.inPtr)) * (R + 1.55)]} lambda={5}>
        <mesh rotation={[0, 0, 0]}>
          <octahedronGeometry args={[0.26]} />
          <GlowMaterial color={C.run} />
        </mesh>
        <Tag position={[0, 0.6, 0]} tone="run">in = {s.inPtr}</Tag>
      </Move>
      <Move to={[Math.cos(ang(s.outPtr)) * (R - 1.55), 0.55, Math.sin(ang(s.outPtr)) * (R - 1.55)]} lambda={5}>
        <mesh>
          <octahedronGeometry args={[0.26]} />
          <GlowMaterial color={C.wait} />
        </mesh>
        <Tag position={[0, 0.6, 0]} tone="wait">out = {s.outPtr}</Tag>
      </Move>
      <Core position={prodPos} sides={8} radius={0.7} height={0.6} signal={prodColor} tone={thTone(s.producer.status)} label="Producer" sub={s.producer.status === 'blocked' ? `blocked · ${s.producer.waitingOn}` : s.producer.status} />
      <Core position={consPos} sides={6} radius={0.7} height={0.6} signal={consColor} tone={thTone(s.consumer.status)} label="Consumer" sub={s.consumer.status === 'blocked' ? `blocked · ${s.consumer.waitingOn}` : s.consumer.status} />
      {s.flash?.kind === 'add' && <Beam from={prodPos} to={slotPos(s.flash.slot)} kind="alloc" color={C.ok} lift={0.7} />}
      {s.flash?.kind === 'remove' && <Beam from={slotPos(s.flash.slot)} to={consPos} kind="alloc" color={C.wait} lift={0.7} />}
      {/* semaphores */}
      <HwBlock position={[-3.2, 0, 6]} slots={n} used={Math.max(0, s.empty)} size={[2.6, 0.6, 0.9]} label={`empty = ${s.empty}`} tone={s.empty <= 0 ? 'fault' : 'ok'} signal={s.empty <= 0 ? C.fault : C.ok} />
      <HwBlock position={[0.2, 0, 6]} slots={n} used={Math.max(0, s.full)} size={[2.6, 0.6, 0.9]} label={`full = ${s.full}`} tone={s.full <= 0 ? 'wait' : 'run'} signal={s.full <= 0 ? C.wait : C.run} />
      <HwBlock position={[3.4, 0, 6]} slots={1} used={Math.max(0, s.mutex)} size={[1.3, 0.6, 0.9]} label={`mutex = ${s.mutex}`} tone={s.mutex <= 0 ? 'fault' : 'ok'} signal={s.mutex <= 0 ? C.fault : C.ok} waiting={s.queues.mutex.length} />
    </group>
  );
}
export const bufferScene: SceneDef<BufferState> = { Scene: BufferScene, view: { iso: [0, 0.78, 0.62], target: [0, 0, 1.0], w: 20, d: 13.5 } };

/* ------------------------------------------------------------------ */
/*  Dining philosophers                                                 */
/* ------------------------------------------------------------------ */
function PhilScene({ frame }: SceneProps<PhilosophersState>) {
  const s = frame.state;
  const n = s.n;
  const th = (i: number) => -Math.PI / 2 + (i / n) * Math.PI * 2;
  const R_P = 4.9;
  const philPos = (i: number): Vec3 => [Math.cos(th(i)) * R_P, 0, Math.sin(th(i)) * R_P];
  const chopHome = (k: number): { p: Vec3; a: number } => {
    const a = th(k) - Math.PI / n;
    return { p: [Math.cos(a) * 3.0, 0.2, Math.sin(a) * 3.0], a };
  };
  const chopHeld = (k: number, owner: number): { p: Vec3; a: number } => {
    const left = k === owner;
    const a = th(owner) + (left ? -0.2 : 0.2);
    return { p: [Math.cos(a) * 3.55, 0.3, Math.sin(a) * 3.55], a };
  };
  const dead = s.deadlock;
  const stateColor = (st: string) => (dead && st === 'blocked' ? C.fault : st === 'eating' ? C.run : st === 'blocked' ? C.wait : st === 'hungry' ? C.ok : st === 'done' ? '#56627a' : C.dim);
  const edgeIds = new Set(s.cycleEdges);
  return (
    <group>
      <mesh position={[0, 0.08, 0]}>
        <cylinderGeometry args={[3.7, 3.8, 0.16, 64]} />
        <meshStandardMaterial color="#10141d" metalness={0.6} roughness={0.55} />
      </mesh>
      {/* central glass critical-section chamber with lock gate */}
      <GlassBox position={[0, 0.16, 0]} size={[2.3, 1.3, 2.3]} tone={dead ? C.fault : C.ok} opacity={dead ? 0.16 : 0.09} />
      <LockGate position={[0, 0.16, 1.2]} closed={dead} width={2.3} height={1.3} signal={C.fault} />
      <Tag position={[0, 1.9, 0]} tone={dead ? 'fault' : s.eating ? 'run' : 'ok'}>{dead ? 'DEADLOCK · gate sealed' : `${s.eating} eating`}</Tag>
      {s.phil.map((p, i) => {
        const a = th(i);
        return (
          <mesh key={`lamp${i}`} position={[Math.cos(a) * 0.75, 0.3, Math.sin(a) * 0.75]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.15, 20]} />
            <GlowMaterial color={stateColor(p.state)} />
          </mesh>
        );
      })}
      {s.phil.map((p, i) => (
        <Core
          key={p.id} position={philPos(i)} sides={8} radius={0.62} height={0.55}
          signal={stateColor(p.state)} tone={dead && p.state === 'blocked' ? 'fault' : p.state === 'eating' ? 'run' : p.state === 'blocked' ? 'wait' : p.state === 'hungry' ? 'ok' : undefined}
          label={p.id} sub={p.state} lift={p.state === 'eating' ? 0.15 : 0} labelOffset={[0, 1.2, 0]}
        />
      ))}
      {s.chop.map((c, k) => {
        const g = c.owner === null ? chopHome(k) : chopHeld(k, c.owner);
        const inCycle = s.cycle.includes(`C${k}`);
        const col = inCycle ? C.fault : c.owner === null ? '#aab1c0' : C.ok;
        return (
          <Move key={c.id} to={g.p} lambda={5} rotY={-g.a}>
            <mesh>
              <boxGeometry args={[1.5, 0.07, 0.07]} />
              <meshStandardMaterial color="#20283a" emissive={col} emissiveIntensity={c.owner === null ? 0.12 : 0.9} metalness={0.6} roughness={0.3} />
            </mesh>
            <Tag position={[0, 0.32, 0]} tone={inCycle ? 'fault' : c.owner === null ? undefined : 'ok'} ghost={c.owner === null}>{c.id}</Tag>
          </Move>
        );
      })}
      {s.phil.filter((p) => p.wants !== null).map((p) => {
        const i = Number(p.id.slice(1));
        const w = p.wants!;
        const owner = s.chop[w]!.owner;
        const g = owner === null ? chopHome(w) : chopHeld(w, owner);
        const inCycle = edgeIds.has(`req-P${i}-C${w}`);
        return <Beam key={p.id} from={philPos(i)} to={g.p} kind="request" color={inCycle ? C.fault : C.wait} frozen={dead} lift={0.45} trim={0.8} />;
      })}
    </group>
  );
}
export const philScene: SceneDef<PhilosophersState> = { Scene: PhilScene, view: { iso: [0, 0.8, 0.6], target: [0, 0, 0], w: 13.5, d: 13.5 } };

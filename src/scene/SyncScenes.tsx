import { C } from '@/theme';
import type { BufferState, PhilosophersState, RaceState, SemState, ThreadStatus } from '@/engine/sync';
import { RoundedBox } from '@react-three/drei';
import { Anodized, Conduit, Core, GlassBox, GlowMaterial, HwBlock, LockGate, M, Move, Orb, Rail, Slab, Tag } from './kit';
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
  const vaultTone = violated || (s.lostUpdate && s.finished) ? C.fault : s.inCS.length ? C.run : C.ok;
  const lane = (t: 0 | 1) => (t === 0 ? 1.75 : -1.75);
  // Threads physically travel their track: parked, approaching, held at the gate, or inside the vault.
  const posOf = (t: 0 | 1): Vec3 => {
    if (s.inCS.includes(t)) return [-0.7, 0, lane(t)];
    if (s.status[t] === 'blocked') return [-4.2, 0, lane(t)];
    if (s.status[t] === 'running') return [-4.9, 0, lane(t)];
    return [-6.9, 0, lane(t)];
  };
  const last = s.last;

  return (
    <group>
      {([0, 1] as const).map((t) => (
        <group key={t}>
          <Rail from={[-7.9, 0.02, lane(t) - 0.48]} to={[0.2, 0.02, lane(t) - 0.48]} width={2} />
          <Rail from={[-7.9, 0.02, lane(t) + 0.48]} to={[0.2, 0.02, lane(t) + 0.48]} width={2} />
          {Array.from({ length: 14 }, (_, i) => (
            <mesh key={i} position={[-7.7 + i * 0.58, 0.012, lane(t)]}>
              <boxGeometry args={[0.07, 0.02, 0.92]} />
              <Anodized color={M.anodizedDark} />
            </mesh>
          ))}
        </group>
      ))}

      <Slab position={[0.6, 0, 0]} size={[5.6, 6.6]} edge={vaultTone} label="Shared memory" />
      <GlassBox position={[0.6, 0.08, 0]} size={[5.2, 2.1, 6.2]} tone={vaultTone} frost={0.04} />
      <Tag position={[0.6, 0, -3.3]} offset={[0, 2.8, 0]} tone={violated ? 'fault' : s.inCS.length ? 'run' : 'ok'}>
        Critical section{violated ? ': 2 threads inside' : ''}
      </Tag>

      {mutex ? (
        <group position={[-2.6, 0.08, 0]} rotation={[0, Math.PI / 2, 0]}>
          <LockGate position={[0, 0, 0]} closed={s.gate === 'closed'} width={5.4} height={1.7} signal={s.gate === 'closed' ? C.wait : C.ok} />
        </group>
      ) : (
        <Tag position={[-2.6, 0, 0]} offset={[0, 0.3, 0]} ghost>no lock, no gate</Tag>
      )}
      {mutex && (
        <Tag position={[-2.6, 0, -2.9]} offset={[0, 2.3, 0]} tone={s.gate === 'closed' ? 'wait' : 'ok'}>
          Lock: {s.lockHolder === null ? 'free' : `held by T${s.lockHolder}`}
        </Tag>
      )}

      {/* shared counter */}
      <RoundedBox args={[1.5, 0.8, 1.5]} radius={0.12} smoothness={4} position={[1.7, 0.5, 0]} castShadow>
        <Anodized color={M.anodizedDark} />
      </RoundedBox>
      <mesh position={[1.7, 0.905, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.34, 0.44, 40]} />
        <GlowMaterial color={s.lostUpdate ? C.fault : C.run} />
      </mesh>
      <Tag position={[1.7, 1.0, 0]} offset={[0, 0.7, 0]} big tone={s.lostUpdate ? 'fault' : 'ok'}>counter = {s.counter}</Tag>
      <Tag position={[1.7, 0.1, 1.45]} ghost>expected {s.expected}</Tag>

      {([0, 1] as const).map((t) => (
        <Core
          key={t} position={posOf(t)} sides={t === 0 ? 8 : 6} radius={0.6} height={0.5}
          signal={thColor[s.status[t]]} tone={thTone(s.status[t])} label={`T${t}`}
          sub={s.status[t] === 'blocked' ? 'blocked' : s.reg[t] !== null ? `register ${s.reg[t]}` : ''} lambda={2.6}
        />
      ))}
      {last && s.mem === 'load' && <Conduit from={[1.7, 0, 0]} to={posOf(last.thread)} kind="alloc" color={C.run} lift={0.75} />}
      {last && s.mem === 'store' && <Conduit from={posOf(last.thread)} to={[1.7, 0, 0]} kind="alloc" color={s.lostUpdate ? C.fault : C.ok} lift={0.75} />}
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
      <Slab position={[-11, 0, 0]} size={[2, 6]} label="Not yet arrived" />
      <Slab position={[-7.2, 0, 0]} size={[5.6, 1.5]} edge={s.waiters.length ? C.wait : undefined} label="Waiting list" tone="wait" />
      <Slab position={[1.6, 0, 0]} size={[5.2, 4.2]} edge={full ? C.wait : C.ok} label="Critical resource" />
      <GlassBox position={[1.6, 0.08, 0]} size={[5, 1.9, 4]} tone={full ? C.wait : C.ok} frost={0.14} />
      <group position={[-1.0, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <LockGate position={[0, 0, 0]} closed={full} width={4} height={1.7} signal={C.wait} />
      </group>
      <Slab position={[7.7, 0, 0]} size={[4.6, 3.6]} label="Done" />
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
        <meshPhysicalMaterial color={M.plate} metalness={0.7} roughness={0.5} clearcoat={0.3} />
      </mesh>
      <Tag position={[0, 0.1, 0]} ghost>Ring buffer, n = {n}</Tag>
      <Tag position={[0, 0.1, 0.9]} ghost>{s.produced} produced · {s.consumed} consumed</Tag>
      {Array.from({ length: n }, (_, i) => {
        const p = slotPos(i);
        const item = s.slots[i];
        const flash = s.flash?.slot === i;
        return (
          <group key={i} position={p}>
            <RoundedBox args={[1.05, 0.2, 1.05]} radius={0.06} smoothness={3} position={[0, 0.1, 0]}>
              <Anodized signal={flash ? (s.flash?.kind === 'add' ? C.ok : C.wait) : undefined} intensity={0.5} />
            </RoundedBox>
            {item !== null && item !== undefined && (
              <Move to={[0, 0.6, 0]} lambda={8}>
                <Orb color={C.ok} r={0.24} />
                <Tag position={[0, 0.55, 0]} tone="ok">#{item}</Tag>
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
      {s.flash?.kind === 'add' && <Conduit from={prodPos} to={slotPos(s.flash.slot)} kind="alloc" color={C.ok} lift={0.7} arc={1.4} />}
      {s.flash?.kind === 'remove' && <Conduit from={slotPos(s.flash.slot)} to={consPos} kind="alloc" color={C.wait} lift={0.7} arc={1.4} />}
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
        <meshPhysicalMaterial color={M.plate} metalness={0.75} roughness={0.4} clearcoat={0.6} />
      </mesh>
      {/* central glass critical-section chamber with lock gate */}
      <GlassBox position={[0, 0.16, 0]} size={[2.3, 1.3, 2.3]} tone={dead ? C.fault : C.ok} frost={0.12} />
      <LockGate position={[0, 0.16, 1.2]} closed={dead} width={2.3} height={1.3} signal={C.fault} />
      <Tag position={[0, 1.9, 0]} tone={dead ? 'fault' : s.eating ? 'run' : 'ok'}>{dead ? 'Deadlock: gate sealed' : `${s.eating} eating`}</Tag>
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
              <Anodized color={M.steel} roughness={0.22} />
            </mesh>
            <mesh position={[0, 0.045, 0]}>
              <boxGeometry args={[1.1, 0.02, 0.025]} />
              <GlowMaterial color={c.owner === null && !inCycle ? M.hairline : col} />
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
        return <Conduit key={p.id} from={philPos(i)} to={g.p} kind="request" color={inCycle ? C.fault : C.wait} frozen={dead} lift={0.45} arc={0.6} trim={0.8} />;
      })}
    </group>
  );
}
export const philScene: SceneDef<PhilosophersState> = { Scene: PhilScene, view: { iso: [0, 0.8, 0.6], target: [0, 0, 0], w: 13.5, d: 13.5 } };

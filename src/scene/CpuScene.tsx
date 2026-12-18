import { C } from '@/theme';
import type { CpuState, ProcState } from '@/engine/cpu';
import { Conduit, Core, GlassBox, M, Rail, Slab, Tag } from './kit';
import type { SceneDef, SceneProps } from './types';

const SIDES = [8, 6, 5, 4, 7, 3, 9, 10];
const stateColor: Record<ProcState, string> = {
  new: C.dim, ready: C.ok, running: C.run, waiting: C.wait, done: '#56627a',
};
const stateTone: Record<ProcState, 'run' | 'wait' | 'ok' | undefined> = {
  new: undefined, ready: 'ok', running: 'run', waiting: 'wait', done: undefined,
};

export const CPU_X = 1.6;

function CpuScene({ frame, frames, index }: SceneProps<CpuState>) {
  const s = frame.state;
  // the dispatch conduit lights only on the step where the scheduler hands over the CPU
  const dispatched = s.running !== null && frames[index - 1]?.state.running !== s.running;
  const newOnes = s.procs.filter((p) => p.state === 'new').sort((a, b) => a.arrival - b.arrival || a.id.localeCompare(b.id));
  const doneOnes = s.procs.filter((p) => p.state === 'done').sort((a, b) => (a.finish ?? 0) - (b.finish ?? 0) || a.id.localeCompare(b.id));
  const total = s.procs.length;
  const qGap = Math.min(1.25, 5.6 / Math.max(1, s.readyQueue.length));

  const pos = (id: string): [number, number, number] => {
    const p = s.procs.find((x) => x.id === id)!;
    switch (p.state) {
      case 'new': {
        const k = newOnes.indexOf(p);
        return [-9.4, 0, (k - (newOnes.length - 1) / 2) * 1.25];
      }
      case 'ready':
        return [-2.4 - s.readyQueue.indexOf(id) * qGap, 0, 0];
      case 'running':
        return [CPU_X, 0.02, 0];
      case 'waiting':
        return [CPU_X + (s.ioQueue.indexOf(id) - (s.ioQueue.length - 1) / 2) * 1.2, 0, -4.6];
      case 'done': {
        const k = doneOnes.indexOf(p);
        return [CPU_X - 2.3 + (k % 5) * 1.15, 0, 4.1 + Math.floor(k / 5) * 1.2];
      }
    }
  };

  const running = s.running ? s.procs.find((p) => p.id === s.running) : null;
  return (
    <group>
      <Slab position={[-9.4, 0, 0]} size={[2.1, Math.max(4.4, total * 1.3)]} label="Arrival" />
      <Slab position={[-5.3, 0, 0]} size={[6.6, 1.5]} label="Ready queue" tone="ok" />
      <Rail from={[-8.2, 0.1, 0.55]} to={[-1.9, 0.1, 0.55]} />
      <Rail from={[-8.2, 0.1, -0.55]} to={[-1.9, 0.1, -0.55]} />
      <Slab position={[CPU_X, 0, 0]} size={[3.3, 3.3]} edge={running ? C.run : undefined} label="CPU" tone={running ? 'run' : undefined} />
      <GlassBox position={[CPU_X, 0.08, 0]} size={[2.9, 1.5, 2.9]} tone={running ? C.run : M.hairline} frost={0.16} />
      <Slab position={[CPU_X, 0, -4.6]} size={[4.6, 1.7]} edge={s.ioQueue.length ? C.wait : undefined} label="I/O wait" tone="wait" labelAt="back" />
      <Slab position={[CPU_X, 0, 4.7]} size={[6.2, 2.8]} label="Terminated" />
      {dispatched && <Conduit from={[-2.0, 0, 0]} to={[CPU_X, 0, 0]} kind="alloc" color={C.run} lift={0.3} arc={0.5} trim={0.2} />}
      {s.ioQueue.length > 0 && <Conduit from={[CPU_X, 0, 0]} to={[CPU_X, 0, -4.6]} kind="request" color={C.wait} lift={0.35} arc={2.1} trim={0.6} />}
      <Tag position={[CPU_X, 0, 0]} offset={[0, 2.35, 0]} ghost>t = {frame.clockTick}{s.quantumLeft !== null && running ? ` · quantum ${s.quantumLeft}/${s.quantum}` : ''}</Tag>
      {s.procs.map((p, i) => (
        <Core
          key={p.id}
          position={pos(p.id)}
          sides={SIDES[i % SIDES.length]}
          signal={stateColor[p.state]}
          tone={stateTone[p.state]}
          fraction={p.state === 'done' ? 1 : p.remaining / p.burst}
          ghost={p.state === 'new'}
          radius={0.5}
          height={0.46}
          label={p.id}
          sub={p.state === 'done' ? '✓' : p.state === 'new' ? `@${p.arrival}` : `r${p.remaining}`}
          lift={p.state === 'running' ? 0.28 : 0}
          lambda={3.2}
        />
      ))}
    </group>
  );
}

export const cpuScene: SceneDef<CpuState> = {
  Scene: CpuScene,
  view: { iso: [0, 0.78, 0.62], target: [-3.2, 0, 0.4], w: 18.2, d: 13 },
};

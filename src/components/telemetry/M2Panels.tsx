import { Chips, CodeListing, Matrix, Row, type EditorProps, type PanelProps } from './common';
import { Section, Segmented, Slider } from '../ui';
import type { BufferParams, BufferState, PhilParams, PhilosophersState, RaceParams, RaceState, SemParams, SemState } from '@/engine/sync';
import { C } from '@/theme';

/* ------------------------------ race ------------------------------ */
export function RacePanel({ frame, params, setParams, presentation }: PanelProps<RaceState, RaceParams>) {
  const s = frame.state;
  const off = s.protection === 'mutex' ? 1 : 0;
  return (
    <>
      {!presentation && (
        <Section title="Protection">
          <Segmented label="Protection" value={params.protection} onChange={(v) => setParams({ protection: v }, { jumpToEnd: false })} options={[{ value: 'none', label: 'Unprotected (race)' }, { value: 'mutex', label: 'Mutex lock' }]} />
        </Section>
      )}
      <Section title="Shared state">
        <div className="grid grid-cols-3 gap-2">
          {[{ l: 'counter', v: s.counter, t: s.lostUpdate ? C.fault : C.run }, { l: 'expected', v: s.expected, t: C.ok }, { l: 'lock', v: s.protection === 'mutex' ? (s.lockHolder === null ? 'free' : `T${s.lockHolder}`) : 'none', t: s.lockHolder === null ? C.ok : C.wait }].map((c) => (
            <div key={c.l} className="rounded-lg border border-line bg-black/25 px-2.5 py-1.5">
              <div className="text-[10.5px] text-ink-3">{c.l}</div>
              <div className="num text-[22px] font-semibold leading-tight" style={{ color: c.t }}>{c.v}</div>
            </div>
          ))}
        </div>
        {s.lostUpdate && <p className="mt-2 rounded-md border border-fault/40 bg-fault/10 px-2.5 py-1.5 text-[12px] text-[#ffd0d8]">Lost update detected: counter ≠ expected value.</p>}
      </Section>
      <Section title="Machine instructions">
        <div className="grid grid-cols-2 gap-2">
          {([0, 1] as const).map((t) => (
            <CodeListing key={t} title={`T${t}  ·  ${s.status[t]}`} lines={s.code[t]} active={s.status[t] === 'done' ? null : s.pc[t]} done={s.pc[t]} tone={s.status[t] === 'blocked' ? 'wait' : 'run'} />
          ))}
        </div>
        <div className="mt-2">
          <Matrix labelHeader="Thread" cols={['pc', 'register', 'state', 'in CS']}
            rows={([0, 1] as const).map((t) => ({ label: `T${t}`, cells: [s.pc[t] - off < 0 ? 'acq' : s.pc[t], s.reg[t] ?? '-', s.status[t], s.inCS.includes(t) ? 'yes' : '-'], tone: s.inCS.includes(t) ? (s.inCS.length > 1 ? 'fault' : 'ok') : undefined }))} />
        </div>
        <div className="mt-1.5"><Row label="Lock queue"><Chips items={s.lockWaiters.map((w) => `T${w}`)} tone="wait" /></Row></div>
      </Section>
    </>
  );
}
export function RaceEditor({ params, setParams }: EditorProps<RaceParams>) {
  return (
    <div className="grid max-w-md gap-3">
      <Segmented label="Protection" value={params.protection} onChange={(v) => setParams({ protection: v })} options={[{ value: 'none', label: 'Unprotected (race)' }, { value: 'mutex', label: 'Mutex lock' }]} />
      <Slider label="Initial counter value" value={params.initial} min={0} max={20} onChange={(v) => setParams({ initial: v })} />
    </div>
  );
}

/* --------------------------- semaphores --------------------------- */
export function SemPanel({ frame, frames, index, params, setParams, presentation }: PanelProps<SemState, SemParams>) {
  const s = frame.state;
  const log = frames.slice(1, index + 1).filter((f: any) => f.state.op).slice(-6).reverse();
  return (
    <>
      {!presentation && (
        <Section title="Semaphore setup">
          <div className="space-y-2">
            <Segmented label="Semaphore kind" value={params.kind} onChange={(v) => setParams({ kind: v, initial: v === 'binary' ? 1 : Math.max(2, params.initial) })} options={[{ value: 'binary', label: 'Binary (S=1)' }, { value: 'counting', label: 'Counting' }]} size="sm" />
            <div className="grid grid-cols-3 gap-3">
              <Slider label="Instances" value={params.kind === 'binary' ? 1 : params.initial} min={1} max={5} onChange={(v) => setParams({ initial: v })} />
              <Slider label="Processes" value={params.procs} min={2} max={8} onChange={(v) => setParams({ procs: v })} />
              <Slider label="Hold ticks" value={params.hold} min={1} max={6} onChange={(v) => setParams({ hold: v })} />
            </div>
          </div>
        </Section>
      )}
      <Section title="Semaphore S">
        <div className="flex items-end gap-4">
          <div>
            <div className="text-[10.5px] text-ink-3">S.value</div>
            <div className="num text-[34px] font-semibold leading-none" style={{ color: s.value < 0 ? C.wait : s.value === 0 ? C.fault : C.ok }}>{s.value}</div>
          </div>
          <div className="min-w-0 flex-1 space-y-0.5 text-[12px]">
            <Row label="Inside (holders)"><Chips items={s.holders} tone="run" /></Row>
            <Row label="Waiting list"><Chips items={s.waiters} tone="wait" /></Row>
          </div>
        </div>
        <pre className="mono mt-2 whitespace-pre-wrap break-words rounded-md border border-line bg-black/30 px-2.5 py-1.5 text-[11.5px] leading-[1.5] text-ink-2">{`wait(S):   S.value--; if (S.value < 0) { add P to list; block(); }
signal(S): S.value++; if (S.value <= 0) { remove P from list; wakeup(P); }`}</pre>
      </Section>
      <Section title="Processes">
        <Matrix labelHeader="PID" cols={['Arrives', 'State']} rows={s.procs.map((p) => ({ label: p.id, cells: [p.arrival, p.state], tone: p.state === 'blocked' ? 'wait' : p.state === 'critical' ? 'run' : p.state === 'done' ? 'ok' : undefined, dim: p.state === 'idle' }))} />
      </Section>
      <Section title="Operation log">
        <ol className="space-y-0.5 text-[12px]">
          {log.length === 0 && <li className="text-ink-3">No operations yet. Press play or step forward.</li>}
          {log.map((f: any) => (
            <li key={f.stepIndex} className="num flex justify-between gap-2 text-ink-2"><span>{f.title}</span><span className="text-ink-3">S={f.state.value}</span></li>
          ))}
        </ol>
      </Section>
    </>
  );
}
export function SemEditor({ params, setParams }: EditorProps<SemParams>) {
  return (
    <div className="grid max-w-xl gap-3 sm:grid-cols-2">
      <Segmented label="Semaphore kind" value={params.kind} onChange={(v) => setParams({ kind: v, initial: v === 'binary' ? 1 : Math.max(2, params.initial) })} options={[{ value: 'binary', label: 'Binary (S=1)' }, { value: 'counting', label: 'Counting' }]} />
      <Slider label="Resource instances" value={params.kind === 'binary' ? 1 : params.initial} min={1} max={5} onChange={(v) => setParams({ initial: v })} />
      <Slider label="Processes" value={params.procs} min={2} max={8} onChange={(v) => setParams({ procs: v })} />
      <Slider label="Ticks inside critical section" value={params.hold} min={1} max={6} onChange={(v) => setParams({ hold: v })} />
    </div>
  );
}

/* ---------------------------- bounded buffer ---------------------------- */
export function BufferPanel({ frame, params, setParams, presentation }: PanelProps<BufferState, BufferParams>) {
  const s = frame.state;
  return (
    <>
      {!presentation && (
        <Section title="Scenario">
          <div className="space-y-2">
            <Segmented label="Speed ratio" value={params.scenario} onChange={(v) => setParams({ scenario: v })} size="sm" options={[{ value: 'balanced', label: 'Balanced' }, { value: 'producer-fast', label: 'Fast producer' }, { value: 'consumer-fast', label: 'Fast consumer' }]} />
            <div className="grid grid-cols-2 gap-3">
              <Slider label="Buffer size n" value={params.size} min={2} max={8} onChange={(v) => setParams({ size: v })} />
              <Slider label="Items to produce" value={params.items} min={2} max={12} onChange={(v) => setParams({ items: v })} />
            </div>
          </div>
        </Section>
      )}
      <Section title="Semaphores">
        <div className="grid grid-cols-3 gap-2">
          {[{ n: 'empty', v: s.empty, q: s.queues.empty }, { n: 'full', v: s.full, q: s.queues.full }, { n: 'mutex', v: s.mutex, q: s.queues.mutex }].map((x) => (
            <div key={x.n} className="rounded-lg border border-line bg-black/25 px-2.5 py-1.5">
              <div className="text-[10.5px] text-ink-3">{x.n}</div>
              <div className="num text-[24px] font-semibold leading-tight" style={{ color: x.v < 0 ? C.wait : x.v === 0 ? C.fault : C.ok }}>{x.v}</div>
              <div className="num text-[10.5px] text-ink-3">{x.q.length ? `asleep: ${x.q.join(',')}` : 'no waiters'}</div>
            </div>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1" aria-label="Buffer contents">
          {s.slots.map((v, i) => (
            <span key={i} className="num grid h-7 w-9 place-items-center rounded border text-[12px]" style={{ borderColor: i === s.inPtr ? C.run : i === s.outPtr ? C.wait : 'rgba(255,255,255,0.1)', background: v === null ? 'transparent' : `${C.ok}22`, color: v === null ? '#7b8394' : '#a7f0d3' }}>
              {v === null ? '·' : v}
            </span>
          ))}
        </div>
        <div className="num mt-1 text-[11px] text-ink-3">in = {s.inPtr}, out = {s.outPtr}, items {s.consumed}/{s.items} consumed</div>
      </Section>
      <Section title="Producer / consumer">
        <div className="grid grid-cols-2 gap-2">
          <CodeListing title={`Producer · ${s.producer.status}`} lines={s.codeP} active={s.producer.status === 'done' ? null : s.producer.pc} tone={s.producer.status === 'blocked' ? 'wait' : 'run'} />
          <CodeListing title={`Consumer · ${s.consumer.status}`} lines={s.codeC} active={s.consumer.status === 'done' ? null : s.consumer.pc} tone={s.consumer.status === 'blocked' ? 'wait' : 'run'} />
        </div>
      </Section>
    </>
  );
}
export function BufferEditor({ params, setParams }: EditorProps<BufferParams>) {
  return (
    <div className="grid max-w-xl gap-3 sm:grid-cols-2">
      <Segmented label="Speed ratio" value={params.scenario} onChange={(v) => setParams({ scenario: v })} options={[{ value: 'balanced', label: 'Balanced' }, { value: 'producer-fast', label: 'Fast producer' }, { value: 'consumer-fast', label: 'Fast consumer' }]} />
      <span />
      <Slider label="Buffer size n" value={params.size} min={2} max={8} onChange={(v) => setParams({ size: v })} />
      <Slider label="Items to produce" value={params.items} min={2} max={12} onChange={(v) => setParams({ items: v })} />
    </div>
  );
}

/* ---------------------------- philosophers ---------------------------- */
export function PhilPanel({ frame, params, setParams, presentation }: PanelProps<PhilosophersState, PhilParams>) {
  const s = frame.state;
  return (
    <>
      {!presentation && (
        <Section title="Protocol">
          <div className="space-y-2">
            <Segmented label="Protocol" value={params.mode} onChange={(v) => setParams({ mode: v })} options={[{ value: 'naive', label: 'Naive deadlock' }, { value: 'asymmetric', label: 'Asymmetric (free)' }]} />
            <Slider label="Philosophers" value={params.count} min={3} max={8} onChange={(v) => setParams({ count: v })} />
          </div>
        </Section>
      )}
      <Section title="Philosophers">
        <Matrix labelHeader="Phil" cols={['state', 'holds', 'wants', 'order']}
          rows={s.phil.map((p) => ({
            label: p.id, cells: [p.state, p.held.map((h) => `C${h}`).join(',') || '-', p.wants !== null ? `C${p.wants}` : '-', `C${p.order[0]}→C${p.order[1]}`],
            tone: s.deadlock && p.state === 'blocked' ? 'fault' : p.state === 'eating' ? 'run' : p.state === 'blocked' ? 'wait' : p.state === 'done' ? 'ok' : undefined,
          }))} />
      </Section>
      <Section title="Chopsticks (semaphores = 1)">
        <div className="flex flex-wrap gap-1.5">
          {s.chop.map((c) => (
            <span key={c.id} className="num rounded-md border px-2 py-1 text-[12px]" style={{ borderColor: s.cycle.includes(c.id) ? `${C.fault}aa` : c.owner === null ? 'rgba(255,255,255,0.1)' : `${C.ok}66`, color: s.cycle.includes(c.id) ? '#ffd0d8' : c.owner === null ? '#aab1c0' : '#a7f0d3' }}>
              {c.id}: {c.owner === null ? 'free' : `P${c.owner}`}
            </span>
          ))}
        </div>
      </Section>
      {s.deadlock && (
        <Section title="Deadlock cycle">
          <p className="num text-[12px] leading-relaxed text-[#ffd0d8]">{[...s.cycle, s.cycle[0]].join(' → ')}</p>
        </Section>
      )}
    </>
  );
}
export function PhilEditor({ params, setParams }: EditorProps<PhilParams>) {
  return (
    <div className="grid max-w-md gap-3">
      <Segmented label="Protocol" value={params.mode} onChange={(v) => setParams({ mode: v })} options={[{ value: 'naive', label: 'Naive deadlock' }, { value: 'asymmetric', label: 'Asymmetric (deadlock-free)' }]} />
      <Slider label="Philosophers (and chopsticks)" value={params.count} min={3} max={8} onChange={(v) => setParams({ count: v })} />
    </div>
  );
}

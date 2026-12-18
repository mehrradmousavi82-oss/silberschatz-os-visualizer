import { Section, Segmented, Slider, Icon, NumInput } from '../ui';
import { Chips, Matrix, type EditorProps, type PanelProps } from './common';
import type { CpuParams, CpuState } from '@/engine/cpu';
import { CPU_LABEL } from '@/engine/cpu';
import { C } from '@/theme';

function Gantt({ state, horizon }: { state: CpuState; horizon: number }) {
  const ticks = Array.from({ length: horizon + 1 }, (_, i) => i);
  const step = horizon > 36 ? 4 : horizon > 20 ? 2 : 1;
  const now = state.gantt.length ? state.gantt[state.gantt.length - 1]!.end : 0;
  return (
    <div>
      <div className="relative h-9 overflow-hidden rounded-md border border-line bg-black/30" role="img" aria-label={`Gantt chart up to t=${now}`}>
        {ticks.filter((t) => t % step === 0).map((t) => (
          <span key={t} className="absolute top-0 h-full border-l border-white/[0.05]" style={{ left: `${(t / horizon) * 100}%` }} />
        ))}
        {state.gantt.map((g, i) => {
          const idle = g.pid === null;
          return (
            <div
              key={`${g.pid}-${g.start}-${i}`}
              className="num absolute top-0 flex h-full items-center justify-center overflow-hidden border-r border-black/50 text-[11px] font-medium transition-[width,left] duration-300"
              style={{
                left: `${(g.start / horizon) * 100}%`, width: `${((g.end - g.start) / horizon) * 100}%`,
                background: idle ? 'repeating-linear-gradient(135deg, rgba(255,255,255,0.05) 0 4px, transparent 4px 8px)' : i % 2 ? 'rgba(56,189,248,0.55)' : 'rgba(56,189,248,0.82)',
                color: idle ? '#7b8394' : '#041420',
              }}
              title={`${g.pid ?? 'idle'}: ${g.start}-${g.end}`}
            >
              {idle ? '' : g.pid}
            </div>
          );
        })}
        <span className="absolute top-0 h-full w-px bg-white/70" style={{ left: `${(now / horizon) * 100}%`, transition: 'left 0.3s' }} />
      </div>
      <div className="num relative mt-0.5 h-4 text-[10.5px] text-ink-3">
        {ticks.filter((t) => t % step === 0).map((t) => (
          <span key={t} className="absolute -translate-x-1/2" style={{ left: `${(t / horizon) * 100}%` }}>{t}</span>
        ))}
      </div>
    </div>
  );
}

export function CpuPanel({ frame, frames, params, setParams, presentation }: PanelProps<CpuState, CpuParams>) {
  const s = frame.state;
  const horizon = Math.max(1, ...frames.map((f: any) => (f.state.gantt.length ? f.state.gantt[f.state.gantt.length - 1].end : 0)));
  const showPrio = s.algo === 'priority';
  const rows = s.procs.map((p) => ({
    label: p.id,
    cells: [p.arrival, p.burst, p.remaining, ...(showPrio ? [p.priority] : []), p.state, p.waitTime, p.turnaround ?? '-'],
    tone: (p.state === 'running' ? 'run' : p.state === 'waiting' ? 'wait' : p.state === 'ready' ? 'ok' : undefined) as 'run' | 'wait' | 'ok' | undefined,
    dim: p.state === 'new' || p.state === 'done',
  }));
  const avgW = s.procs.reduce((a, p) => a + p.waitTime, 0) / (s.procs.length || 1);
  const done = s.procs.filter((p) => p.state === 'done');
  return (
    <>
      {!presentation && (s.algo === 'rr' || s.algo === 'priority') && (
        <Section title="Policy">
          {s.algo === 'rr' && <Slider label="Time quantum" value={params.quantum} min={1} max={12} unit=" ticks" onChange={(v) => setParams({ quantum: v })} />}
          {s.algo === 'priority' && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-[12px] text-ink-2">Mode</span>
              <Segmented label="Priority mode" value={params.preemptivePriority ? 'p' : 'n'} onChange={(v) => setParams({ preemptivePriority: v === 'p' })} options={[{ value: 'n', label: 'Non-preemptive' }, { value: 'p', label: 'Preemptive' }]} size="sm" />
            </div>
          )}
        </Section>
      )}
      <Section title="Gantt chart" right={<span className="num text-[11px] text-ink-3">{CPU_LABEL[s.algo].split('(')[0]}</span>}>
        <Gantt state={s} horizon={horizon} />
      </Section>
      <Section title="Queues">
        <div className="grid grid-cols-[84px_1fr] items-center gap-x-2 gap-y-1.5 text-[12px]">
          <span className="text-ink-3">Running</span>
          <Chips items={s.running ? [s.running] : []} tone="run" empty="CPU idle" />
          <span className="text-ink-3">Ready (head→)</span>
          <Chips items={s.readyQueue} tone="ok" />
          <span className="text-ink-3">I/O wait</span>
          <Chips items={s.ioQueue} tone="wait" />
        </div>
      </Section>
      <Section title="Process control blocks" right={<span className="num text-[11px] text-ink-3">avg wait {(Math.round(avgW * 100) / 100)}</span>}>
        <Matrix labelHeader="PID" cols={['Arr', 'Burst', 'Rem', ...(showPrio ? ['Pri'] : []), 'State', 'Wait', 'TAT']} rows={rows}
          footer={done.length === s.procs.length ? { label: 'avg', cells: ['', '', '', ...(showPrio ? [''] : []), '', Math.round(avgW * 100) / 100, Math.round((done.reduce((a, p) => a + (p.turnaround ?? 0), 0) / done.length) * 100) / 100] } : undefined} />
        <p className="mt-1.5 text-[11px] leading-snug text-ink-3">
          Wait = time in the ready queue. TAT = finish − arrival. States: <span style={{ color: C.ok }}>ready</span>, <span style={{ color: C.run }}>running</span>, <span style={{ color: C.wait }}>waiting (I/O)</span>.
        </p>
      </Section>
    </>
  );
}

export function CpuEditor({ params, setParams }: EditorProps<CpuParams>) {
  const ps = params.processes;
  const upd = (i: number, patch: Partial<(typeof ps)[number]>) =>
    setParams({ processes: ps.map((p, k) => (k === i ? { ...p, ...patch } : p)) });
  const add = () => {
    if (ps.length >= 8) return;
    const next = ps.reduce((m, p) => Math.max(m, Number(p.id.slice(1))), 0) + 1;
    setParams({ processes: [...ps, { id: `P${next}`, arrival: 0, burst: 4, priority: ps.length + 1, ioAt: 0, ioLen: 0 }] });
  };
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead>
            <tr><th>PID</th><th>Arrival</th><th>Burst</th><th>Priority</th><th>I/O after</th><th>I/O len</th><th /></tr>
          </thead>
          <tbody>
            {ps.map((p, i) => (
              <tr key={p.id + i}>
                <td>{p.id}</td>
                <td className="!px-1"><NumInput label={`${p.id} arrival`} value={p.arrival} max={99} onChange={(v) => upd(i, { arrival: v })} /></td>
                <td className="!px-1"><NumInput label={`${p.id} burst`} value={p.burst} min={1} max={60} onChange={(v) => upd(i, { burst: v, ioAt: Math.min(p.ioAt ?? 0, Math.max(0, v - 1)) })} /></td>
                <td className="!px-1"><NumInput label={`${p.id} priority`} value={p.priority} max={20} onChange={(v) => upd(i, { priority: v })} /></td>
                <td className="!px-1"><NumInput label={`${p.id} I/O after`} value={p.ioAt ?? 0} min={0} max={Math.max(0, p.burst - 1)} onChange={(v) => upd(i, { ioAt: v, ioLen: v > 0 && !(p.ioLen) ? 3 : p.ioLen })} /></td>
                <td className="!px-1"><NumInput label={`${p.id} I/O length`} value={p.ioLen ?? 0} max={30} onChange={(v) => upd(i, { ioLen: v })} /></td>
                <td className="!px-1">
                  <button className="btn btn-icon !h-7 !w-7" aria-label={`Remove ${p.id}`} disabled={ps.length <= 1} onClick={() => setParams({ processes: ps.filter((_, k) => k !== i) })}><Icon name="trash" size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button className="btn" onClick={add} disabled={ps.length >= 8}><Icon name="plus" size={14} /> Add process</button>
      <p className="text-[11.5px] leading-snug text-ink-3">Lower priority number = higher priority. “I/O after” makes a process block for “I/O len” ticks once it has executed that many CPU ticks.</p>
    </div>
  );
}

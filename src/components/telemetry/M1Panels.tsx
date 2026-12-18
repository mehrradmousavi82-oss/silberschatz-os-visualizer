import { Row, Matrix, type EditorProps, type PanelProps } from './common';
import { Section, Segmented, Slider } from '../ui';
import type { SyscallParams, SyscallState } from '@/engine/syscall';
import type { AmdahlParams, AmdahlState } from '@/engine/amdahl';
import { fmt } from '@/engine/types';
import { C } from '@/theme';

/* ------------------------- system call ------------------------- */
export function SyscallPanel({ frame, params, setParams, presentation }: PanelProps<SyscallState, SyscallParams>) {
  const s = frame.state;
  const user = s.modeBit === 1;
  return (
    <>
      {!presentation && (
        <Section title="Scenario">
          <Segmented label="Scenario" value={params.scenario} onChange={(v) => setParams({ scenario: v })} options={[{ value: 'read', label: 'read() syscall' }, { value: 'timer', label: 'Timer interrupt' }]} size="sm" />
        </Section>
      )}
      <Section title="CPU mode">
        <div className="flex items-center gap-3">
          <div className="num grid h-12 w-12 place-items-center rounded-lg border text-[24px] font-semibold" style={{ borderColor: user ? `${C.run}88` : `${C.wait}88`, color: user ? C.run : C.wait, background: user ? `${C.run}14` : `${C.wait}14` }} aria-label={`Mode bit ${s.modeBit}`}>
            {s.modeBit}
          </div>
          <div className="text-[12.5px] leading-snug text-ink-2">
            <div className="font-medium text-ink">{user ? 'User mode' : 'Kernel mode'}</div>
            <div>{user ? 'Privileged instructions trap.' : 'All instructions allowed; interrupts masked.'}</div>
          </div>
        </div>
        <div className="mt-2">
          <Matrix labelHeader="CPU" cols={['pc', 'sp', 'rax', 'rbx', 'flags']} rows={[{ label: s.actor === 'kernel' ? 'kernel' : `proc ${s.actor}`, cells: [s.cpu.pc, s.cpu.sp, s.cpu.rax, s.cpu.rbx, s.cpu.flags], tone: user ? 'run' : 'wait' }]} />
        </div>
      </Section>
      <Section title="Process control blocks (saved context)">
        <Matrix labelHeader="PCB" cols={['status', 'pc', 'sp', 'rax', 'rbx']}
          rows={[s.pcbA, s.pcbB].map((p) => ({
            label: p.pid, cells: [p.status, p.saved.pc, p.saved.sp, p.saved.rax, p.saved.rbx],
            tone: p.justSaved ? 'wait' : p.status === 'running' ? 'run' : p.status === 'waiting' ? 'wait' : p.status === 'ready' ? 'ok' : undefined,
          }))} />
        <div className="mt-2 space-y-0.5 text-[12px]">
          <Row label="Ready queue"><span className="num text-ok">{s.readyQueue.join(', ') || '-'}</span></Row>
          <Row label="Disk queue"><span className="num text-wait">{s.diskQueue.join(', ') || '-'}</span></Row>
        </div>
      </Section>
      <Section title="Lifecycle">
        <ol className="space-y-0.5 text-[12px]">
          {s.phases.map((ph, i) => (
            <li key={i} className="flex items-start gap-2 rounded px-1.5 py-0.5" style={{ background: i === s.phase ? 'rgba(56,189,248,0.12)' : undefined, color: i === s.phase ? '#e6e9f0' : i < s.phase ? '#7b8394' : '#aab1c0' }}>
              <span className="num w-4 shrink-0 text-right text-ink-3">{i + 1}</span>
              <span>{ph}</span>
            </li>
          ))}
        </ol>
      </Section>
    </>
  );
}

/* ---------------------------- Amdahl ---------------------------- */
function Chart({ s }: { s: AmdahlState }) {
  const W = 320, Hh = 150, pad = { l: 30, r: 10, t: 10, b: 22 };
  const maxY = Math.max(2, Math.min(isFinite(s.limit) ? s.limit * 1.1 : 64, Math.max(...s.curve.map((c) => c.speedup)) * 1.1));
  const x = (n: number) => pad.l + ((n - 1) / 63) * (W - pad.l - pad.r);
  const y = (v: number) => Hh - pad.b - (Math.min(v, maxY) / maxY) * (Hh - pad.t - pad.b);
  const d = s.curve.map((c, i) => `${i ? 'L' : 'M'}${x(c.n).toFixed(1)},${y(c.speedup).toFixed(1)}`).join(' ');
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * maxY);
  return (
    <svg viewBox={`0 0 ${W} ${Hh}`} className="w-full" role="img" aria-label={`Speedup curve; speedup at N=${s.N} is ${fmt(s.speedup, 2)}`}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="rgba(255,255,255,0.06)" />
          <text x={pad.l - 4} y={y(t) + 3} textAnchor="end" className="num" fontSize="9" fill="#7b8394">{fmt(t, 0)}</text>
        </g>
      ))}
      {[1, 16, 32, 48, 64].map((n) => <text key={n} x={x(n)} y={Hh - 8} textAnchor="middle" className="num" fontSize="9" fill="#7b8394">{n}</text>)}
      {isFinite(s.limit) && s.limit <= maxY && (
        <>
          <line x1={pad.l} x2={W - pad.r} y1={y(s.limit)} y2={y(s.limit)} stroke={C.wait} strokeDasharray="4 3" />
          <text x={W - pad.r} y={y(s.limit) - 3} textAnchor="end" className="num" fontSize="9" fill={C.wait}>limit {fmt(s.limit, 1)}×</text>
        </>
      )}
      <path d={d} fill="none" stroke={C.run} strokeWidth="2" />
      <circle cx={x(s.N)} cy={y(s.speedup)} r="4.5" fill={C.ok} stroke="#080a0f" strokeWidth="2" />
    </svg>
  );
}

export function AmdahlPanel({ frame, params, setParams }: PanelProps<AmdahlState, AmdahlParams>) {
  const s = frame.state;
  return (
    <>
      <Section title="Interactive controls">
        <div className="space-y-2">
          <Slider label="Parallel portion S" value={params.parallelPct} min={0} max={100} unit="%" onChange={(v) => setParams({ parallelPct: v }, { jumpToEnd: true })} />
          <Slider label="Processor cores N" value={params.cores} min={1} max={64} onChange={(v) => setParams({ cores: v }, { jumpToEnd: true })} accent={C.ok} />
        </div>
      </Section>
      <Section title="Speedup ≤ 1 / ((1 − S) + S / N)">
        <div className="num rounded-md border border-line bg-black/30 px-3 py-2 text-[13px] leading-relaxed text-ink-2">
          = 1 / ((1 − {fmt(s.S, 2)}) + {fmt(s.S, 2)} / {s.N})<br />
          = 1 / ({fmt(1 - s.S, 3)} + {fmt(s.S / s.N, 3)}) = <span className="text-[16px] font-semibold text-run">{fmt(s.speedup, 2)}×</span>
        </div>
        <div className="mt-2"><Chart s={s} /></div>
      </Section>
      <Section title="Core utilization">
        <Matrix labelHeader="N" cols={['Speedup', 'Efficiency', 'Time']}
          rows={s.sweep.map((n) => {
            const sp = 1 / (1 - s.S + s.S / n);
            return { label: String(n), cells: [`${fmt(sp, 2)}×`, `${fmt((sp / n) * 100, 1)}%`, fmt(1 / sp, 3)], active: n === s.N, dim: n > s.N };
          })} />
        <p className="mt-1.5 text-[11px] leading-snug text-ink-3">Doubling cores doubles cost but not speed: efficiency = speedup / N falls as the serial fraction dominates.</p>
      </Section>
    </>
  );
}

export function AmdahlEditor({ params, setParams }: EditorProps<AmdahlParams>) {
  return (
    <div className="grid max-w-xl gap-3">
      <Slider label="Parallel portion S" value={params.parallelPct} min={0} max={100} unit="%" onChange={(v) => setParams({ parallelPct: v }, { jumpToEnd: true })} />
      <Slider label="Processor cores N" value={params.cores} min={1} max={64} onChange={(v) => setParams({ cores: v }, { jumpToEnd: true })} accent={C.ok} />
    </div>
  );
}
export function SyscallEditor({ params, setParams }: EditorProps<SyscallParams>) {
  return (
    <div className="space-y-2">
      <Segmented label="Scenario" value={params.scenario} onChange={(v) => setParams({ scenario: v })} options={[{ value: 'read', label: 'read() system call' }, { value: 'timer', label: 'Timer interrupt preemption' }]} />
      <p className="max-w-md text-[11.5px] leading-snug text-ink-3">The lifecycle is a fixed kernel script; switch the scenario to compare a voluntary trap with an involuntary interrupt.</p>
    </div>
  );
}

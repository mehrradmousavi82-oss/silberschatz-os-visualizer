/** Article pieces: stage actions, step explanation, rule checklist, kernel log, custom input. */
import { useState, type ReactNode } from 'react';
import { ALGOS } from '@/engine/registry';
import type { AlgoId, SimulationFrame } from '@/engine/types';
import type { BankerParams } from '@/engine/banker';
import type { RagParams, RagState } from '@/engine/rag';
import { explain, type Lesson, type Rule, type RuleState, type StepState } from '@/learn/explain';
import { choosePreemption, preemptedVictim, withPreemption, withoutPreemption } from '@/learn/preempt';
import { useFrame, useLab } from '@/store/lab';
import { signalColor, signalLabel, tint } from '@/theme';
import { VIEWS } from '@/views';
import { RequestPanel } from '../telemetry/M3Panels';
import { Icon, Segmented, SignalDot, Slider } from '../ui';

/* ------------------------------ coloured keywords ------------------------------ */
export function Keywords({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\{(?:run|wait|ready|fault):[^}]+\})/).map((part, i) => {
        const m = /^\{(\w+):([^}]+)\}$/.exec(part);
        if (!m) return part;
        // the underline is the mesh colour itself; the text is its readable shade
        return (
          <strong key={i} className="font-semibold underline decoration-[3px] underline-offset-4" style={{ color: `var(--${m[1]})`, textDecorationColor: `var(--mesh-${m[1]})` }}>
            {m[2]}
          </strong>
        );
      })}
    </>
  );
}

/* ------------------------------ actions under the stage ------------------------------ */
export function StageActions({ algo }: { algo: AlgoId }) {
  const params = useLab((s) => s.params[algo]) as any;
  const setParams = useLab((s) => s.setParams);
  const { frame } = useFrame();
  if (!params || !frame) return null;

  let body: ReactNode = null;
  if (algo === 'race') {
    body = <Segmented label="Protection" value={params.protection as string} onChange={(v) => setParams({ protection: v })} options={[{ value: 'none', label: 'No lock' }, { value: 'mutex', label: 'Mutex lock' }]} />;
  } else if (algo === 'syscall') {
    body = <Segmented label="Scenario" value={params.scenario as string} onChange={(v) => setParams({ scenario: v })} options={[{ value: 'read', label: 'read() system call' }, { value: 'timer', label: 'Timer interrupt' }]} />;
  } else if (algo === 'philosophers') {
    body = <Segmented label="Protocol" value={params.mode as string} onChange={(v) => setParams({ mode: v })} options={[{ value: 'naive', label: 'All reach left' }, { value: 'asymmetric', label: 'Alternate sides' }]} />;
  } else if (algo === 'semaphore') {
    body = <Segmented label="Semaphore kind" value={params.kind as string} onChange={(v) => setParams({ kind: v, initial: v === 'binary' ? 1 : Math.max(2, params.initial) })} options={[{ value: 'binary', label: 'Binary (S = 1)' }, { value: 'counting', label: 'Counting' }]} />;
  } else if (algo === 'buffer') {
    body = <Segmented label="Speed ratio" value={params.scenario as string} onChange={(v) => setParams({ scenario: v })} options={[{ value: 'balanced', label: 'Balanced' }, { value: 'producer-fast', label: 'Fast producer' }, { value: 'consumer-fast', label: 'Fast consumer' }]} />;
  } else if (algo === 'amdahl') {
    body = (
      <div className="grid w-full gap-4 sm:grid-cols-2">
        <Slider label="Parallel part" value={params.parallelPct} min={0} max={100} unit="%" onChange={(v) => setParams({ parallelPct: v }, { jumpToEnd: true })} />
        <Slider label="Cores" value={params.cores} min={1} max={64} onChange={(v) => setParams({ cores: v }, { jumpToEnd: true })} />
      </div>
    );
  } else if (algo === 'rr') {
    body = <div className="w-full max-w-sm"><Slider label="Time quantum" value={params.quantum} min={1} max={12} unit=" ticks" onChange={(v) => setParams({ quantum: v })} /></div>;
  } else if (algo === 'priority') {
    body = <Segmented label="Priority mode" value={params.preemptivePriority ? 'p' : 'n'} onChange={(v) => setParams({ preemptivePriority: v === 'p' })} options={[{ value: 'n', label: 'Non-preemptive' }, { value: 'p', label: 'Preemptive' }]} />;
  } else if (algo === 'banker') {
    return <RequestPanel params={params as BankerParams} setParams={setParams} />;
  } else if (algo === 'rag') {
    const rag = params as RagParams;
    const preempted = preemptedVictim(rag) !== null;
    const victim = !preempted && (frame.state as RagState).status === 'deadlock' ? choosePreemption(frame.state as RagState) : null;
    body = (
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button" className="btn btn-primary" disabled={!preempted && !victim}
          onClick={() => setParams(victim ? withPreemption(rag, victim) : withoutPreemption(rag), { jumpToEnd: true })}
        >
          {preempted ? 'Restore the deadlock' : 'Break Deadlock (Preempt Resource)'}
        </button>
        {!preempted && !victim && <span className="text-[14px] text-ink-3">Step to the deadlock first.</span>}
      </div>
    );
  }
  return body ? <div className="mt-4 flex">{body}</div> : null;
}

/* ------------------------------ what is happening ------------------------------ */
const STEP_TONE: Record<StepState, string> = { done: 'var(--ink-3)', now: 'var(--ready)', next: 'var(--line-strong)', alert: 'var(--fault)', good: 'var(--ok)' };

export function useLesson(algo: AlgoId): Lesson | null {
  const { frames, index } = useFrame();
  const params = useLab((s) => s.params[algo]);
  if (!frames.length) return null;
  const preempted = algo === 'rag' && index === frames.length - 1 ? preemptedVictim(params as RagParams) : null;
  return explain(algo, frames, Math.min(index, frames.length - 1), preempted);
}

export function StepExplanation({ lesson }: { lesson: Lesson }) {
  const { frame } = useFrame();
  const playing = useLab((s) => s.playing);
  if (!frame) return null;
  const col = signalColor(frame.signal);
  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="inline-flex items-center gap-2 rounded-full border px-2.5 py-0.5 text-[13px] font-medium text-ink" style={{ borderColor: tint(col, 40), background: tint(col, 10) }}>
          <SignalDot signal={frame.signal} /> {signalLabel[frame.signal]}
        </span>
        <span className="num text-[13px] text-ink-3">t = {frame.clockTick}</span>
      </div>
      <div aria-live={playing ? 'off' : 'polite'}>
        <h3 className="mt-2 font-display text-[21px] font-semibold leading-snug text-ink">{frame.title}</h3>
        <p className="mt-1.5 max-w-[68ch] text-[17px] leading-relaxed text-ink-2">{lesson.now}</p>
      </div>
      <ol aria-label="How we got here" className="mt-4 grid gap-2 sm:grid-cols-3">
        {lesson.chain.map((s, i) => (
          <li key={i} aria-current={s.state === 'now' || s.state === 'alert' ? 'step' : undefined}
            className={`border-t-[3px] pt-2 text-[14px] leading-snug ${s.state === 'next' ? 'text-ink-3' : 'text-ink'}`} style={{ borderColor: STEP_TONE[s.state] }}>
            {s.text}
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ------------------------------ rule checklist ------------------------------ */
const RULE: Record<RuleState, { color: string; word: string }> = {
  off: { color: 'var(--line-strong)', word: 'not met' },
  on: { color: 'var(--ok)', word: 'holds' },
  warn: { color: 'var(--wait)', word: 'met' },
  bad: { color: 'var(--fault)', word: 'violated or closed' },
};

export function Checklist({ title, items }: { title: string; items: Rule[] }) {
  const coffman = title.startsWith('Coffman');
  const met = items.filter((r) => r.state === 'warn' || r.state === 'bad').length;
  return (
    <section className="panel overflow-hidden">
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-5 py-3">
        <h3 className="font-display text-[15px] font-semibold text-ink">{title}</h3>
        {coffman && <span className={`num text-[14px] font-medium ${met === 4 ? 'text-fault' : 'text-ink-3'}`}>{met} of 4 present</span>}
      </header>
      <ul className="divide-y divide-line">
        {items.map((r) => {
          const st = RULE[r.state];
          return (
            <li key={r.name} className="flex items-center gap-3 px-5 py-2.5" style={{ background: r.state === 'bad' ? tint('var(--fault)', 8) : undefined }}>
              <span aria-hidden="true" className="grid h-5 w-5 shrink-0 place-items-center rounded-md border-2" style={{ borderColor: st.color, color: st.color }}>
                {r.state !== 'off' && <Icon name={r.state === 'bad' ? 'close' : 'check'} size={13} />}
              </span>
              <span className="min-w-0 flex-1 text-[15px] font-medium text-ink">{r.name}<span className="sr-only">: {st.word}</span></span>
              <span className="min-w-0 text-right text-[14px] text-ink-3">{r.value}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ------------------------------ kernel log ------------------------------ */
export function KernelLog({ frames, index }: { frames: SimulationFrame[]; index: number }) {
  const seek = useLab((s) => s.seek);
  const rows = frames.slice(0, index + 1).map((f, i) => ({ f, i })).reverse();
  return (
    <details className="panel overflow-hidden">
      <summary className="cursor-pointer px-5 py-3 font-display text-[15px] font-semibold text-ink">Kernel log ({rows.length} {rows.length === 1 ? 'event' : 'events'})</summary>
      <ol className="max-h-80 divide-y divide-line overflow-y-auto overscroll-contain border-t border-line">
        {rows.map(({ f, i }) => (
          <li key={i}>
            <button type="button" onClick={() => seek(i)} aria-current={i === index ? 'step' : undefined} className={`flex w-full items-start gap-3 px-5 py-2.5 text-left hover:bg-hover ${i === index ? 'bg-surface-2' : ''}`}>
              <span className="num w-7 shrink-0 text-right text-[13px] text-ink-3">{i + 1}</span>
              <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: signalColor(f.signal) }} aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-[14px] text-ink">{f.title}</span>
                {i === index && <span className="mt-1 block text-[14px] text-ink-2">{f.narration}</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </details>
  );
}

/* ------------------------------ custom input ------------------------------ */
/**
 * Inline collapsible editor. Disclosure behaviour follows the 21st.dev Collapsible
 * (https://21st.dev/@shadcn/components/collapsible).
 */
export function CustomInput({ algo }: { algo: AlgoId }) {
  const [open, setOpen] = useState(false);
  const params = useLab((s) => s.params[algo]);
  const presetId = useLab((s) => s.presetId[algo]);
  const { setParams, applyPreset } = useLab.getState();
  if (!params) return null;
  const { Editor, editorTitle } = VIEWS[algo];
  return (
    <section className="panel overflow-hidden">
      <h3>
        <button type="button" aria-expanded={open} aria-controls="custom-input" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-hover">
          <Icon name="sliders" size={18} />
          <span className="min-w-0 flex-1">
            <span className="block font-display text-[15px] font-semibold text-ink">Custom input</span>
            <span className="block text-[14px] text-ink-3">{editorTitle}. Every change rebuilds the run.</span>
          </span>
          <Icon name="chev" size={18} className={`text-ink-3 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </h3>
      {open && (
        <div id="custom-input" className="border-t border-line p-5">
          <div className="overflow-x-auto">
            <Editor params={params} setParams={setParams} />
          </div>
          <button type="button" className="btn mt-4" onClick={() => applyPreset(presetId ?? ALGOS[algo].presets[0]!.id)}>
            <Icon name="reset" /> Reset to preset
          </button>
        </div>
      )}
    </section>
  );
}

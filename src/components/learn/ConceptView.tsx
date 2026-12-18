/** "Concept & Intuition" tab: what is happening, how we got here, the rules, and an analogy. */
import { motion } from 'framer-motion';
import type { AlgoId, SimulationFrame } from '@/engine/types';
import type { RagParams } from '@/engine/rag';
import { explain, type ChainStep, type Rule, type RuleState, type StepState } from '@/learn/explain';
import { preemptedVictim } from '@/learn/preempt';
import { signalColor } from '@/theme';
import { useLab, useFrame } from '@/store/lab';
import { Icon, Segmented, Slider } from '../ui';

const EASE = [0.2, 0.8, 0.2, 1] as const;

/* ------------------------------ causal chain ------------------------------ */
const STEP_STYLE: Record<StepState, { color: string; box: string; text: string }> = {
  done: { color: '#64748b', box: 'border-line bg-panel-2/60', text: 'text-ink-2' },
  now: { color: '#38bdf8', box: 'border-run/45 bg-run/[0.07]', text: 'text-ink' },
  next: { color: '#475569', box: 'border-dashed border-line-strong', text: 'text-ink-3' },
  alert: { color: '#f43f5e', box: 'border-fault/55 bg-fault/[0.09]', text: 'text-ink' },
  good: { color: '#10b981', box: 'border-ok/50 bg-ok/[0.08]', text: 'text-ink' },
};

function Chain({ steps }: { steps: ChainStep[] }) {
  return (
    <ol aria-label="How we got here" className="flex flex-col">
      {steps.map((s, i) => {
        const st = STEP_STYLE[s.state];
        return (
          <li key={i} className="flex flex-col">
            {i > 0 && <span aria-hidden="true" className="ml-[21px] h-2.5 w-px" style={{ background: steps[i]!.state === 'next' ? 'rgba(255,255,255,0.12)' : st.color }} />}
            <div className={`flex items-center gap-2.5 rounded-full border py-1.5 pl-2 pr-3 transition-colors duration-300 ${st.box}`} aria-current={s.state === 'now' || s.state === 'alert' ? 'step' : undefined}>
              <span className="num grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full border text-[11.5px]" style={{ borderColor: st.color, color: st.color }} aria-hidden="true">
                {s.state === 'done' || s.state === 'good' ? <Icon name="check" size={13} /> : i + 1}
              </span>
              <span className={`min-w-0 text-[13px] leading-snug ${st.text}`}>{s.text}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/* ------------------------------ rule tracker ------------------------------ */
const RULE_STYLE: Record<RuleState, { color: string; box: string; word: string }> = {
  off: { color: '#475569', box: 'border-dashed border-line-strong', word: 'not met' },
  on: { color: '#10b981', box: 'border-ok/30 bg-ok/[0.05]', word: 'holds' },
  warn: { color: '#f59e0b', box: 'border-wait/35 bg-wait/[0.06]', word: 'met' },
  bad: { color: '#f43f5e', box: 'border-fault/60 bg-fault/[0.11]', word: 'violated or closed' },
};

function Rules({ title, items }: { title: string; items: Rule[] }) {
  const coffman = title.startsWith('Coffman');
  const met = items.filter((r) => r.state === 'warn' || r.state === 'bad').length;
  return (
    <section>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <h3 className="text-[12px] font-medium text-ink-2">{title}</h3>
        {coffman && <span className="num shrink-0 text-[11.5px]" style={{ color: met === 4 ? '#f43f5e' : '#94a3b8' }}>{met} of 4</span>}
      </div>
      <ul className="grid grid-cols-2 gap-1.5">
        {items.map((r, i) => {
          const st = RULE_STYLE[r.state];
          return (
            <li key={r.name} className={`min-w-0 rounded-lg border px-2.5 py-2 transition-colors duration-300 ${st.box} ${items.length % 2 && i === items.length - 1 ? 'col-span-2' : ''}`}>
              <div className="flex items-center gap-1.5">
                <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: st.color, boxShadow: r.state === 'off' ? undefined : `0 0 8px ${st.color}` }} />
                <span className={`min-w-0 text-[12px] font-medium leading-tight ${r.state === 'off' ? 'text-ink-3' : 'text-ink'}`}>{r.name}</span>
                <span className="sr-only">: {st.word}</span>
              </div>
              <div className="mt-1 text-[11.5px] leading-snug text-ink-2">{r.value}</div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ------------------------------ try it ------------------------------ */
/** The one or two switches that change the story, kept next to the lesson. */
function TryIt({ algo }: { algo: AlgoId }) {
  const params = useLab((s) => s.params[algo]) as any;
  const setParams = useLab((s) => s.setParams);
  let body = null;
  if (algo === 'race') {
    body = <Segmented label="Protection" value={params.protection as string} onChange={(v) => setParams({ protection: v })} options={[{ value: 'none', label: 'No lock' }, { value: 'mutex', label: 'Mutex lock' }]} />;
  } else if (algo === 'syscall') {
    body = <Segmented label="Scenario" value={params.scenario as string} onChange={(v) => setParams({ scenario: v })} options={[{ value: 'read', label: 'read() call' }, { value: 'timer', label: 'Timer interrupt' }]} />;
  } else if (algo === 'philosophers') {
    body = <Segmented label="Protocol" value={params.mode as string} onChange={(v) => setParams({ mode: v })} options={[{ value: 'naive', label: 'All reach left' }, { value: 'asymmetric', label: 'Alternate sides' }]} />;
  } else if (algo === 'amdahl') {
    body = (
      <div className="grid w-full grid-cols-2 gap-3">
        <Slider label="Parallel part" value={params.parallelPct} min={0} max={100} unit="%" onChange={(v) => setParams({ parallelPct: v }, { jumpToEnd: true })} />
        <Slider label="Cores" value={params.cores} min={1} max={64} onChange={(v) => setParams({ cores: v }, { jumpToEnd: true })} />
      </div>
    );
  } else if (algo === 'rr') {
    body = <div className="w-full"><Slider label="Time quantum" value={params.quantum} min={1} max={12} unit=" ticks" onChange={(v) => setParams({ quantum: v })} /></div>;
  }
  if (!body) return null;
  return (
    <section>
      <h3 className="mb-1.5 text-[12px] font-medium text-ink-2">Try it</h3>
      <div className="flex">{body}</div>
    </section>
  );
}

export function ConceptView() {
  const { frames, index } = useFrame();
  const algoId = useLab((s) => s.algoId)!;
  const params = useLab((s) => s.params[algoId]);
  const presentation = useLab((s) => s.presentation);
  if (!frames.length) return null;
  const preempted = algoId === 'rag' && index === frames.length - 1 ? preemptedVictim(params as RagParams) : null;
  const lesson = explain(algoId, frames, index, preempted);
  return (
    <div className="flex flex-col gap-3.5" style={presentation ? { zoom: 1.18 } : undefined}>
      <section aria-live="polite">
        <h3 className="mb-1 text-[12px] font-medium text-ink-2">What is happening</h3>
        <motion.p
          key={lesson.now} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, ease: EASE }}
          className="text-[14.5px] leading-[1.55] text-ink [text-wrap:pretty]"
        >
          {lesson.now}
        </motion.p>
      </section>

      <Chain steps={lesson.chain} />
      <TryIt algo={algoId} />
      <Rules title={lesson.rules.title} items={lesson.rules.items} />

      <aside aria-label="Everyday analogy" className="rounded-xl border border-line bg-panel-2 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
        <h3 className="font-display text-[13px] font-semibold text-ink">Like {lesson.analogy.title.charAt(0).toLowerCase() + lesson.analogy.title.slice(1)}</h3>
        <p className="mt-1 text-[12.5px] leading-relaxed text-ink-2 [text-wrap:pretty]">{lesson.analogy.body}</p>
      </aside>
    </div>
  );
}

/* ------------------------------ kernel log ------------------------------ */
export function KernelLog({ frames, index }: { frames: SimulationFrame[]; index: number }) {
  const seek = useLab((s) => s.seek);
  const from = Math.max(0, index - 11);
  const rows = frames.slice(from, index + 1).map((f, k) => ({ f, i: from + k })).reverse();
  return (
    <section className="panel shrink-0 overflow-hidden">
      <h3 className="border-b border-line px-3 py-1.5 font-display text-[12.5px] font-semibold text-ink-2">Kernel log</h3>
      <ol className="divide-y divide-white/[0.04]">
        {rows.map(({ f, i }) => (
          <li key={i}>
            <button type="button" onClick={() => seek(i)} aria-current={i === index ? 'step' : undefined} className={`flex w-full items-start gap-2 px-3 py-2 text-left transition-colors hover:bg-white/[0.04] ${i === index ? 'bg-white/[0.05]' : ''}`}>
              <span className="num w-6 shrink-0 text-right text-[11.5px] text-ink-3">{i + 1}</span>
              <span className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: signalColor(f.signal) }} aria-hidden="true" />
              <span className="min-w-0">
                <span className={`block text-[12.5px] leading-snug ${i === index ? 'text-ink' : 'text-ink-2'}`}>{f.title}</span>
                {i === index && <span className="mt-1 block text-[12px] leading-relaxed text-ink-2">{f.narration}</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

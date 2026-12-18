/** One concept as a single-column article: question, figure, tables, method, next lesson. */
import { useId } from 'react';
import { ALGOS } from '@/engine/registry';
import type { AlgoId } from '@/engine/types';
import { CONCEPTS, GROUP_LABEL, LESSONS, LESSON_ORDER, conceptOf } from '@/learn/lessons';
import { lessonHref, useFrame, useLab } from '@/store/lab';
import { VIEWS } from '@/views';
import { PRIMERS } from '../learn/diagrams';
import { MetricStrip } from '../telemetry/common';
import { Icon } from '../ui';
import { Figure } from './Figure';
import { Checklist, CustomInput, KernelLog, Keywords, StageActions, StepExplanation, useLesson } from './parts';

function PresetSelect({ algo }: { algo: AlgoId }) {
  const id = useId();
  const presets = ALGOS[algo].presets;
  const current = useLab((s) => s.presetId[algo]) ?? presets[0]!.id;
  const applyPreset = useLab((s) => s.applyPreset);
  return (
    <div className="flex min-w-0 max-w-full items-center gap-2">
      <label htmlFor={id} className="shrink-0 text-[14px] text-ink-3">Textbook preset</label>
      <select id={id} name="preset" className="field min-w-0 !h-10 !font-sans !text-[14px]" value={current} onChange={(e) => applyPreset(e.target.value)}>
        {presets.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
    </div>
  );
}

function Neighbour({ algo, dir }: { algo: AlgoId; dir: 'prev' | 'next' }) {
  const next = dir === 'next';
  return (
    <a href={lessonHref(algo)} className={`panel group flex min-w-0 flex-col gap-1 p-5 transition-colors hover:!border-ink ${next ? 'items-end text-right sm:col-start-2' : ''}`}>
      <span className="flex items-center gap-2 text-[14px] text-ink-3">
        {!next && <Icon name="left" />} {next ? 'Next lesson' : 'Previous lesson'} {next && <Icon name="right" />}
      </span>
      <span className="font-display text-[18px] font-semibold text-ink">{LESSONS[algo].title}</span>
    </a>
  );
}

export function LessonPage({ algo }: { algo: AlgoId }) {
  const { frame, frames, index } = useFrame();
  const params = useLab((s) => s.params[algo]);
  const setParams = useLab((s) => s.setParams);
  const lesson = useLesson(algo);
  const concept = conceptOf(algo);
  const copy = LESSONS[algo];
  const primer = PRIMERS[algo];
  const at = LESSON_ORDER.indexOf(algo);
  const Panel = VIEWS[algo].Panel;

  return (
    <article>
      <div className="mx-auto max-w-[880px] px-5 pt-8">
        <nav aria-label="Breadcrumb">
          <a href="#/curriculum" className="inline-flex min-h-10 items-center gap-2 text-[14px] font-medium text-ink-3 hover:text-ink"><Icon name="left" /> Back to Curriculum</a>
        </nav>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <span className="rounded-full border border-line bg-surface px-3 py-1 text-[13px] font-medium text-ink-2">{GROUP_LABEL[concept.group]}, {ALGOS[algo].chapter.replaceAll(' · ', ', ')}</span>
          <PresetSelect algo={algo} />
        </div>
        <h1 className="mt-5 font-display text-[clamp(2rem,5vw,3rem)] font-semibold leading-[1.08] tracking-[-0.02em] text-ink">{copy.title}</h1>
        {concept.id === 'cpu' && (
          <nav aria-label="Scheduling algorithm" className="mt-4 flex flex-wrap gap-1.5">
            {CONCEPTS.find((c) => c.id === 'cpu')!.algos.map((a) => (
              <a key={a} href={lessonHref(a)} aria-current={a === algo ? 'page' : undefined}
                className={`inline-flex h-10 items-center rounded-full border px-4 text-[14px] font-medium transition-colors ${a === algo ? 'border-ink bg-ink text-bg' : 'border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink'}`}>
                {ALGOS[a].label}
              </a>
            ))}
          </nav>
        )}
      </div>

      <div className="mt-8 border-y border-line bg-surface-2">
        <div className="mx-auto flex max-w-[880px] gap-5 px-5 py-9">
          <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line-strong bg-surface text-ink max-sm:hidden"><Icon name="question" size={22} /></span>
          <div className="min-w-0">
            <p className="max-w-[30ch] font-book text-[clamp(1.45rem,3.4vw,2rem)] italic leading-snug text-ink [text-wrap:balance]">{copy.question}</p>
            <div className="mt-4 max-w-[66ch] space-y-3 text-[17px] leading-relaxed text-ink-2">
              {copy.intuition.map((p) => <p key={p}>{p}</p>)}
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[880px] px-5">
        <section aria-label="Simulation" className="pt-10">
          <p className="mb-4 max-w-[68ch] text-[18px] leading-relaxed text-ink"><Keywords text={copy.figure} /></p>
          <Figure algo={algo} />
          <StageActions algo={algo} />
          {lesson && <StepExplanation lesson={lesson} />}
        </section>

        <section aria-labelledby="tables-h" className="pt-14">
          <h2 id="tables-h" className="font-display text-[26px] font-semibold text-ink">The tables at this step</h2>
          <div className="mt-4 flex flex-col gap-4">
            {frame && (
              <>
                <MetricStrip metrics={frame.metrics} />
                <Panel frame={frame} frames={frames} index={index} params={params} setParams={setParams} />
              </>
            )}
            {lesson && <Checklist title={lesson.rules.title} items={lesson.rules.items} />}
            <KernelLog frames={frames} index={index} />
            <CustomInput key={algo} algo={algo} />
          </div>
        </section>

        <section aria-labelledby="method-h" className="pt-14">
          <h2 id="method-h" className="font-display text-[26px] font-semibold text-ink">How it works</h2>
          <p className="mt-2 max-w-[68ch] text-[17px] leading-relaxed text-ink-2">{primer.idea}</p>
          <figure className="panel mt-5 p-5">{primer.diagram}</figure>
          <ol className="mt-5 max-w-[68ch] list-decimal space-y-2 pl-6 text-[16px] text-ink-2">
            {primer.steps.map((s) => <li key={s}>{s}</li>)}
          </ol>
          <div className="mt-5 rounded-2xl border border-line bg-surface-2 p-5">
            <h3 className="font-display text-[16px] font-semibold text-ink">Exam trap</h3>
            <p className="mt-1 max-w-[68ch] text-[16px] text-ink-2">{primer.trap}</p>
          </div>
        </section>

        <nav aria-label="More lessons" className="grid gap-4 pt-14 sm:grid-cols-2">
          {at > 0 && <Neighbour algo={LESSON_ORDER[at - 1]!} dir="prev" />}
          {at < LESSON_ORDER.length - 1 && <Neighbour algo={LESSON_ORDER[at + 1]!} dir="next" />}
        </nav>
      </div>
    </article>
  );
}

/** Curriculum hub: hero with a live circular wait, search, chapter filters and the concept grid. */
import { useState } from 'react';
import { ALGOS, MODULES } from '@/engine/registry';
import { lessonHref } from '@/store/lab';
import { useSite, type Filter } from '@/store/site';
import { CONCEPTS, GROUP_LABEL, type Concept, type Group } from '@/learn/lessons';
import { Icon } from '../ui';
import { Thumb } from './Thumbs';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All Topics' },
  { id: 'processes', label: GROUP_LABEL.processes },
  { id: 'sync', label: GROUP_LABEL.sync },
  { id: 'deadlock', label: GROUP_LABEL.deadlock },
  { id: 'phase2', label: 'Phase 2: Memory & Disk' },
];

/** Column spans on the six-column grid, so every unfiltered row closes. */
const SPAN: Record<Group, string> = { processes: 'lg:col-span-2', sync: 'lg:col-span-3', deadlock: 'lg:col-span-2' };

const ROADMAP = MODULES.filter((m) => m.status === 'stub');
const ROADMAP_ART: Record<string, string> = { m4: 'memory', m5: 'virtual', m6: 'storage' };

/** Two processes, two resources, one loop. Taking one resource back opens it. */
function HeroLoop() {
  const [cut, setCut] = useState(false);
  const hot = cut ? 'var(--mesh-run)' : 'var(--mesh-fault)';
  const edge = (d: string, held: boolean) => (
    <path d={d} fill="none" strokeWidth="2.5" stroke={cut ? (held ? 'var(--mesh-run)' : 'var(--mesh-wait)') : 'var(--mesh-fault)'} strokeDasharray={held ? undefined : '7 6'} markerEnd="url(#hero-head)" />
  );
  const proc = (x: number, y: number, id: string) => (
    <g>
      <circle cx={x} cy={y} r="30" fill="var(--surface)" stroke={hot} strokeWidth="2.5" />
      <text x={x} y={y + 5} textAnchor="middle" fill="var(--ink)" fontSize="15" fontWeight="600">{id}</text>
    </g>
  );
  const res = (x: number, y: number, id: string) => (
    <g>
      <rect x={x - 28} y={y - 28} width="56" height="56" rx="10" fill="var(--surface-2)" stroke="var(--line-strong)" strokeWidth="1.5" />
      <text x={x} y={y + 5} textAnchor="middle" fill="var(--ink)" fontSize="15" fontWeight="600">{id}</text>
    </g>
  );
  return (
    <div className="panel p-5">
      <svg viewBox="0 0 320 260" className="block h-auto w-full" role="img" aria-label={cut ? 'The circle is open: P1 can finish' : 'P1 and P2 each hold one resource and wait for the other: deadlock'}>
        <defs>
          <marker id="hero-head" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z" fill="context-stroke" /></marker>
        </defs>
        {edge('M70 82V176', true)}
        {edge('M92 204H224', false)}
        {!cut && edge('M250 178V86', true)}
        {cut && edge('M224 56H96', true)}
        {!cut && edge('M228 56H98', false)}
        {res(70, 52, 'R1')}
        {proc(250, 52, 'P2')}
        {proc(70, 208, 'P1')}
        {res(256, 208, 'R2')}
      </svg>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[14px] text-ink-2" aria-live="polite">
          {cut ? 'Open. P1 can now get R2 and finish.' : <><span className="font-medium text-fault">Deadlock.</span> Neither can move.</>}
        </p>
        <button type="button" className="btn" onClick={() => setCut((c) => !c)}>{cut ? 'Close the circle' : 'Take R2 back from P2'}</button>
      </div>
    </div>
  );
}

const card = 'group relative flex min-w-0 flex-col bg-surface p-5 outline outline-1 outline-line transition-colors hover:z-10 hover:bg-surface-2 hover:outline-ink focus-within:z-10';

function ConceptCard({ c, span }: { c: Concept; span: string }) {
  return (
    <li className={`${card} sm:col-span-3 ${span}`}>
      <Thumb id={c.id} />
      <p className="mt-4 text-[13px] text-ink-3">{c.chapter}</p>
      <h3 className="mt-0.5 font-display text-[19px] font-semibold leading-snug text-ink">
        {/* the title link stretches over the whole card */}
        <a href={lessonHref(c.algos[0]!)} className="after:absolute after:inset-0">{c.title}</a>
      </h3>
      <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">{c.summary}</p>
      {c.algos.length > 1 && (
        <ul className="relative z-10 mt-3 flex flex-wrap gap-1.5" aria-label="Scheduling algorithms">
          {c.algos.map((a) => (
            <li key={a}><a href={lessonHref(a)} className="inline-flex h-8 items-center rounded-full border border-line-strong bg-surface px-3 text-[13px] font-medium text-ink-2 transition-colors hover:border-ink hover:text-ink">{ALGOS[a].label}</a></li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function Home() {
  const { query, filter, setQuery, setFilter } = useSite();
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (text: string) => words.every((w) => text.toLowerCase().includes(w));

  const concepts = filter === 'phase2' ? [] : CONCEPTS.filter((c) =>
    (filter === 'all' || c.group === filter) && matches(`${c.title} ${c.summary} ${c.keywords} ${c.chapter} ${GROUP_LABEL[c.group]}`));
  const roadmap = filter === 'all' || filter === 'phase2'
    ? ROADMAP.filter((m) => matches(`${m.title} ${m.planned?.join(' ')} phase 2`)) : [];

  return (
    <>
      <section className="mx-auto grid max-w-[1080px] items-center gap-10 px-5 pb-14 pt-14 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:pt-20">
        <div className="min-w-0">
          <h1 className="font-display text-[clamp(2.4rem,6vw,3.9rem)] font-semibold leading-[1.04] tracking-[-0.02em] text-ink">Operating systems you can step through</h1>
          <p className="mt-5 max-w-[34rem] text-[18px] leading-relaxed text-ink-2">
            An interactive lab for Silberschatz’s <cite>Operating System Concepts</cite>. Run a scheduler, stall a thread, trap the philosophers, then rewind and watch how it happened.
          </p>
          <div className="relative mt-8 max-w-[34rem]">
            <Icon name="search" size={19} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-3" />
            <input
              type="search" name="curriculum-search" autoComplete="off" spellCheck={false} aria-label="Filter the curriculum"
              placeholder="Search the curriculum, e.g. “banker”…" value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-14 w-full rounded-2xl border border-line-strong bg-surface pl-12 pr-4 text-[16px] text-ink"
            />
          </div>
        </div>
        <HeroLoop />
      </section>

      <section id="curriculum" aria-labelledby="curriculum-h" className="mx-auto max-w-[1080px] px-5">
        <h2 id="curriculum-h" className="font-display text-[28px] font-semibold text-ink">Curriculum</h2>
        <div role="group" aria-label="Filter by chapter" className="mt-4 flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}
              className={`h-10 rounded-full border px-4 text-[14px] font-medium transition-colors ${filter === f.id ? 'border-ink bg-ink text-bg' : 'border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink'}`}>
              {f.label}
            </button>
          ))}
        </div>
        <p className="sr-only" role="status">{concepts.length + roadmap.length} topics shown</p>
        {concepts.length > 0 && (
          <ul className="mt-6 grid grid-cols-1 gap-px sm:grid-cols-6">
            {concepts.map((c) => <ConceptCard key={c.id} c={c} span={words.length ? 'lg:col-span-2' : SPAN[c.group]} />)}
          </ul>
        )}
        {!concepts.length && !roadmap.length && (
          <div className="panel mt-6 p-8 text-center">
            <p className="text-[16px] text-ink">Nothing matches “{query}”.</p>
            <button type="button" className="btn mt-4" onClick={() => { setQuery(''); setFilter('all'); }}>Show all topics</button>
          </div>
        )}
      </section>

      {roadmap.length > 0 && (
        <section id="roadmap" aria-labelledby="roadmap-h" className="mx-auto mt-16 max-w-[1080px] px-5">
          <h2 id="roadmap-h" className="font-display text-[28px] font-semibold text-ink">Coming in Phase 2</h2>
          <p className="mt-1 text-[16px] text-ink-3">Memory and disk lessons are planned and not built yet.</p>
          <ul className="mt-6 grid grid-cols-1 gap-px sm:grid-cols-6">
            {roadmap.map((m) => (
              <li key={m.id} className="flex min-w-0 flex-col bg-surface-2/60 p-5 outline outline-1 outline-line sm:col-span-2">
                <Thumb id={ROADMAP_ART[m.id]!} />
                <p className="mt-4 text-[13px] text-ink-3">{m.chapters}</p>
                <h3 className="mt-0.5 font-display text-[18px] font-semibold text-ink">{m.title}</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-[14px] text-ink-2">
                  {m.planned?.map((p) => <li key={p}>{p}</li>)}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

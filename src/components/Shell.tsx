import { Component, useEffect, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ALGOS, MODULES, moduleOf } from '@/engine/registry';
import type { ModuleId } from '@/engine/types';
import { useLab, useFrame, type Speed } from '@/store/lab';
import type { RagParams, RagState } from '@/engine/rag';
import { choosePreemption, preemptedVictim, withPreemption, withoutPreemption } from '@/learn/preempt';
import { signalColor, signalLabel } from '@/theme';
import { VIEWS } from '@/views';
import { Icon, Segmented, Select, SignalDot } from './ui';

/* ------------------------------ sidebar ------------------------------ */
const MOD_ICON = ['cpu', 'lock', 'layers', 'memory', 'layers', 'disk'] as const;

export function Sidebar() {
  const moduleId = useLab((s) => s.moduleId);
  const selectModule = useLab((s) => s.selectModule);
  return (
    <nav aria-label="Silberschatz modules" className="flex w-[68px] shrink-0 flex-col items-center gap-1 border-r border-line bg-panel py-3 max-sm:w-11">
      <div className="mb-3 grid h-9 w-9 place-items-center rounded-lg border border-line bg-obsidian" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="#38BDF8" strokeWidth="2" strokeLinecap="round"><path d="M14.5 5H6l5 5-5 5h8.5" /></svg>
      </div>
      {MODULES.map((m, i) => {
        const live = m.status === 'live';
        const active = live && m.id === moduleId;
        return (
          <button
            key={m.id}
            aria-label={`Module ${m.n}: ${m.title}${live ? '' : ' (Phase 2, ready)'}`}
            aria-current={active ? 'page' : undefined}
            aria-disabled={!live}
            onClick={() => live && selectModule(m.id)}
            className={`group relative flex h-[52px] w-14 max-sm:w-10 flex-col items-center justify-center gap-0.5 rounded-lg transition-colors ${live ? 'hover:bg-white/[0.06]' : 'opacity-45'} ${active ? 'bg-white/[0.07] text-ink' : 'text-ink-3'}`}
          >
            {active && <span className="absolute -left-[7px] max-sm:-left-[2px] top-2 h-8 w-[3px] rounded-r bg-run" />}
            <Icon name={MOD_ICON[i]!} size={17} className={active ? 'text-run' : ''} />
            <span className="text-[10.5px] leading-none max-sm:sr-only">{m.short}</span>
            <span className="num absolute right-1 top-1 text-[9.5px] text-ink-3">{m.n}</span>
            <span role="tooltip" className="pointer-events-none absolute left-[calc(100%+10px)] top-1/2 z-50 w-max max-w-[230px] -translate-y-1/2 rounded-md border border-line-strong bg-[#0d0f15] px-2.5 py-1.5 text-left text-[11.5px] leading-snug text-ink opacity-0 shadow-xl transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              <span className="block font-medium">{m.n}. {m.title}</span>
              <span className="num block text-[10.5px]" style={{ color: live ? '#10B981' : '#F59E0B' }}>{live ? `${m.chapters} · live` : 'Phase 2 // Ready'}</span>
            </span>
          </button>
        );
      })}
      <div className="mt-auto text-center text-[9.5px] leading-tight text-ink-3"><span className="num">v1</span><br />Phase 1</div>
    </nav>
  );
}

/* ------------------------------ top bar ------------------------------ */
export function TopBar() {
  const { moduleId, algoId, presentation, camera, drawerOpen, presetId } = useLab();
  const { selectModule, selectAlgo, applyPreset, setCamera, togglePresentation, setDrawer } = useLab.getState();
  const mod = MODULES.find((m) => m.id === moduleId)!;
  const live = MODULES.filter((m) => m.status === 'live');
  const algo = algoId ? ALGOS[algoId] : null;

  return (
    <header className="@container relative z-50 flex min-h-[52px] shrink-0 flex-wrap items-center gap-2 border-b border-line bg-panel px-3 py-2.5" data-presentation-hide={presentation}>
      <Select
        label="Module" width={230} value={mod.status === 'live' ? mod.id : null} placeholder={`${mod.n} · ${mod.title}`} menuWidth={330}
        onChange={(v) => selectModule(v as ModuleId)}
        prefix={<span className="num text-ink-3">M{mod.n}</span>}
        options={live.map((m) => ({ value: m.id, label: m.title, hint: m.chapters }))}
      />
      <Select
        label="Algorithm" width={210} value={algoId} placeholder="Phase 2 // Ready" menuWidth={320}
        onChange={(v) => selectAlgo(v as any)}
        options={mod.algos.map((a) => ({ value: a, label: ALGOS[a].label, hint: `${ALGOS[a].chapter} · ${ALGOS[a].blurb}` }))}
      />
      {!presentation && algo && (
        <>
          <Select
            label="Silberschatz textbook presets" width={250} menuWidth={420} value={presetId[algo.id] ?? algo.presets[0]!.id} onChange={applyPreset}
            prefix={<span className="text-[11px] text-ink-3">Preset</span>}
            options={algo.presets.map((p) => ({ value: p.id, label: p.label, hint: p.note }))}
          />
          <button className="btn" data-on={drawerOpen} aria-pressed={drawerOpen} onClick={() => setDrawer(!drawerOpen)} title="Custom input">
            <Icon name="sliders" size={15} /> <span className="@max-[1220px]:sr-only">Custom input</span>
          </button>
        </>
      )}
      <div className="ml-auto flex items-center gap-2">
        {algo && (
          <button className="btn" aria-haspopup="dialog" onClick={() => useLab.getState().setPrimer(true)} title="How it works">
            <Icon name="help" size={15} /> <span className="@max-[1220px]:sr-only">How it works</span>
          </button>
        )}
        {algo && (
          <Segmented
            label="Camera view" value={camera} onChange={setCamera}
            options={[
              { value: 'iso', title: '3D Isometric (V)', label: <span className="flex items-center gap-1.5"><Icon name="cube" size={14} /><span className="@max-[1220px]:sr-only">3D Isometric</span></span> },
              { value: 'top', title: '2D Top-Down (V)', label: <span className="flex items-center gap-1.5"><Icon name="grid" size={14} /><span className="@max-[1220px]:sr-only">2D Top-Down</span></span> },
            ]}
          />
        )}
        {algo && (
          <button className="btn" data-on={presentation} aria-pressed={presentation} onClick={togglePresentation} title="Presentation mode (P)">
            <Icon name="present" size={15} /> <span className="@max-[1220px]:sr-only">Presentation</span>
          </button>
        )}
      </div>
    </header>
  );
}

/* ------------------------------ step header ------------------------------ */
/** Where we are, in one glance. The explanation itself lives in the tabs below. */
export function StepHeader() {
  const { frame, frames, index } = useFrame();
  const presentation = useLab((s) => s.presentation);
  if (!frame) return null;
  const col = signalColor(frame.signal);
  return (
    <header className="shrink-0 px-0.5">
      <div className="flex items-center justify-between gap-2">
        <span className="num text-[11.5px] text-ink-3">Step {index + 1} of {frames.length} · t = {frame.clockTick}</span>
        {/* status badge: dot plus soft tint, after 21st.dev's Status component (@diceui) */}
        <span className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11.5px] font-medium" style={{ color: col, borderColor: `${col}55`, background: `${col}14` }}>
          <SignalDot signal={frame.signal} />
          {signalLabel[frame.signal]}
        </span>
      </div>
      <h2 className="mt-1 font-display font-semibold leading-snug text-ink [text-wrap:balance]" style={{ fontSize: presentation ? 21 : 16 }}>{frame.title}</h2>
    </header>
  );
}

/* ------------------------------ stage overlay ------------------------------ */
export function StageOverlay() {
  const algoId = useLab((s) => s.algoId);
  const camera = useLab((s) => s.camera);
  const presentation = useLab((s) => s.presentation);
  if (!algoId) return null;
  const algo = ALGOS[algoId];
  const mod = moduleOf(algoId);
  const legend = [['#38BDF8', 'Executing', 'Run'], ['#F59E0B', 'Waiting / request', 'Wait'], ['#10B981', 'Allocated / safe', 'Safe'], ['#F43F5E', 'Deadlock / fault', 'Fault']] as const;
  return (
    <>
      <div data-hud-obstacle className="pointer-events-none absolute left-4 top-3 z-30 w-fit max-w-[46%] @max-[640px]:left-3 @max-[640px]:top-2 @max-[640px]:max-w-[calc(100%-24px)]">
        <div className="font-display text-[11.5px] text-ink-3 @max-[640px]:hidden">M{mod.n} · {mod.title}</div>
        <div className="font-display font-semibold text-ink" style={{ fontSize: presentation ? 24 : 18 }}>{algo.label}</div>
        {!presentation && <div className="mt-0.5 text-[11px] text-ink-3 @max-[640px]:hidden">{camera === 'iso' ? 'Drag to orbit · scroll to zoom · right-drag to pan' : 'Top-down whiteboard · drag to pan · scroll to zoom'}</div>}
      </div>
      <ul data-hud-obstacle className={`pointer-events-none absolute right-4 top-3 z-30 space-y-1 rounded-lg border border-line bg-obsidian/70 px-2.5 py-1.5 backdrop-blur @max-[640px]:left-3 @max-[640px]:right-auto ${presentation ? '@max-[640px]:top-12' : '@max-[640px]:top-9'} @max-[640px]:flex @max-[640px]:gap-2.5 @max-[640px]:space-y-0 @max-[640px]:px-2 @max-[640px]:py-1`} aria-label="Colour legend">
        {legend.map(([c, l, short]) => (
          <li key={l} className="flex items-center gap-2 text-[11px] text-ink-2 @max-[640px]:gap-1 @max-[640px]:text-[10px]">
            <span className="h-2 w-2 rounded-full" style={{ background: c }} />
            <span className="@max-[640px]:sr-only">{l}</span>
            <span className="hidden @max-[640px]:inline" aria-hidden="true">{short}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/* ------------------------------ deadlock recovery ------------------------------ */
/** On-stage lever for the resource-allocation graph: break one hold and watch the ring open. */
export function PreemptControl() {
  const algoId = useLab((s) => s.algoId);
  const params = useLab((s) => (s.algoId === 'rag' ? (s.params.rag as RagParams) : null));
  const setParams = useLab((s) => s.setParams);
  const { frame } = useFrame();
  if (algoId !== 'rag' || !params || !frame) return null;
  const preempted = preemptedVictim(params) !== null;
  const victim = !preempted && (frame.state as RagState).status === 'deadlock' ? choosePreemption(frame.state as RagState) : null;
  if (!preempted && !victim) return null;
  return (
    <div data-hud-obstacle className="absolute bottom-[84px] left-1/2 z-30 w-max max-w-[calc(100%-16px)] -translate-x-1/2 @max-[560px]:bottom-[104px] @max-[560px]:left-auto @max-[560px]:right-2 @max-[560px]:translate-x-0">
      <button
        type="button"
        className={`btn !h-10 !px-4 !text-[13px] @max-[560px]:!h-8 @max-[560px]:!px-2.5 @max-[560px]:!text-[11.5px] shadow-[0_10px_30px_rgba(0,0,0,0.5)] ${victim ? '!border-fault/70 !bg-[#2a0f18] !text-[#ffe1e6] hover:!bg-[#3a1220]' : '!bg-panel-2'}`}
        onClick={() => setParams(victim ? withPreemption(params, victim) : withoutPreemption(params), { jumpToEnd: true })}
      >
        <span className="@max-[560px]:hidden">{victim ? 'Simulate preemption (break deadlock)' : 'Restore the deadlock'}</span>
        <span className="hidden @max-[560px]:inline">{victim ? 'Break deadlock' : 'Restore'}</span>
      </button>
    </div>
  );
}

/* ------------------------------ time-travel dock ------------------------------ */
export function Dock() {
  const { frames, index, playing, speed } = useLab();
  const { step, seek, togglePlay, setSpeed } = useLab.getState();
  const last = Math.max(0, frames.length - 1);
  const pct = last ? (index / last) * 100 : 0;
  const btn = 'btn btn-icon !h-9 !w-9';
  const jump = `${btn} @max-[400px]:!hidden`;
  return (
    <div data-hud-obstacle role="group" aria-label="Time-travel dock" className="absolute bottom-4 left-1/2 z-40 flex w-[min(780px,calc(100%-32px))] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 @max-[560px]:bottom-2 @max-[560px]:w-[calc(100%-12px)] @max-[560px]:gap-1 @max-[560px]:px-1.5 rounded-xl border border-line-strong bg-[#0d0f15]/90 px-2.5 py-2 shadow-[0_14px_44px_rgba(0,0,0,0.55)] backdrop-blur-md">
      <button className={jump} aria-label="First frame" title="First frame (Home)" onClick={() => seek(0)} disabled={index === 0}><Icon name="first" /></button>
      <button className={btn} aria-label="Step backward" title="Step backward (←)" onClick={() => step(-1)} disabled={index === 0}><Icon name="prev" /></button>
      <button
        className="btn btn-icon !h-9 !w-11 !border-run/50 !bg-run/15 !text-[#cdeefd] hover:!bg-run/25"
        aria-label={playing ? 'Pause' : 'Play'} title={playing ? 'Pause (Space)' : 'Play (Space)'} onClick={togglePlay} data-on={playing}
      >
        <Icon name={playing ? 'pause' : 'play'} size={18} />
      </button>
      <button className={btn} aria-label="Step forward" title="Step forward (→)" onClick={() => step(1)} disabled={index >= last}><Icon name="next" /></button>
      <button className={jump} aria-label="Last frame" title="Last frame (End)" onClick={() => seek(last)} disabled={index >= last}><Icon name="last" /></button>
      <div className="mx-1.5 min-w-0 flex-1 @max-[560px]:order-first @max-[560px]:basis-full">
        <input
          type="range" className="slider" min={0} max={last} step={1} value={index} aria-label="Frame scrubber"
          aria-valuetext={`Frame ${index + 1} of ${frames.length}`} style={{ ['--pct' as string]: `${pct}%` }}
          onChange={(e) => seek(Number(e.target.value))}
        />
      </div>
      <span className="num w-[62px] @max-[400px]:w-auto shrink-0 whitespace-nowrap text-center text-[12px] text-ink-2">{String(index + 1).padStart(2, '0')}<span className="text-ink-3"> / {String(frames.length).padStart(2, '0')}</span></span>
      <Segmented<Speed> label="Playback speed" size="sm" value={speed} onChange={setSpeed} options={[{ value: 0.5, label: '0.5x' }, { value: 1, label: '1x' }, { value: 2, label: '2x' }]} />
      <div className="ml-1 hidden items-center gap-1 text-[10.5px] text-ink-3 2xl:flex"><kbd>Space</kbd><kbd>←</kbd><kbd>→</kbd></div>
    </div>
  );
}

/* ------------------------------ custom input drawer ------------------------------ */
export function Drawer() {
  const open = useLab((s) => s.drawerOpen);
  const algoId = useLab((s) => s.algoId);
  const params = useLab((s) => (s.algoId ? s.params[s.algoId] : null));
  const presentation = useLab((s) => s.presentation);
  const { setDrawer, setParams, applyPreset } = useLab.getState();
  const presetId = useLab((s) => (s.algoId ? s.presetId[s.algoId] : undefined));

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setDrawer(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, setDrawer]);

  if (!algoId || !params) return null;
  const view = VIEWS[algoId];
  const Editor = view.Editor;
  return (
    <AnimatePresence>
      {open && !presentation && (
        <motion.aside
          key="drawer" role="dialog" aria-label={`Custom input: ${view.editorTitle}`}
          initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.2, ease: 'easeOut' }}
          className="absolute left-3 top-[72px] z-50 flex max-h-[calc(100%-168px)] w-[min(640px,calc(100%-24px))] flex-col @max-[640px]:left-1.5 @max-[640px]:top-1.5 @max-[640px]:max-h-[calc(100%-12px)] @max-[640px]:w-[calc(100%-12px)] overflow-hidden rounded-xl border border-line-strong bg-[#0d0f15]/95 shadow-[0_24px_70px_rgba(0,0,0,0.65)] backdrop-blur-md"
        >
          <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
            <div>
              <h2 className="font-display text-[14px] font-semibold">Custom input</h2>
              <p className="text-[11.5px] text-ink-3">{view.editorTitle} · changes rebuild every frame instantly</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button className="btn" onClick={() => applyPreset(presetId ?? ALGOS[algoId].presets[0]!.id)}>Reset to preset</button>
              <button className="btn btn-icon" aria-label="Close custom input" onClick={() => setDrawer(false)}><Icon name="close" /></button>
            </div>
          </header>
          <div className="scroll-y min-h-0 flex-1 overflow-x-auto px-4 py-3">
            <Editor params={params} setParams={setParams} />
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------ phase 2 stub ------------------------------ */
export function StubView() {
  const moduleId = useLab((s) => s.moduleId);
  const m = MODULES.find((x) => x.id === moduleId)!;
  return (
    <div className="micro-grid relative grid h-full place-items-center overflow-auto p-6">
      <div className="panel w-[min(720px,100%)] p-6">
        <span className="num inline-flex items-center gap-2 rounded-md border border-wait/50 bg-wait/10 px-2 py-0.5 text-[12px] text-wait"><SignalDot signal="wait" pulse /> Phase 2 // Ready</span>
        <h1 className="mt-3 font-display text-[28px] font-semibold leading-tight">{m.n}. {m.title}</h1>
        <p className="mt-1 text-[13px] text-ink-3">Operating System Concepts · {m.chapters}</p>
        <p className="mt-4 max-w-xl text-[14px] leading-relaxed text-ink-2">
          The router, sidebar slot, snapshot engine and stage layout for this module are already wired. Phase 2 plugs in as one more
          <span className="mono"> AlgoMeta</span> registration (pure <span className="mono">params → SimulationFrame[]</span>) plus an R3F scene and a telemetry panel.
        </p>
        <ul className="mt-4 space-y-1.5 text-[13px] text-ink-2">
          {m.planned?.map((p) => <li key={p} className="flex gap-2"><span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-ink-3" />{p}</li>)}
        </ul>
        <pre className="mono mt-5 overflow-auto rounded-lg border border-line bg-black/40 p-3 text-[11.5px] leading-relaxed text-ink-2">{`// src/engine/registry.ts
ALGOS.${m.id}_example = {
  module: '${m.id}', presets,
  build: (params) => SimulationFrame[]   // deterministic, immutable
}`}</pre>
        <button className="btn mt-5" onClick={() => useLab.getState().selectModule('m1')}>Back to Module 1</button>
      </div>
    </div>
  );
}

/* ------------------------------ error boundary ------------------------------ */
export class StageBoundary extends Component<{ children: ReactNode }, { err: string | null }> {
  state = { err: null as string | null };
  static getDerivedStateFromError(e: Error) { return { err: e.message }; }
  render() {
    if (this.state.err) {
      return (
        <div className="grid h-full place-items-center p-6 text-center">
          <div className="panel max-w-md p-5">
            <p className="font-display text-[15px] font-semibold text-fault">3D stage unavailable</p>
            <p className="mt-1 text-[12.5px] text-ink-2">{this.state.err}. Telemetry, narration and time-travel still work; try a browser with WebGL enabled.</p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

import { useEffect, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { Stage } from '@/scene/Stage';
import { LabelLayer } from '@/scene/labels';
import { useLab, useFrame, parseHash } from '@/store/lab';
import { VIEWS } from '@/views';
import { Dock, Drawer, PreemptControl, Sidebar, StageBoundary, StageOverlay, StepHeader, StubView, TopBar } from '@/components/Shell';
import { ConceptView, KernelLog } from '@/components/learn/ConceptView';
import { Primer } from '@/components/learn/Primer';
import { Tabs } from '@/components/learn/Tabs';
import { MetricStrip } from '@/components/telemetry/common';

function usePlayback() {
  const playing = useLab((s) => s.playing);
  const speed = useLab((s) => s.speed);
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => useLab.getState().step(1), 1000 / speed);
    return () => clearInterval(id);
  }, [playing, speed]);
}

function useKeyboard() {
  useEffect(() => {
    const isField = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      return tag === 'INPUT' && (el as HTMLInputElement).type !== 'range' ? true : tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable || ['listbox', 'tab'].includes(el.getAttribute('role') ?? '');
    };
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isField(e.target)) return;
      const st = useLab.getState();
      if (!st.algoId || st.primerOpen) return;
      const stop = () => { e.preventDefault(); e.stopPropagation(); };
      switch (e.key) {
        case ' ': stop(); st.togglePlay(); break;
        case 'ArrowRight': case 'PageDown': stop(); st.step(1); break;
        case 'ArrowLeft': case 'PageUp': stop(); st.step(-1); break;
        case 'Home': stop(); st.seek(0); break;
        case 'End': stop(); st.seek(st.frames.length - 1); break;
        case 'p': case 'P': stop(); st.togglePresentation(); break;
        case 'v': case 'V': stop(); st.setCamera(st.camera === 'iso' ? 'top' : 'iso'); break;
        case 'Escape': if (st.presentation) { stop(); st.togglePresentation(); } break;
      }
    };
    // Space on a focused button would otherwise also "click" it on key-up.
    const up = (e: KeyboardEvent) => {
      if (e.key === ' ' && !isField(e.target) && useLab.getState().algoId && !useLab.getState().primerOpen) { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    return () => { window.removeEventListener('keydown', down, true); window.removeEventListener('keyup', up, true); };
  }, []);
}

function useHashRouter() {
  useEffect(() => {
    const on = () => {
      const { m, a } = parseHash();
      const st = useLab.getState();
      if (a && a !== st.algoId) st.selectAlgo(a);
      else if (!a && st.algoId) st.selectModule(m);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
}

function StageArea() {
  const { frame, frames, index } = useFrame();
  const algoId = useLab((s) => s.algoId)!;
  const params = useLab((s) => s.params[algoId]);
  const camera = useLab((s) => s.camera);
  const view = VIEWS[algoId];
  if (!frame) return null;
  const Scene = view.scene.Scene;
  return (
    <StageBoundary>
      <Stage view={view.scene.view} mode={camera} focus={frame.highlights.cameraFocusTarget}>
        <Scene frame={frame} frames={frames} index={index} params={params} mode={camera} />
      </Stage>
    </StageBoundary>
  );
}

function TelemetryPanel() {
  const { frame, frames, index } = useFrame();
  const algoId = useLab((s) => s.algoId)!;
  const params = useLab((s) => s.params[algoId]);
  const presentation = useLab((s) => s.presentation);
  const setParams = useLab((s) => s.setParams);
  const [tab, setTab] = useState<'concept' | 'data'>('concept');
  if (!frame) return null;
  const Panel = VIEWS[algoId].Panel;
  return (
    <aside aria-label="Lesson and telemetry" className="flex min-h-0 min-w-0 flex-col gap-2.5 border-l border-line bg-panel p-3">
      <StepHeader />
      <Tabs idBase="lesson" label="Explanation view" value={tab} onChange={setTab} items={[{ value: 'concept', label: 'Concept & Intuition' }, { value: 'data', label: 'Matrices & Kernel Log' }]} />
      <div role="tabpanel" id="lesson-panel" aria-labelledby={`lesson-tab-${tab}`} className="scroll-y relative -mr-1.5 min-h-0 flex-1 pr-1.5">
        {tab === 'concept' ? (
          <ConceptView />
        ) : (
          <div className="flex flex-col gap-2.5">
            <MetricStrip metrics={frame.metrics} />
            <Panel frame={frame} frames={frames} index={index} params={params} setParams={setParams} presentation={presentation} />
            <KernelLog frames={frames} index={index} />
          </div>
        )}
      </div>
    </aside>
  );
}

export default function App() {
  usePlayback();
  useKeyboard();
  useHashRouter();
  const algoId = useLab((s) => s.algoId);
  const presentation = useLab((s) => s.presentation);

  return (
    <MotionConfig reducedMotion="user">
    <div className="flex h-full w-full bg-obsidian" data-presentation={presentation}>
      {!presentation && <Sidebar />}
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        {algoId ? (
          <main className={`grid min-h-0 flex-1 grid-rows-[minmax(0,1.15fr)_minmax(0,1fr)] lg:grid-rows-1 ${presentation ? 'lg:grid-cols-[minmax(0,2.85fr)_minmax(0,1fr)]' : 'lg:grid-cols-[minmax(0,7fr)_minmax(340px,3fr)]'}`}>
            <section aria-label="Interactive 3D stage" className="@container relative min-h-0 min-w-0 overflow-hidden bg-obsidian">
              <StageArea />
              <LabelLayer />
              <StageOverlay />
              <PreemptControl />
              <Drawer />
              <Dock />
            </section>
            <TelemetryPanel />
          </main>
        ) : (
          <main className="min-h-0 flex-1"><StubView /></main>
        )}
      </div>
      <Primer />
    </div>
    </MotionConfig>
  );
}

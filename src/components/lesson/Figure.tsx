/** The interactive figure: stage, on-canvas play and reset, full-width scrubber and step buttons. */
import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import type { AlgoId } from '@/engine/types';
import { useFrame, useLab, type Speed } from '@/store/lab';
import { useSite } from '@/store/site';
import { Stage } from '@/scene/Stage';
import { LabelLayer } from '@/scene/labels';
import { VIEWS } from '@/views';
import { Icon, Segmented } from '../ui';

class StageBoundary extends Component<{ children: ReactNode }, { err: string | null }> {
  state = { err: null as string | null };
  static getDerivedStateFromError(e: Error) { return { err: e.message }; }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="grid h-full place-items-center p-6 text-center">
        <p className="max-w-md text-[14px] text-ink-2"><strong className="text-fault">The 3D stage could not start.</strong> {this.state.err}. The steps and tables below still work; a browser with WebGL enabled will show the figure.</p>
      </div>
    );
  }
}

function Scene({ algo, active, zoomable }: { algo: AlgoId; active: boolean; zoomable: boolean }) {
  const { frame, frames, index } = useFrame();
  const params = useLab((s) => s.params[algo]);
  const camera = useLab((s) => s.camera);
  const theme = useSite((s) => s.theme);
  if (!frame) return null;
  const { Scene: Body, view } = VIEWS[algo].scene;
  return (
    <Stage view={view} mode={camera} focus={frame.highlights.cameraFocusTarget} theme={theme} active={active} zoomable={zoomable}>
      <Body frame={frame} frames={frames} index={index} params={params} mode={camera} />
    </Stage>
  );
}

const overlay = 'btn !bg-surface/85 backdrop-blur';

export function Figure({ algo }: { algo: AlgoId }) {
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(true);
  const [full, setFull] = useState(false);
  const index = useLab((s) => s.index);
  const last = useLab((s) => Math.max(0, s.frames.length - 1));
  const playing = useLab((s) => s.playing);
  const speed = useLab((s) => s.speed);
  const camera = useLab((s) => s.camera);
  const { step, seek, togglePlay, setPlaying, setSpeed, setCamera } = useLab.getState();

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setActive(!!e?.isIntersecting), { rootMargin: '200px' });
    io.observe(el);
    const fs = () => setFull(document.fullscreenElement === el);
    document.addEventListener('fullscreenchange', fs);
    return () => { io.disconnect(); document.removeEventListener('fullscreenchange', fs); };
  }, []);

  /* Keys work while the figure has focus, so Space and arrows still scroll the article elsewhere. */
  const onKey = (e: React.KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const el = e.target as HTMLElement;
    const onControl = el.closest('button, [role="radio"]');
    const onRange = el.matches('input[type="range"]');
    if (e.key === ' ' && !onControl) togglePlay();
    else if (e.key === 'ArrowRight' && !onRange && !onControl) step(1);
    else if (e.key === 'ArrowLeft' && !onRange && !onControl) step(-1);
    else if (e.key === 'Home' && !onRange) seek(0);
    else if (e.key === 'End' && !onRange) seek(last);
    else return;
    e.preventDefault();
  };

  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root.current?.requestFullscreen?.();
  };

  return (
    <div
      ref={root} role="group" tabIndex={0} onKeyDown={onKey}
      aria-label="Interactive figure. Space plays or pauses, the arrow keys step."
      className={`panel flex flex-col overflow-hidden ${full ? '!rounded-none bg-surface' : ''}`}
    >
      <div className={`relative bg-stage ${full ? 'min-h-0 flex-1' : 'h-[clamp(340px,62vw,540px)]'}`}>
        <StageBoundary>
          <Scene algo={algo} active={active} zoomable={full} />
        </StageBoundary>
        <LabelLayer />
        <div data-hud-obstacle className="absolute bottom-3 left-3 z-30 flex gap-2">
          <button type="button" className="btn btn-primary" onClick={togglePlay}>
            <Icon name={playing ? 'pause' : 'play'} /> {playing ? 'Pause' : 'Play'}
          </button>
          <button type="button" className={overlay} onClick={() => { setPlaying(false); seek(0); }} disabled={index === 0 && !playing}>
            <Icon name="reset" /> Reset
          </button>
        </div>
        <div data-hud-obstacle className="absolute right-3 top-3 z-30 flex gap-2">
          <button type="button" className={`${overlay} btn-icon`} aria-pressed={camera === 'top'} aria-label="Top-down view" title={camera === 'top' ? 'Back to 3D view' : 'Top-down view'} onClick={() => setCamera(camera === 'iso' ? 'top' : 'iso')}>
            <Icon name={camera === 'iso' ? 'grid' : 'cube'} />
          </button>
          <button type="button" className={`${overlay} btn-icon`} aria-label={full ? 'Leave full screen' : 'Full screen'} title={full ? 'Leave full screen' : 'Full screen'} onClick={toggleFull}>
            <Icon name={full ? 'shrink' : 'expand'} />
          </button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line px-3 py-2.5">
        <button type="button" className="btn btn-icon" aria-label="Step backward" onClick={() => step(-1)} disabled={index === 0}><Icon name="prev" /></button>
        <input
          type="range" className="slider min-w-0 flex-1 basis-40" min={0} max={last} step={1} value={index} aria-label="Simulation step"
          aria-valuetext={`Step ${index + 1} of ${last + 1}`} style={{ ['--pct' as string]: `${last ? (index / last) * 100 : 0}%` }}
          onChange={(e) => seek(Number(e.target.value))}
        />
        <button type="button" className="btn btn-icon" aria-label="Step forward" onClick={() => step(1)} disabled={index >= last}><Icon name="next" /></button>
        <span className="num w-[72px] text-center text-[13px] text-ink-2">{index + 1} / {last + 1}</span>
        <Segmented<Speed> label="Playback speed" size="sm" value={speed} onChange={setSpeed} options={[{ value: 0.5, label: '0.5×' }, { value: 1, label: '1×' }, { value: 2, label: '2×' }]} />
      </div>
    </div>
  );
}

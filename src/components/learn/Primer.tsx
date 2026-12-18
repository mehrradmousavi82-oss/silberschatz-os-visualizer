/**
 * "How it works": a 30-second visual primer per algorithm, shown in a slide-over sheet.
 * Sheet behaviour (scrim, spring, focus trap, Escape, focus return) adapted from the 21st.dev
 * "Drawer" by @ddoemonn: https://21st.dev/@ddoemonn/components/drawer
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ALGOS } from '@/engine/registry';
import type { AlgoId } from '@/engine/types';
import { useLab } from '@/store/lab';
import { Icon } from '../ui';
import { PRIMERS } from './diagrams';

function Sheet({ open, onClose, title, subtitle, children }: { open: boolean; onClose: () => void; title: string; subtitle: string; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return; }
      if (e.key !== 'Tab' || !panel.current) return;
      const f = panel.current.querySelectorAll<HTMLElement>('button, [href], input, [tabindex]:not([tabindex="-1"])');
      if (!f.length) return;
      const first = f[0]!;
      const last = f[f.length - 1]!;
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('keydown', key, true); before?.focus(); };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex justify-end">
          <motion.div
            aria-hidden="true" className="absolute inset-0 bg-black/60" onClick={onClose}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
          />
          <motion.div
            ref={panel} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}
            initial={reduced ? { opacity: 0 } : { x: '100%' }} animate={reduced ? { opacity: 1 } : { x: 0 }} exit={reduced ? { opacity: 0 } : { x: '100%' }}
            transition={reduced ? { duration: 0.15 } : { type: 'spring', stiffness: 150, damping: 27 }}
            className="relative flex h-full w-[min(520px,100%)] flex-col border-l border-line-strong bg-panel shadow-[-30px_0_80px_rgba(0,0,0,0.55)] focus-visible:-outline-offset-2"
          >
            <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-3.5">
              <div className="min-w-0">
                <h2 className="font-display text-[18px] font-semibold leading-tight text-ink">{title}</h2>
                <p className="mt-0.5 text-[12px] text-ink-3">{subtitle}</p>
              </div>
              <button type="button" className="btn btn-icon shrink-0" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
            </header>
            <div className="scroll-y min-h-0 flex-1 overscroll-contain px-5 py-4">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function Primer() {
  const open = useLab((s) => s.primerOpen);
  const algoId = useLab((s) => s.algoId) as AlgoId | null;
  const setPrimer = useLab((s) => s.setPrimer);
  if (!algoId) return null;
  const algo = ALGOS[algoId];
  const p = PRIMERS[algoId];
  const close = () => setPrimer(false);
  return (
    <Sheet open={open} onClose={close} title={`How ${algo.label} works`} subtitle={`Operating System Concepts, ${algo.chapter}. About 30 seconds.`}>
      <p className="text-[14.5px] leading-relaxed text-ink [text-wrap:pretty]">{p.idea}</p>
      <figure className="mt-4 rounded-xl border border-line bg-obsidian p-3">{p.diagram}</figure>
      <ol className="mt-4 space-y-2.5">
        {p.steps.map((s, i) => (
          <li key={s} className="flex gap-3">
            <span className="num grid h-6 w-6 shrink-0 place-items-center rounded-full border border-line-strong text-[11.5px] text-ink-2" aria-hidden="true">{i + 1}</span>
            <span className="pt-0.5 text-[13.5px] leading-snug text-ink-2">{s}</span>
          </li>
        ))}
      </ol>
      <div className="mt-4 rounded-xl border border-line bg-panel-2 p-3">
        <h3 className="font-display text-[13px] font-semibold text-ink">Exam trap</h3>
        <p className="mt-1 text-[12.5px] leading-relaxed text-ink-2">{p.trap}</p>
      </div>
      <button type="button" className="btn mt-4 !h-9 w-full justify-center !border-run/50 !bg-run/15" onClick={() => { close(); const st = useLab.getState(); st.seek(0); st.setPlaying(true); }}>
        <Icon name="play" size={14} /> Watch it step by step
      </button>
    </Sheet>
  );
}

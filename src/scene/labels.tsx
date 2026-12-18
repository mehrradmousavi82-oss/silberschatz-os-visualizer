import { useEffect, useRef, type ReactNode } from 'react';
import { create } from 'zustand';

/**
 * DOM HUD labels for the 3D stage.
 *
 * Tags inside the R3F tree register their content here and publish a projected screen position
 * every frame; <LabelLayer/> (ordinary React DOM, outside the Canvas) renders them as crisp text
 * and moves them with transforms, so labels stay sharp and never trigger React re-renders per frame.
 */
export interface LabelItem {
  children: ReactNode;
  tone?: 'run' | 'wait' | 'ok' | 'fault';
  big?: boolean;
  ghost?: boolean;
}

interface LabelStore {
  items: Record<string, LabelItem>;
  upsert: (id: string, item: LabelItem) => void;
  remove: (id: string) => void;
}

export const useLabels = create<LabelStore>((set) => ({
  items: {},
  upsert: (id, item) => set((s) => ({ items: { ...s.items, [id]: item } })),
  remove: (id) => set((s) => {
    if (!(id in s.items)) return s;
    const next = { ...s.items };
    delete next[id];
    return { items: next };
  }),
}));

export const labelPos = new Map<string, { x: number; y: number; visible: boolean }>();

export function LabelLayer() {
  const items = useLabels((s) => s.items);
  const els = useRef(new Map<string, HTMLDivElement>());

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      els.current.forEach((el, id) => {
        const p = labelPos.get(id);
        if (!p || !p.visible) {
          el.style.visibility = 'hidden';
          return;
        }
        el.style.visibility = 'visible';
        el.style.transform = `translate3d(${Math.round(p.x)}px, ${Math.round(p.y)}px, 0) translate(-50%, -50%)`;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden" aria-hidden="true">
      {Object.entries(items).map(([id, it]) => (
        <div
          key={id}
          ref={(el) => { if (el) els.current.set(id, el); else els.current.delete(id); }}
          className={`hud absolute left-0 top-0 ${it.big ? 'hud-lg' : ''} ${it.ghost ? 'hud-ghost' : ''}`}
          data-tone={it.tone}
          style={{ visibility: 'hidden' }}
        >
          {it.children}
        </div>
      ))}
    </div>
  );
}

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
  /** Draw a thin leader line back to the object the label belongs to. */
  leader?: boolean;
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

export const labelPos = new Map<string, { x: number; y: number; ax: number; ay: number; visible: boolean }>();

/** Which label wins when two want the same pixels. */
function rank(it?: LabelItem): number {
  if (!it) return -1;
  if (it.big) return 5;
  if (it.tone) return { fault: 4, run: 3, wait: 2, ok: 1.5 }[it.tone];
  return it.ghost ? 0 : 1;
}

interface Box { l: number; t: number; r: number; b: number }
const collides = (a: Box, b: Box) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1;

export function LabelLayer() {
  const items = useLabels((s) => s.items);
  const els = useRef(new Map<string, HTMLDivElement>());
  const root = useRef<HTMLDivElement>(null);
  const lines = useRef(new Map<string, SVGLineElement>());

  useEffect(() => {
    let raf = 0;
    // Greedy placement, most important first: a label that would cover another label or a HUD
    // overlay shifts one row up or down, and is hidden if neither row is free.
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const layer = root.current;
      if (!layer) return;
      const base = layer.getBoundingClientRect();
      const W = base.width;
      const H = base.height;
      const scale = Math.max(0.82, Math.min(1, W / 760));
      const taken: Box[] = Array.from(layer.parentElement?.querySelectorAll('[data-hud-obstacle]') ?? [], (o) => {
        const r = o.getBoundingClientRect();
        return { l: r.left - base.left - 2, t: r.top - base.top - 2, r: r.right - base.left + 2, b: r.bottom - base.top + 2 };
      });
      const current = useLabels.getState().items;
      const order = Array.from(els.current).sort((a, b) => rank(current[b[0]]) - rank(current[a[0]]));
      for (const [id, el] of order) {
        const p = labelPos.get(id);
        const line = lines.current.get(id);
        line?.setAttribute('visibility', 'hidden');
        if (!p || !p.visible || p.x < 0 || p.x > W || p.y < 0 || p.y > H) {
          el.style.visibility = 'hidden';
          continue;
        }
        const w = el.offsetWidth * scale;
        const h = el.offsetHeight * scale;
        const x = Math.round(Math.max(w / 2 + 3, Math.min(W - w / 2 - 3, p.x)));
        const boxAt = (y: number): Box => ({ l: x - w / 2, t: y - h / 2, r: x + w / 2, b: y + h / 2 });
        const y = [p.y, p.y - h - 2, p.y + h + 2]
          .map(Math.round)
          .find((cy) => !taken.some((other) => collides(boxAt(cy), other)));
        if (y === undefined) {
          el.style.visibility = 'hidden';
          continue;
        }
        taken.push(boxAt(y));
        el.style.visibility = 'visible';
        el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(${scale})`;
        const end = p.ay > y ? y + h / 2 : y - h / 2;
        if (line && Math.abs(p.ay - end) > 7) {
          line.setAttribute('visibility', 'visible');
          line.setAttribute('x1', String(Math.round(p.ax)));
          line.setAttribute('y1', String(Math.round(p.ay)));
          line.setAttribute('x2', String(x));
          line.setAttribute('y2', String(Math.round(end)));
        }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div ref={root} className="pointer-events-none absolute inset-0 z-20 overflow-hidden" aria-hidden="true">
      <svg className="absolute inset-0 h-full w-full" fill="none" stroke="var(--ink-3)" strokeOpacity="0.45" strokeWidth="1">
        {Object.entries(items).map(([id, it]) => it.leader && (
          <line key={id} visibility="hidden" ref={(el) => { if (el) lines.current.set(id, el); else lines.current.delete(id); }} />
        ))}
      </svg>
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

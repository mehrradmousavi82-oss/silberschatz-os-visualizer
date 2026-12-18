/**
 * Sliding-pill tabs. Behaviour adapted from 21st.dev "Motion Sliding Tabs" (@shadcnstore):
 * the pill tweens between measured offsets and snaps (no tween) on first paint and resize.
 * https://21st.dev/@shadcnstore/components/motion-sliding-tabs
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface TabItem<T extends string> { value: T; label: string }

export function Tabs<T extends string>({
  value, items, onChange, label, idBase,
}: { value: T; items: TabItem<T>[]; onChange: (v: T) => void; label: string; idBase: string }) {
  const list = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);
  const [animate, setAnimate] = useState(false);

  const measure = () => {
    const el = list.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (el) setPill({ x: el.offsetLeft, w: el.offsetWidth });
  };
  useLayoutEffect(measure, [value]);
  useEffect(() => {
    const ro = new ResizeObserver(() => { setAnimate(false); measure(); });
    if (list.current) ro.observe(list.current);
    return () => ro.disconnect();
  }, []);

  const select = (v: T) => { setAnimate(true); onChange(v); };
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const n = (next + items.length) % items.length;
    select(items[n]!.value);
    list.current?.querySelectorAll<HTMLElement>('[role="tab"]')[n]?.focus();
  };

  return (
    <div ref={list} role="tablist" aria-label={label} className="relative flex shrink-0 rounded-[10px] border border-line bg-black/30 p-[3px]">
      {pill && (
        <span
          aria-hidden="true"
          className="absolute bottom-[3px] left-0 top-[3px] rounded-[7px] border border-white/10 bg-panel-2"
          style={{
            width: pill.w, transform: `translateX(${pill.x}px)`,
            transition: animate ? 'transform 250ms cubic-bezier(0.22,1,0.36,1), width 250ms cubic-bezier(0.22,1,0.36,1)' : 'none',
          }}
        />
      )}
      {items.map((t, i) => (
        <button
          key={t.value} type="button" role="tab" id={`${idBase}-tab-${t.value}`} aria-controls={`${idBase}-panel`}
          aria-selected={t.value === value} tabIndex={t.value === value ? 0 : -1}
          onClick={() => select(t.value)} onKeyDown={(e) => onKey(e, i)}
          className={`relative z-10 h-8 flex-1 truncate rounded-[7px] px-2 text-[12.5px] font-medium transition-colors ${t.value === value ? 'text-ink' : 'text-ink-3 hover:text-ink-2'}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

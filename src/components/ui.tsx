import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import type { Signal } from '@/engine/types';
import { signalColor } from '@/theme';

/* ---------------------------- icons ---------------------------- */
type IconName =
  | 'play' | 'pause' | 'prev' | 'next' | 'first' | 'last' | 'sliders' | 'cube' | 'grid' | 'present'
  | 'chev' | 'cpu' | 'lock' | 'alert' | 'layers' | 'disk' | 'memory' | 'close' | 'plus' | 'trash' | 'check';

const PATHS: Record<IconName, ReactNode> = {
  play: <path d="M6 4.5v11l9-5.5-9-5.5z" fill="currentColor" stroke="none" />,
  pause: <><rect x="5.5" y="4.5" width="3.2" height="11" rx="0.8" fill="currentColor" stroke="none" /><rect x="11.3" y="4.5" width="3.2" height="11" rx="0.8" fill="currentColor" stroke="none" /></>,
  prev: <><path d="M13.5 4.5v11L6 10z" fill="currentColor" stroke="none" /><path d="M4.5 4.5v11" /></>,
  next: <><path d="M6.5 4.5v11L14 10z" fill="currentColor" stroke="none" /><path d="M15.5 4.5v11" /></>,
  first: <><path d="M4.5 4.5v11M15 5l-7 5 7 5z" /></>,
  last: <><path d="M15.5 4.5v11M5 5l7 5-7 5z" /></>,
  sliders: <path d="M4 6h7m4 0h1M4 14h1m4 0h7M11 4v4m-2 4v4" />,
  cube: <path d="M10 2.5l6.5 3.7v7.6L10 17.5l-6.5-3.7V6.2L10 2.5zm0 7.5l6.5-3.8M10 10v7.5M10 10L3.5 6.2" />,
  grid: <path d="M3.5 3.5h13v13h-13zM3.5 10h13M10 3.5v13" />,
  present: <path d="M3 4h14v9H3zM10 13v3.5M7 16.5h6" />,
  chev: <path d="M5 8l5 5 5-5" />,
  cpu: <path d="M6 6h8v8H6zM8 2.5v3.5M12 2.5v3.5M8 14v3.5M12 14v3.5M2.5 8h3.5M2.5 12h3.5M14 8h3.5M14 12h3.5" />,
  lock: <path d="M5.5 9h9v7h-9zM7.5 9V6.5a2.5 2.5 0 015 0V9" />,
  alert: <path d="M10 3.5l7 12.5H3L10 3.5zM10 8.5v3.2M10 13.6v.1" />,
  layers: <path d="M10 3l7 3.7-7 3.7-7-3.7L10 3zm-7 7.3l7 3.7 7-3.7M3 13.6l7 3.7 7-3.7" />,
  disk: <path d="M10 3a7 7 0 100 14 7 7 0 000-14zm0 5a2 2 0 100 4 2 2 0 000-4z" />,
  memory: <path d="M3 6.5h14v7H3zM6 6.5v7M9 6.5v7M12 6.5v7M15 6.5v7M5 16.5v-3M10 16.5v-3M15 16.5v-3" />,
  close: <path d="M5 5l10 10M15 5L5 15" />,
  plus: <path d="M10 4.5v11M4.5 10h11" />,
  trash: <path d="M4.5 6h11M8 6V4h4v2M6 6l.7 10h6.6L14 6" />,
  check: <path d="M4.5 10.5l3.5 3.5 7.5-8" />,
};

export function Icon({ name, size = 16, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor"
      strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}
    >
      {PATHS[name]}
    </svg>
  );
}

/* ------------------------ segmented control ------------------------ */
export interface SegOption<T extends string | number> { value: T; label: ReactNode; title?: string; disabled?: boolean }

export function Segmented<T extends string | number>({
  value, options, onChange, label, size = 'md', className = '',
}: {
  value: T; options: SegOption<T>[]; onChange: (v: T) => void; label: string; size?: 'sm' | 'md'; className?: string;
}) {
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    const n = (i + d + options.length) % options.length;
    const o = options[n]!;
    if (!o.disabled) { onChange(o.value); refs.current[n]?.focus(); }
  };
  return (
    <div
      role="radiogroup" aria-label={label}
      className={`relative inline-flex items-center gap-0.5 rounded-[9px] border border-line bg-black/30 p-0.5 ${className}`}
    >
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)} ref={(el) => { refs.current[i] = el; }}
            role="radio" aria-checked={on} tabIndex={on ? 0 : -1} disabled={o.disabled} title={o.title}
            onClick={() => onChange(o.value)} onKeyDown={(e) => onKey(e, i)}
            className={`relative z-10 whitespace-nowrap rounded-[7px] font-medium transition-colors ${size === 'sm' ? 'h-6 px-2 text-[11.5px]' : 'h-7 px-2.5 text-[12px]'} ${on ? 'text-ink' : 'text-ink-3 hover:text-ink-2'} disabled:opacity-40`}
          >
            {on && (
              <motion.span
                layoutId={`seg-${id}`} transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                className="absolute inset-0 -z-10 rounded-[7px] border border-white/10 bg-white/10 shadow-[0_1px_0_rgba(255,255,255,0.06)_inset]"
              />
            )}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------ slider ------------------------------ */
export function Slider({
  label, value, min, max, step = 1, onChange, format, unit, accent,
}: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void;
  format?: (v: number) => string; unit?: string; accent?: string;
}) {
  const id = useId();
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="min-w-0">
      <div className="mb-0.5 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-[12px] text-ink-2">{label}</label>
        <output htmlFor={id} className="num text-[13px] font-medium text-ink">
          {format ? format(value) : value}{unit}
        </output>
      </div>
      <input
        id={id} type="range" className="slider" min={min} max={max} step={step} value={value}
        style={{ ['--pct' as string]: `${pct}%`, ...(accent ? { ['--run' as string]: accent } : {}) }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

/* ------------------------------ select ------------------------------ */
export interface SelectOption { value: string; label: ReactNode; hint?: ReactNode; group?: string }

export function Select({
  value, options, onChange, label, prefix, width = 220, placeholder, align = 'left', menuWidth,
}: {
  value: string | null; options: SelectOption[]; onChange: (v: string) => void; label: string;
  prefix?: ReactNode; width?: number; placeholder?: string; align?: 'left' | 'right'; menuWidth?: number;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [shift, setShift] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();
  const cur = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', down);
    return () => document.removeEventListener('pointerdown', down);
  }, [open]);

  const openMenu = () => {
    // Slide the menu left when it would leave the window.
    const left = root.current?.getBoundingClientRect().left ?? 0;
    const menu = Math.min(menuWidth ?? width, window.innerWidth - 16);
    setShift(Math.min(0, window.innerWidth - 8 - (left + menu)));
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openMenu(); }
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); setActive((a) => Math.min(options.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
    else if (e.key === 'End') { e.preventDefault(); setActive(options.length - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const o = options[active]; if (o) { onChange(o.value); setOpen(false); } }
    else if (e.key === 'Tab') setOpen(false);
  };

  return (
    <div ref={root} className="relative min-w-0" style={{ flex: '1 1 120px', maxWidth: width }}>
      <button
        type="button" aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined} aria-label={label}
        onClick={() => (open ? setOpen(false) : openMenu())} onKeyDown={onKey}
        className="btn w-full justify-between gap-2 px-2.5 text-left"
      >
        <span className="flex min-w-0 items-center gap-2">
          {prefix}
          <span className="truncate">{cur ? cur.label : placeholder}</span>
        </span>
        <Icon name="chev" size={14} className={`shrink-0 text-ink-3 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul
          id={listId} role="listbox" aria-label={label}
          className={`absolute z-50 mt-1 max-h-[60vh] overflow-auto rounded-[10px] border border-line-strong bg-[#0d0f15] p-1 shadow-[0_18px_50px_rgba(0,0,0,0.6)] ${align === 'right' ? 'right-0' : 'left-0'}`}
          style={{ width: `min(${menuWidth ?? width}px, calc(100vw - 16px))`, marginLeft: align === 'right' ? undefined : shift }}
        >
          {options.map((o, i) => (
            <li
              key={o.value} role="option" aria-selected={o.value === value}
              onPointerEnter={() => setActive(i)} onClick={() => { onChange(o.value); setOpen(false); }}
              className={`cursor-pointer rounded-md px-2.5 py-1.5 ${i === active ? 'bg-white/8' : ''}`}
            >
              <div className="flex items-center justify-between gap-3 text-[12.5px] text-ink">
                <span>{o.label}</span>
                {o.value === value && <Icon name="check" size={13} className="text-run" />}
              </div>
              {o.hint && <div className="mt-0.5 text-[11px] leading-snug text-ink-3">{o.hint}</div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------ misc ------------------------------ */
export function SignalDot({ signal, pulse }: { signal: Signal; pulse?: boolean }) {
  return (
    <span
      className={`inline-block h-2 w-2 rounded-full ${pulse ? 'beacon' : ''}`}
      style={{ background: signalColor(signal), boxShadow: `0 0 0 3px ${signalColor(signal)}22` }}
    />
  );
}

export function Section({ title, right, children, className = '' }: { title: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel micro-grid shrink-0 overflow-hidden ${className}`}>
      <header className="flex items-center justify-between gap-2 border-b border-line px-3 py-1.5">
        <h3 className="font-display text-[12px] font-medium tracking-wide text-ink-2">{title}</h3>
        {right}
      </header>
      <div className="overflow-x-auto p-2.5">{children}</div>
    </section>
  );
}

export function NumInput({
  value, onChange, min = 0, max = 999, width = 56, label,
}: { value: number; onChange: (v: number) => void; min?: number; max?: number; width?: number; label: string }) {
  return (
    <input
      type="number" aria-label={label} className="field text-right" style={{ width }} value={value} min={min} max={max}
      onChange={(e) => {
        const v = Number(e.target.value);
        if (!Number.isNaN(v)) onChange(Math.max(min, Math.min(max, Math.round(v))));
      }}
    />
  );
}

export const Chip = ({ children, tone }: { children: ReactNode; tone?: Signal }) => (
  <span
    className="num inline-flex h-[22px] items-center rounded-md border px-1.5 text-[11.5px]"
    style={{
      borderColor: tone ? `${signalColor(tone)}66` : 'rgba(255,255,255,0.1)',
      color: tone ? signalColor(tone) : '#aab1c0',
      background: tone ? `${signalColor(tone)}14` : 'rgba(255,255,255,0.03)',
    }}
  >
    {children}
  </span>
);

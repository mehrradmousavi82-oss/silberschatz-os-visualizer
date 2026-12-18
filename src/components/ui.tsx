import { useId, useRef, type ReactNode } from 'react';
import type { Signal } from '@/engine/types';
import { signalColor, tint } from '@/theme';

/* ---------------------------- icons ---------------------------- */
export type IconName =
  | 'play' | 'pause' | 'prev' | 'next' | 'reset' | 'search' | 'sun' | 'moon' | 'expand' | 'shrink'
  | 'left' | 'right' | 'sliders' | 'cube' | 'grid' | 'chev' | 'close' | 'plus' | 'trash' | 'check' | 'question';

const PATHS: Record<IconName, ReactNode> = {
  play: <path d="M6 4.5v11l9-5.5-9-5.5z" fill="currentColor" stroke="none" />,
  pause: <><rect x="5.5" y="4.5" width="3.2" height="11" rx="0.8" fill="currentColor" stroke="none" /><rect x="11.3" y="4.5" width="3.2" height="11" rx="0.8" fill="currentColor" stroke="none" /></>,
  prev: <><path d="M13.5 4.5v11L6 10z" fill="currentColor" stroke="none" /><path d="M4.5 4.5v11" /></>,
  next: <><path d="M6.5 4.5v11L14 10z" fill="currentColor" stroke="none" /><path d="M15.5 4.5v11" /></>,
  reset: <path d="M4.5 10a5.5 5.5 0 1 0 1.8-4.1M5 3v3.5h3.5" />,
  search: <path d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM13 13l4 4" />,
  sun: <path d="M10 6.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM10 2v2M10 16v2M2 10h2M16 10h2M4.3 4.3l1.5 1.5M14.2 14.2l1.5 1.5M15.7 4.3l-1.5 1.5M5.8 14.2l-1.5 1.5" />,
  moon: <path d="M16 12.2A6.5 6.5 0 0 1 7.8 4a6.5 6.5 0 1 0 8.2 8.2z" />,
  expand: <path d="M4 7.5V4h3.5M12.5 4H16v3.5M16 12.5V16h-3.5M7.5 16H4v-3.5" />,
  shrink: <path d="M7.5 4v3.5H4M16 7.5h-3.5V4M12.5 16v-3.5H16M4 12.5h3.5V16" />,
  left: <path d="M16 10H4.5M9 5l-5 5 5 5" />,
  right: <path d="M4 10h11.5M11 5l5 5-5 5" />,
  sliders: <path d="M4 6h7m4 0h1M4 14h1m4 0h7M11 4v4m-2 4v4" />,
  cube: <path d="M10 2.5l6.5 3.7v7.6L10 17.5l-6.5-3.7V6.2L10 2.5zm0 7.5l6.5-3.8M10 10v7.5M10 10L3.5 6.2" />,
  grid: <path d="M3.5 3.5h13v13h-13zM3.5 10h13M10 3.5v13" />,
  chev: <path d="M5 8l5 5 5-5" />,
  close: <path d="M5 5l10 10M15 5L5 15" />,
  plus: <path d="M10 4.5v11M4.5 10h11" />,
  trash: <path d="M4.5 6h11M8 6V4h4v2M6 6l.7 10h6.6L14 6" />,
  check: <path d="M4.5 10.5l3.5 3.5 7.5-8" />,
  question: <path d="M7 7a3 3 0 1 1 4.2 2.7c-.9.4-1.2 1-1.2 2.1M10 15.4v.1" />,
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
export interface SegOption<T extends string | number> { value: T; label: ReactNode; title?: string }

export function Segmented<T extends string | number>({
  value, options, onChange, label, size = 'md', className = '',
}: {
  value: T; options: SegOption<T>[]; onChange: (v: T) => void; label: string; size?: 'sm' | 'md'; className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    const n = (i + d + options.length) % options.length;
    onChange(options[n]!.value);
    refs.current[n]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} className={`inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-[11px] border border-line bg-surface-2 p-0.5 ${className}`}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)} ref={(el) => { refs.current[i] = el; }} type="button"
            role="radio" aria-checked={on} tabIndex={on ? 0 : -1} title={o.title}
            onClick={() => onChange(o.value)} onKeyDown={(e) => onKey(e, i)}
            className={`whitespace-nowrap rounded-[9px] border font-medium transition-colors ${size === 'sm' ? 'h-8 px-2.5 text-[13px]' : 'h-9 px-3.5 text-[14px]'} ${on ? 'border-line-strong bg-surface text-ink' : 'border-transparent text-ink-3 hover:text-ink'}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------ slider ------------------------------ */
export function Slider({
  label, value, min, max, step = 1, onChange, format, unit,
}: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void;
  format?: (v: number) => string; unit?: string;
}) {
  const id = useId();
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-[14px] text-ink-2">{label}</label>
        <output htmlFor={id} className="num text-[14px] font-medium text-ink">{format ? format(value) : value}{unit}</output>
      </div>
      <input
        id={id} type="range" className="slider" min={min} max={max} step={step} value={value}
        style={{ ['--pct' as string]: `${pct}%` }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

/* ------------------------------ misc ------------------------------ */
export function SignalDot({ signal }: { signal: Signal }) {
  return <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full" style={{ background: signalColor(signal) }} />;
}

export function Section({ title, right, children, className = '' }: { title: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel min-w-0 overflow-hidden ${className}`}>
      <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
        <h3 className="font-display text-[15px] font-semibold text-ink">{title}</h3>
        {right}
      </header>
      <div className="overflow-x-auto p-5">{children}</div>
    </section>
  );
}

export function NumInput({
  value, onChange, min = 0, max = 999, width = 60, label,
}: { value: number; onChange: (v: number) => void; min?: number; max?: number; width?: number; label: string }) {
  return (
    <input
      type="number" inputMode="numeric" autoComplete="off" name={label} aria-label={label}
      className="field text-right" style={{ width }} value={value} min={min} max={max}
      onChange={(e) => {
        const v = Number(e.target.value);
        if (!Number.isNaN(v)) onChange(Math.max(min, Math.min(max, Math.round(v))));
      }}
    />
  );
}

export const Chip = ({ children, tone }: { children: ReactNode; tone?: Signal }) => (
  <span
    className="num inline-flex h-6 items-center rounded-md border px-2 text-[13px] text-ink"
    style={{
      borderColor: tone ? tint(signalColor(tone), 40) : 'var(--line-strong)',
      background: tone ? tint(signalColor(tone), 12) : 'var(--surface-2)',
    }}
  >
    {children}
  </span>
);

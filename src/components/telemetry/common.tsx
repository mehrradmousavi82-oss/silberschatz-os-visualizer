import type { ReactNode } from 'react';
import type { Signal } from '@/engine/types';
import { signalColor } from '@/theme';
import { Chip, NumInput } from '../ui';

export interface PanelProps<S = any, P = any> {
  frame: { state: S; stepIndex: number; clockTick: number; metrics: any[]; highlights: any; signal: Signal; title: string; narration: string };
  frames: any[];
  index: number;
  params: P;
  setParams: (patch: any, opts?: { jumpToEnd?: boolean }) => void;
  presentation: boolean;
}

export interface EditorProps<P = any> {
  params: P;
  setParams: (patch: any, opts?: { jumpToEnd?: boolean }) => void;
}

export function MetricStrip({ metrics }: { metrics: { label: string; value: string; tone?: Signal }[] }) {
  if (!metrics.length) return null;
  return (
    <div className="@container shrink-0">
      <div className="grid gap-1.5 @max-[310px]:grid-cols-2!" style={{ gridTemplateColumns: `repeat(${Math.min(4, metrics.length)}, minmax(0, 1fr))` }}>
        {metrics.slice(0, 4).map((m) => (
          <div key={m.label} className="panel min-w-0 px-2.5 py-1.5">
            <div className="truncate text-[10.5px] leading-tight text-ink-3">{m.label}</div>
            <div className="num truncate text-[15px] font-medium leading-tight" style={{ color: m.tone ? signalColor(m.tone) : '#e6e9f0' }} title={m.value}>
              {m.value}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export interface MatrixRow { label: string; cells: (number | string)[]; tone?: 'run' | 'wait' | 'ok' | 'fault'; active?: boolean; dim?: boolean }

export function Matrix({ cols, rows, caption, footer, labelHeader = '' }: { cols: string[]; rows: MatrixRow[]; caption?: ReactNode; footer?: MatrixRow; labelHeader?: string }) {
  return (
    <div className="min-w-0">
      {caption && <div className="mb-1 text-[11.5px] font-medium text-ink-2">{caption}</div>}
      <table className="tbl">
        <thead>
          <tr>
            <th>{labelHeader}</th>
            {cols.map((c) => <th key={c}>{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} data-active={r.active} data-tone={r.tone} data-dim={r.dim}>
              <td>{r.label}</td>
              {r.cells.map((c, j) => <td key={j}>{c}</td>)}
            </tr>
          ))}
          {footer && (
            <tr data-tone={footer.tone}>
              <td className="!border-t !border-line !text-ink">{footer.label}</td>
              {footer.cells.map((c, j) => <td key={j} className="!border-t !border-line !text-ink">{c}</td>)}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function CodeListing({ title, lines, active, done, tone = 'run' }: { title: string; lines: string[]; active?: number | null; done?: number; tone?: Signal }) {
  return (
    <div className="min-w-0 rounded-lg border border-line bg-black/25">
      <div className="border-b border-line px-2 py-1 text-[11px] font-medium text-ink-2">{title}</div>
      <ol className="mono py-1 text-[11.5px] leading-[1.55]">
        {lines.map((l, i) => {
          const on = active === i;
          return (
            <li
              key={i}
              className="flex gap-1.5 px-2 transition-colors"
              style={{ background: on ? `${signalColor(tone)}1f` : undefined, color: on ? '#e6e9f0' : done !== undefined && i < done ? '#7b8394' : '#aab1c0', boxShadow: on ? `inset 2px 0 0 ${signalColor(tone)}` : undefined }}
            >
              <span className="w-3 shrink-0 text-right text-ink-3">{i + 1}</span>
              <span className="min-w-0 break-words">{l}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function Chips({ items, tone, empty = 'empty' }: { items: string[]; tone?: Signal; empty?: string }) {
  if (!items.length) return <span className="text-[12px] text-ink-3">{empty}</span>;
  return <span className="flex flex-wrap gap-1">{items.map((i) => <Chip key={i} tone={tone}>{i}</Chip>)}</span>;
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <span className="text-[12px] text-ink-3">{label}</span>
      <span className="min-w-0 text-right text-[12.5px]">{children}</span>
    </div>
  );
}

export function MatrixEditor({
  title, rowNames, colNames, values, onChange, min = 0, max = 99,
}: { title: string; rowNames: string[]; colNames: string[]; values: number[][]; onChange: (i: number, j: number, v: number) => void; min?: number; max?: number }) {
  return (
    <div>
      <div className="mb-1 text-[11.5px] font-medium text-ink-2">{title}</div>
      <table className="tbl">
        <thead><tr><th />{colNames.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>
          {rowNames.map((r, i) => (
            <tr key={r}>
              <td>{r}</td>
              {colNames.map((c, j) => (
                <td key={c} className="!px-1 !py-0.5"><NumInput label={`${title} ${r} ${c}`} width={52} min={min} max={max} value={values[i]?.[j] ?? 0} onChange={(v) => onChange(i, j, v)} /></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One small geometric drawing per concept, in the same colour code as the 3D stage. */
import type { ReactNode } from 'react';

const RUN = 'var(--mesh-run)';
const WAIT = 'var(--mesh-wait)';
const FAULT = 'var(--mesh-fault)';
const READY = 'var(--mesh-ready)';
const LINE = 'var(--line-strong)';
const SOFT = 'var(--surface-2)';

const box = (x: number, y: number, w: number, h: number, fill: string, key?: number) => <rect key={key} x={x} y={y} width={w} height={h} rx="4" fill={fill} />;
const dot = (cx: number, cy: number, r: number, fill: string, key?: number) => <circle key={key} cx={cx} cy={cy} r={r} fill={fill} />;
const line = (d: string, stroke = LINE, dash?: boolean) => <path d={d} fill="none" stroke={stroke} strokeWidth="2" strokeDasharray={dash ? '5 4' : undefined} />;
const ring = Array.from({ length: 5 }, (_, i) => -Math.PI / 2 + (i * Math.PI * 2) / 5);

const ART: Record<string, ReactNode> = {
  syscall: <>{line('M20 48H220', LINE, true)}{box(34, 14, 44, 22, RUN)}{box(150, 60, 56, 22, WAIT)}{line('M56 36V71H146', WAIT)}{line('M178 60V25H82', RUN)}</>,
  amdahl: <>{[0, 1, 2].map((i) => <g key={i}>{box(36, 16 + i * 24, 56, 14, WAIT)}{box(96, 16 + i * 24, [112, 56, 28][i]!, 14, RUN)}</g>)}</>,
  cpu: <>{box(20, 34, 62, 26, RUN)}{box(86, 34, 30, 26, READY)}{box(120, 34, 44, 26, WAIT)}{box(168, 34, 52, 26, SOFT)}{line('M20 72H220')}{[20, 86, 120, 168, 220].map((x) => <g key={x}>{line(`M${x} 68v8`)}</g>)}</>,
  race: <>{box(100, 30, 40, 36, SOFT)}{line('M30 30C70 30 80 48 100 48', RUN)}{line('M30 68C70 68 80 48 100 48', WAIT)}{dot(30, 30, 9, RUN)}{dot(30, 68, 9, WAIT)}{box(172, 36, 26, 24, FAULT)}{line('M140 48H172', FAULT, true)}</>,
  semaphore: <>{dot(40, 48, 10, WAIT)}{dot(66, 48, 10, WAIT)}{box(96, 24, 8, 48, 'var(--ink)')}{box(126, 22, 88, 52, SOFT)}{dot(150, 48, 10, RUN)}{dot(186, 48, 10, RUN)}</>,
  buffer: <>{Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return dot(120 + Math.cos(a) * 34, 48 + Math.sin(a) * 34, 9, i < 3 ? RUN : SOFT, i); })}{line('M36 48H72', RUN)}{line('M168 48H204', WAIT)}</>,
  philosophers: <>{dot(120, 48, 20, SOFT)}{ring.map((a, i) => <g key={i}>{dot(120 + Math.cos(a) * 36, 48 + Math.sin(a) * 36, 8, i === 2 ? RUN : WAIT)}{line(`M${120 + Math.cos(a + 0.63) * 24} ${48 + Math.sin(a + 0.63) * 24}L${120 + Math.cos(a + 0.63) * 40} ${48 + Math.sin(a + 0.63) * 40}`)}</g>)}</>,
  rag: <>{line('M70 22H170M170 22V74M170 74H70M70 74V22', FAULT)}{dot(70, 22, 12, RUN)}{box(159, 11, 22, 22, WAIT)}{dot(170, 74, 12, RUN)}{box(59, 63, 22, 22, WAIT)}</>,
  detection: <>{[0, 1, 2, 3].map((i) => <g key={i}>{box(40, 12 + i * 20, 120, 13, i < 2 ? RUN : SOFT)}{i < 2 ? line(`M180 ${18 + i * 20}l5 5 9-10`, RUN) : line(`M181 ${14 + i * 20}l10 10M191 ${14 + i * 20}l-10 10`, FAULT)}</g>)}</>,
  banker: <>{[38, 22, 46].map((h, i) => <g key={i}>{box(46 + i * 40, 78 - h, 14, h, RUN)}{box(62 + i * 40, 78 - [20, 48, 14][i]!, 14, [20, 48, 14][i]!, WAIT)}</g>)}{box(180, 34, 18, 44, READY)}{line('M36 78H208')}</>,
  memory: <>{[0, 1, 2, 3, 4].map((i) => box(40 + i * 33, 32, 28, 32, i === 1 || i === 3 ? LINE : SOFT, i))}</>,
  virtual: <>{[0, 1, 2].map((i) => <g key={i}>{box(48, 18 + i * 22, 44, 16, SOFT)}{box(148, 18 + i * 22, 44, 16, i === 1 ? LINE : SOFT)}{line(`M94 ${26 + i * 22}L146 ${[70, 26, 48][i]}`, LINE, true)}</g>)}</>,
  storage: <>{[36, 24, 12].map((r) => <circle key={r} cx="120" cy="48" r={r} fill="none" stroke={LINE} strokeWidth="2" />)}{line('M178 84L134 56', 'var(--ink-3)')}{dot(134, 56, 5, 'var(--ink-3)')}</>,
};

export function Thumb({ id }: { id: string }) {
  return (
    <svg viewBox="0 0 240 96" className="block h-24 w-full" aria-hidden="true">
      {ART[id]}
    </svg>
  );
}

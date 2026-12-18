import { useEffect, useState } from 'react';
import { Chips, Matrix, MatrixEditor, Row, type EditorProps, type PanelProps } from './common';
import { Icon, NumInput, Section } from '../ui';
import type { RagOp, RagParams, RagState } from '@/engine/rag';
import type { DetectionParams, DetectionState } from '@/engine/detection';
import type { BankerParams, BankerState } from '@/engine/banker';
import { vecStr } from '@/engine/types';
import { useLab } from '@/store/lab';
import { C } from '@/theme';

const resolveTone = (t: string | undefined) => (t === 'fault' ? C.fault : t === 'ok' ? C.ok : t === 'wait' ? C.wait : C.run);

/* ------------------------------ RAG ------------------------------ */
export function RagPanel({ frame }: PanelProps<RagState, RagParams>) {
  const s = frame.state;
  const tone = s.status === 'deadlock' ? 'fault' : s.status === 'cycle-no-deadlock' ? 'wait' : 'ok';
  const label = s.status === 'deadlock' ? 'DEADLOCK' : s.status === 'cycle-no-deadlock' ? 'CYCLE · NO DEADLOCK' : 'NO CYCLE';
  const path = s.cycle.length ? [...s.cycle, s.cycle[0]].join(' → ') : s.suspect.length ? [...s.suspect, s.suspect[0]].join(' → ') : '-';
  return (
    <>
      <Section title="Graph status">
        <div className="flex items-center gap-3">
          <span className="num rounded-md border px-2.5 py-1 text-[13px] font-semibold" style={{ borderColor: `${resolveTone(tone)}88`, color: resolveTone(tone), background: `${resolveTone(tone)}14` }}>{label}</span>
          <span className="num text-[11.5px] text-ink-3">op {s.opIndex}: {s.opText}</span>
        </div>
        <p className="num mt-2 break-words text-[12px] leading-relaxed" style={{ color: s.status === 'deadlock' ? '#ffd0d8' : '#aab1c0' }}>{path}</p>
      </Section>
      <Section title="Allocation | Request matrices">
        <div className="grid grid-cols-2 gap-3">
          <Matrix caption="Allocation (R → P)" labelHeader="" cols={s.resources.map((r) => r.id)} rows={s.processes.map((p, i) => ({ label: p, cells: s.allocation[i]!, tone: s.deadlocked.includes(p) ? 'fault' : undefined }))} />
          <Matrix caption="Request (P → R)" labelHeader="" cols={s.resources.map((r) => r.id)} rows={s.processes.map((p, i) => ({ label: p, cells: s.request[i]!, tone: s.deadlocked.includes(p) ? 'fault' : undefined }))} />
        </div>
        <div className="mt-2"><Row label="Available instances"><span className="num">{s.resources.map((r, j) => `${r.id}=${s.available[j]}`).join('  ')}</span></Row></div>
      </Section>
      <Section title="Edges">
        <div className="flex flex-wrap gap-1.5">
          {s.edges.length === 0 && <span className="text-[12px] text-ink-3">no edges yet</span>}
          {s.edges.map((e) => (
            <span key={e.id} className="num rounded-md border px-1.5 py-0.5 text-[11.5px]" style={{ borderColor: s.cycleEdges.includes(e.id) ? `${C.fault}aa` : e.kind === 'alloc' ? `${C.ok}66` : `${C.wait}66`, color: s.cycleEdges.includes(e.id) ? '#ffd0d8' : e.kind === 'alloc' ? '#a7f0d3' : '#fcd9a0' }}>
              {e.from} → {e.to}
            </span>
          ))}
        </div>
      </Section>
    </>
  );
}

const nativeSelect = 'field !h-8 !px-1.5';

export function RagEditor({ params, setParams }: EditorProps<RagParams>) {
  const [op, setOp] = useState<RagOp['op']>('request');
  const [p, setP] = useState(params.processes[0] ?? 'P1');
  const [r, setR] = useState(params.resources[0]?.id ?? 'R1');
  useEffect(() => {
    if (!params.processes.includes(p)) setP(params.processes[0] ?? '');
    if (!params.resources.some((x) => x.id === r)) setR(params.resources[0]?.id ?? '');
  }, [params, p, r]);

  const addProc = () => {
    const n = params.processes.reduce((m, x) => Math.max(m, Number(x.slice(1))), 0) + 1;
    if (params.processes.length < 8) setParams({ processes: [...params.processes, `P${n}`] }, { jumpToEnd: false });
  };
  const addRes = () => {
    const n = params.resources.reduce((m, x) => Math.max(m, Number(x.id.slice(1))), 0) + 1;
    if (params.resources.length < 8) setParams({ resources: [...params.resources, { id: `R${n}`, instances: 1 }] });
  };
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div>
        <div className="mb-1 text-[11.5px] font-medium text-ink-2">Processes</div>
        <div className="flex flex-wrap gap-1.5">
          {params.processes.map((x) => (
            <span key={x} className="num inline-flex items-center gap-1 rounded-md border border-line bg-white/[0.03] py-0.5 pl-2 pr-0.5 text-[12px]">
              {x}
              <button className="grid h-6 w-6 place-items-center rounded text-ink-3 hover:bg-white/10 hover:text-ink" aria-label={`Remove process ${x}`} onClick={() => setParams({ processes: params.processes.filter((y) => y !== x), ops: params.ops.filter((o) => o.p !== x) })}><Icon name="close" size={12} /></button>
            </span>
          ))}
          <button className="btn !h-7" onClick={addProc} disabled={params.processes.length >= 8}><Icon name="plus" size={13} /> Process</button>
        </div>
        <div className="mb-1 mt-3 text-[11.5px] font-medium text-ink-2">Resources (instances)</div>
        <div className="space-y-1">
          {params.resources.map((x, i) => (
            <div key={x.id} className="flex items-center gap-2">
              <span className="num w-8 text-[12px]">{x.id}</span>
              <NumInput label={`${x.id} instances`} value={x.instances} min={1} max={5} width={52} onChange={(v) => setParams({ resources: params.resources.map((y, k) => (k === i ? { ...y, instances: v } : y)) })} />
              <button className="btn btn-icon !h-7 !w-7" aria-label={`Remove resource ${x.id}`} onClick={() => setParams({ resources: params.resources.filter((y) => y.id !== x.id), ops: params.ops.filter((o) => o.r !== x.id) })}><Icon name="trash" size={13} /></button>
            </div>
          ))}
          <button className="btn !h-7" onClick={addRes} disabled={params.resources.length >= 8}><Icon name="plus" size={13} /> Resource</button>
        </div>
      </div>
      <div className="lg:col-span-2">
        <div className="mb-1 text-[11.5px] font-medium text-ink-2">Edge script (one frame per edge, in order)</div>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <select aria-label="Edge type" className={nativeSelect} value={op} onChange={(e) => setOp(e.target.value as RagOp['op'])}>
            <option value="alloc">allocation  R → P</option>
            <option value="request">request  P → R</option>
            <option value="release">release</option>
          </select>
          <select aria-label="Process" className={nativeSelect} value={p} onChange={(e) => setP(e.target.value)}>{params.processes.map((x) => <option key={x}>{x}</option>)}</select>
          <select aria-label="Resource" className={nativeSelect} value={r} onChange={(e) => setR(e.target.value)}>{params.resources.map((x) => <option key={x.id}>{x.id}</option>)}</select>
          <button className="btn" onClick={() => p && r && setParams({ ops: [...params.ops, { op, p, r }] }, { jumpToEnd: false })}><Icon name="plus" size={14} /> Add edge</button>
          <button className="btn" onClick={() => setParams({ ops: [] })} disabled={!params.ops.length}>Clear all</button>
        </div>
        <ol className="grid max-h-44 gap-1 overflow-auto sm:grid-cols-2">
          {params.ops.map((o, i) => (
            <li key={i} className="num flex items-center justify-between gap-2 rounded-md border border-line bg-white/[0.02] px-2 py-1 text-[12px]">
              <span><span className="text-ink-3">{i + 1}.</span> {o.op === 'alloc' ? `${o.r} → ${o.p} (allocate)` : o.op === 'request' ? `${o.p} → ${o.r} (request)` : `${o.p} releases ${o.r}`}</span>
              <button className="grid h-6 w-6 place-items-center rounded text-ink-3 hover:bg-white/10 hover:text-ink" aria-label={`Remove edge ${i + 1}`} onClick={() => setParams({ ops: params.ops.filter((_, k) => k !== i) })}><Icon name="close" size={12} /></button>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-[11.5px] text-ink-3">A request for a resource with a free instance is granted immediately; otherwise it becomes a dashed request edge.</p>
      </div>
    </div>
  );
}

/* --------------------------- detection --------------------------- */
export function DetectionPanel({ frame }: PanelProps<DetectionState, DetectionParams>) {
  const s = frame.state;
  const cur = s.current;
  return (
    <>
      <Section title="Allocation | Request | Available">
        <div className="grid grid-cols-2 gap-3">
          <Matrix caption="Allocation" cols={s.resources} rows={s.processes.map((p, i) => ({ label: p, cells: s.allocation[i]!, active: cur === i, dim: s.finish[i], tone: s.deadlocked.includes(p) ? 'fault' : undefined }))} />
          <Matrix caption="Request" cols={s.resources} rows={s.processes.map((p, i) => ({ label: p, cells: s.request[i]!, active: cur === i, dim: s.finish[i], tone: cur === i ? (s.currentOk ? 'ok' : 'wait') : s.deadlocked.includes(p) ? 'fault' : undefined }))} />
        </div>
        <div className="mt-2"><Row label="Available"><span className="num">{vecStr(s.available)}</span></Row></div>
      </Section>
      <Section title="Work vector and Finish flags">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12px] text-ink-3">Work</span>
          <span className="num rounded-md border border-run/50 bg-run/10 px-2 py-0.5 text-[14px] text-[#cdeefd]">{vecStr(s.work)}</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {s.processes.map((p, i) => (
            <span key={p} className="num rounded-md border px-2 py-0.5 text-[12px]" style={{ borderColor: s.finish[i] ? `${C.ok}77` : s.deadlocked.includes(p) ? `${C.fault}aa` : 'rgba(255,255,255,0.1)', color: s.finish[i] ? '#a7f0d3' : s.deadlocked.includes(p) ? '#ffd0d8' : '#aab1c0' }}>
              {p}: {s.finish[i] ? 'true' : 'false'}
            </span>
          ))}
        </div>
      </Section>
      <Section title="Result">
        {s.done ? (
          s.deadlocked.length ? <p className="text-[13px] text-[#ffd0d8]">Deadlocked processes: <b className="num">{s.deadlocked.join(', ')}</b></p>
            : <p className="text-[13px] text-[#a7f0d3]">No deadlock. Order found: <b className="num">&lt;{s.order.join(', ')}&gt;</b></p>
        ) : <p className="text-[12.5px] text-ink-3">Order so far: <span className="num text-ink-2">{s.order.length ? `<${s.order.join(', ')}>` : '-'}</span></p>}
      </Section>
    </>
  );
}

function dimEditor<T extends { processes: string[]; resources: string[]; available: number[] }>(
  p: T, setParams: (patch: any) => void, matrices: (keyof T)[],
) {
  const addP = () => {
    if (p.processes.length >= 8) return;
    const n = p.processes.reduce((m, x) => Math.max(m, Number(x.slice(1))), -1) + 1;
    const patch: any = { processes: [...p.processes, `P${n}`], request: null };
    for (const k of matrices) patch[k] = [...(p[k] as number[][]), p.resources.map(() => 0)];
    setParams(patch);
  };
  const delP = (i: number) => {
    if (p.processes.length <= 1) return;
    const patch: any = { processes: p.processes.filter((_, k) => k !== i), request: null };
    for (const k of matrices) patch[k] = (p[k] as number[][]).filter((_, k2) => k2 !== i);
    setParams(patch);
  };
  const addR = () => {
    if (p.resources.length >= 5) return;
    const letter = String.fromCharCode(65 + p.resources.length);
    const patch: any = { resources: [...p.resources, letter], available: [...p.available, 0], request: null };
    for (const k of matrices) patch[k] = (p[k] as number[][]).map((row) => [...row, 0]);
    setParams(patch);
  };
  const delR = () => {
    if (p.resources.length <= 1) return;
    const patch: any = { resources: p.resources.slice(0, -1), available: p.available.slice(0, -1), request: null };
    for (const k of matrices) patch[k] = (p[k] as number[][]).map((row) => row.slice(0, -1));
    setParams(patch);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button className="btn" onClick={addP} disabled={p.processes.length >= 8}><Icon name="plus" size={14} /> Process</button>
      <button className="btn" onClick={() => delP(p.processes.length - 1)} disabled={p.processes.length <= 1}><Icon name="trash" size={14} /> Last process</button>
      <button className="btn" onClick={addR} disabled={p.resources.length >= 5}><Icon name="plus" size={14} /> Resource type</button>
      <button className="btn" onClick={delR} disabled={p.resources.length <= 1}><Icon name="trash" size={14} /> Last resource type</button>
    </div>
  );
}

const setCell = (m: number[][], i: number, j: number, v: number) => m.map((row, a) => (a === i ? row.map((x, b) => (b === j ? v : x)) : row));

export function DetectionEditor({ params, setParams }: EditorProps<DetectionParams>) {
  return (
    <div className="space-y-3">
      {dimEditor(params, setParams, ['allocation', 'request'])}
      <div className="grid gap-4 lg:grid-cols-3">
        <MatrixEditor title="Allocation" rowNames={params.processes} colNames={params.resources} values={params.allocation} onChange={(i, j, v) => setParams({ allocation: setCell(params.allocation, i, j, v) })} />
        <MatrixEditor title="Request" rowNames={params.processes} colNames={params.resources} values={params.request} onChange={(i, j, v) => setParams({ request: setCell(params.request, i, j, v) })} />
        <MatrixEditor title="Available" rowNames={['']} colNames={params.resources} values={[params.available]} onChange={(_i, j, v) => setParams({ available: params.available.map((x, k) => (k === j ? v : x)) })} />
      </div>
    </div>
  );
}

/* ----------------------------- banker ----------------------------- */
function RequestPanel({ params, setParams }: { params: BankerParams; setParams: PanelProps['setParams'] }) {
  const [pid, setPid] = useState(params.request?.pid ?? params.processes[0] ?? 'P0');
  const [vec, setVec] = useState<number[]>(params.request?.vec ?? params.resources.map(() => 0));
  useEffect(() => {
    if (params.request) { setPid(params.request.pid); setVec(params.request.vec); }
  }, [params.request]);
  useEffect(() => {
    if (!params.processes.includes(pid)) setPid(params.processes[0] ?? '');
    if (vec.length !== params.resources.length) setVec(params.resources.map((_, j) => vec[j] ?? 0));
  }, [params.processes, params.resources, pid, vec]);

  const submit = () => {
    setParams({ request: { pid, vec } });
    useLab.setState({ index: 0, playing: false });
  };
  return (
    <Section title="Simulate New Resource Request" right={params.request && <button className="text-[11.5px] text-ink-3 underline-offset-2 hover:text-ink hover:underline" onClick={() => { setParams({ request: null }); useLab.setState({ index: 0 }); }}>clear request</button>}>
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-0.5 text-[11px] text-ink-3">Process
          <select aria-label="Requesting process" className={nativeSelect} value={pid} onChange={(e) => setPid(e.target.value)}>
            {params.processes.map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
        {params.resources.map((r, j) => (
          <label key={r} className="grid gap-0.5 text-[11px] text-ink-3">{r}
            <NumInput label={`Request ${r}`} value={vec[j] ?? 0} min={0} max={20} width={54} onChange={(v) => setVec(vec.map((x, k) => (k === j ? v : x)))} />
          </label>
        ))}
        <button className="btn !border-run/50 !bg-run/15 !text-[#cdeefd] hover:!bg-run/25" onClick={submit}><Icon name="play" size={13} /> Simulate Request({vec.join(', ')})</button>
      </div>
      <p className="mt-1.5 text-[11px] leading-snug text-ink-3">Runs: request ≤ Need? → request ≤ Available? → pretend-allocate → safety algorithm → grant or roll back.</p>
    </Section>
  );
}

export function BankerPanel({ frame, params, setParams, presentation }: PanelProps<BankerState, BankerParams>) {
  const s = frame.state;
  const cur = s.current;
  const rr = s.requestRow;
  const verdictTone = s.verdict === 'safe' || s.verdict === 'granted' ? 'ok' : s.verdict ? (s.verdict === 'denied-wait' ? 'wait' : 'fault') : null;
  const vlabel: Record<string, string> = { safe: 'SAFE STATE', unsafe: 'UNSAFE STATE', granted: 'REQUEST GRANTED', 'denied-unsafe': 'DENIED · UNSAFE', 'denied-exceeds': 'DENIED · EXCEEDS MAX', 'denied-wait': 'MUST WAIT' };
  const rowTone = (i: number) => (cur === i ? (s.currentOk ? 'ok' : 'wait') : rr === i && s.request ? 'wait' : undefined) as 'ok' | 'wait' | undefined;
  return (
    <>
      {!presentation && <RequestPanel params={params} setParams={setParams} />}
      {verdictTone && (
        <div className="num shrink-0 rounded-lg border px-3 py-2 text-[13px] font-semibold" style={{ borderColor: `${resolveTone(verdictTone)}88`, color: resolveTone(verdictTone), background: `${resolveTone(verdictTone)}12` }}>
          {vlabel[s.verdict!]}{s.safeSeq.length === s.processes.length ? `  ·  <${s.safeSeq.join(', ')}>` : ''}
        </div>
      )}
      <Section title="Allocation | Max | Need | Available" right={s.pretend && <span className="num text-[11px] text-wait">hypothetical</span>}>
        <div className="grid grid-cols-3 gap-2">
          <Matrix caption="Allocation" cols={s.resources} rows={s.processes.map((p, i) => ({ label: p, cells: s.allocation[i]!, active: cur === i || rr === i, tone: rowTone(i), dim: s.finish[i] && cur !== i }))} />
          <Matrix caption="Max" cols={s.resources} rows={s.processes.map((p, i) => ({ label: p, cells: s.max[i]!, active: cur === i, tone: rowTone(i), dim: s.finish[i] && cur !== i }))} />
          <Matrix caption="Need = Max − Alloc" cols={s.resources} rows={s.processes.map((p, i) => ({ label: p, cells: s.need[i]!, active: cur === i, tone: rowTone(i), dim: s.finish[i] && cur !== i }))} />
        </div>
        <div className="mt-2 space-y-0.5">
          <Row label="Available"><span className="num rounded-md border border-ok/40 bg-ok/10 px-2 py-0.5 text-[13px] text-[#a7f0d3]">{vecStr(s.available)}</span></Row>
          {s.request && <Row label={`Request(${s.request.pid})`}><span className="num rounded-md border border-wait/40 bg-wait/10 px-2 py-0.5 text-[13px] text-[#fcd9a0]">{vecStr(s.request.vec)}</span></Row>}
          {s.request && (
            <Row label="Checks"><span className="num text-[12px]">
              <span style={{ color: s.checks[0] === null ? '#7b8394' : s.checks[0] ? C.ok : C.fault }}>Req ≤ Need {s.checks[0] === null ? '·' : s.checks[0] ? '✓' : '✗'}</span>{'  '}
              <span style={{ color: s.checks[1] === null ? '#7b8394' : s.checks[1] ? C.ok : C.fault }}>Req ≤ Avail {s.checks[1] === null ? '·' : s.checks[1] ? '✓' : '✗'}</span>
            </span></Row>
          )}
        </div>
      </Section>
      <Section title="Safety algorithm: Work and Finish">
        <Row label="Work"><span className="num rounded-md border border-run/50 bg-run/10 px-2 py-0.5 text-[13px] text-[#cdeefd]">{s.phase === 'safety' || s.phase === 'verdict' ? vecStr(s.work) : '-'}</span></Row>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {s.processes.map((p, i) => (
            <span key={p} className="num rounded-md border px-2 py-0.5 text-[12px]" style={{ borderColor: s.finish[i] ? `${C.ok}77` : cur === i ? `${C.run}aa` : 'rgba(255,255,255,0.1)', color: s.finish[i] ? '#a7f0d3' : '#aab1c0' }}>
              {p}: {s.finish[i] ? 'T' : 'F'}
            </span>
          ))}
        </div>
        <div className="mt-1.5"><Row label="Safe sequence so far"><Chips items={s.safeSeq} tone="ok" empty="-" /></Row></div>
      </Section>
    </>
  );
}

export function BankerEditor({ params, setParams }: EditorProps<BankerParams>) {
  return (
    <div className="space-y-3">
      {dimEditor(params, setParams, ['allocation', 'max'])}
      <div className="grid gap-4 lg:grid-cols-3">
        <MatrixEditor title="Allocation" rowNames={params.processes} colNames={params.resources} values={params.allocation} onChange={(i, j, v) => setParams({ allocation: setCell(params.allocation, i, j, v), request: null })} />
        <MatrixEditor title="Max" rowNames={params.processes} colNames={params.resources} values={params.max} onChange={(i, j, v) => setParams({ max: setCell(params.max, i, j, v), request: null })} />
        <MatrixEditor title="Available" rowNames={['']} colNames={params.resources} values={[params.available]} onChange={(_i, j, v) => setParams({ available: params.available.map((x, k) => (k === j ? v : x)), request: null })} />
      </div>
      <p className="text-[11.5px] text-ink-3">Editing a matrix clears the pending request. Max must be ≥ Allocation for the Need matrix to make sense. Use the request panel in the telemetry column to submit a new request.</p>
    </div>
  );
}

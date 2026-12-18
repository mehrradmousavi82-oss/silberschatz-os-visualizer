import { useMemo } from 'react';
import { Line } from '@react-three/drei';
import { C } from '@/theme';
import type { AmdahlState } from '@/engine/amdahl';
import { Anodized, Bar, GlowMaterial, Move, Slab, Tag } from './kit';
import type { SceneDef, SceneProps } from './types';
import { fmt } from '@/engine/types';


const CHART_X0 = -9;
const CHART_X1 = 8;
const CHART_Z0 = -2.4;
const CHART_ZLEN = 6;
const SP_MAX = 20;
const cx = (n: number) => CHART_X0 + ((n - 1) / 63) * (CHART_X1 - CHART_X0);
const cz = (sp: number) => CHART_Z0 - (Math.min(sp, SP_MAX) / SP_MAX) * CHART_ZLEN;

function AmdahlScene({ frame }: SceneProps<AmdahlState>) {
  const s = frame.state;
  const cols = Math.ceil(Math.sqrt(s.N));
  const rows = Math.ceil(s.N / cols);
  const gap = s.N <= 16 ? 0.95 : 0.74;
  const busyFrac = s.totalTime > 0 ? s.parallelTime / s.totalTime : 0;
  const curve = useMemo(() => s.curve.map((c) => [cx(c.n), 0.14, cz(c.speedup)] as [number, number, number]), [s.curve]);

  const barScale = 7;
  const barLen = (t: number) => Math.max(0.001, t * barScale);
  const x0 = 1.2;

  return (
    <group>
      <Slab position={[-4.6, 0, 2.3]} size={[Math.max(3.4, cols * gap + 1), Math.max(3, rows * gap + 1)]} label={`${s.N} core${s.N > 1 ? 's' : ''}`} tone="run" />
      {Array.from({ length: s.N }, (_, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x = -4.6 + (col - (cols - 1) / 2) * gap;
        const z = 2.3 + (row - (rows - 1) / 2) * gap;
        const util = i === 0 ? 1 : busyFrac;
        return <Bar key={i} position={[x, 0.08, z]} height={0.15 + Math.min(1, util) * 0.9} width={gap * 0.62} color={i === 0 ? C.run : util > 0.6 ? C.ok : C.wait} />;
      })}

      {/* time bars: serial (amber) + parallel (cyan) */}
      <Slab position={[x0 + 3.6, 0, 1]} size={[8.2, 3.2]} label="Execution time" />
      {[{ z: 0.1, serial: 1 - s.S, par: s.S, name: 'T(1)' }, { z: 1.9, serial: s.serialTime, par: s.parallelTime, name: `T(${s.N})` }].map((b, bi) => (
        <group key={bi}>
          <Move to={[x0 + barLen(b.serial) / 2, 0.16, b.z]} lambda={6}>
            <mesh scale={[Math.max(0.001, barLen(b.serial)), 1, 0.9]}>
              <boxGeometry args={[1, 0.32, 1]} />
              <Anodized signal={C.wait} intensity={0.3} />
            </mesh>
            <mesh position={[0, 0.17, 0]} scale={[Math.max(0.001, barLen(b.serial)), 1, 1]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[1, 0.14]} />
              <GlowMaterial color={C.wait} />
            </mesh>
          </Move>
          <Move to={[x0 + barLen(b.serial) + barLen(b.par) / 2, 0.16, b.z]} lambda={6}>
            <mesh scale={[Math.max(0.001, barLen(b.par)), 1, 0.9]}>
              <boxGeometry args={[1, 0.32, 1]} />
              <Anodized signal={C.run} intensity={0.3} />
            </mesh>
            <mesh position={[0, 0.17, 0]} scale={[Math.max(0.001, barLen(b.par)), 1, 1]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[1, 0.14]} />
              <GlowMaterial color={C.run} />
            </mesh>
          </Move>
          <Tag position={[x0 - 0.7, 0, b.z]} offset={[0, 0.2, 0]} ghost>{b.name}</Tag>
        </group>
      ))}
      <Tag position={[x0 + 3.6, 0, -0.9]} ghost><span style={{ color: C.wait }}>■ serial {fmt((1 - s.S) * 100, 0)}%</span>  <span style={{ color: C.run }}>■ parallel {fmt(s.S * 100, 0)}%</span></Tag>

      {/* speedup chart on the floor */}
      <Slab position={[(CHART_X0 + CHART_X1) / 2, 0, CHART_Z0 - CHART_ZLEN / 2]} size={[CHART_X1 - CHART_X0 + 1.6, CHART_ZLEN + 0.8]} label="Speedup vs cores (N = 1 to 64)" labelAt="back" />
      <Line points={curve} color={C.run} lineWidth={3} />
      {isFinite(s.limit) && s.limit <= SP_MAX && (
        <>
          <Line points={[[CHART_X0, 0.13, cz(s.limit)], [CHART_X1, 0.13, cz(s.limit)]]} color={C.wait} lineWidth={1.6} dashed dashSize={0.3} gapSize={0.2} />
          <Tag position={[CHART_X1 - 1.2, 0.15, cz(s.limit)]} offset={[0, 0.1, -0.35]} tone="wait">limit {fmt(s.limit, 1)}×</Tag>
        </>
      )}
      {[1, 16, 32, 48, 64].map((n) => (
        <Tag key={n} position={[cx(n), 0.1, CHART_Z0 + 0.35]} ghost>{n}</Tag>
      ))}
      <Move to={[cx(s.N), 0, cz(s.speedup)]} lambda={5}>
        <mesh position={[0, 0.5, 0]}>
          <sphereGeometry args={[0.2, 20, 20]} />
          <GlowMaterial color={C.ok} />
        </mesh>
        <mesh position={[0, 0.25, 0]}>
          <cylinderGeometry args={[0.025, 0.025, 0.5, 8]} />
          <GlowMaterial color={C.ok} />
        </mesh>
        <Tag position={[0, 0.9, 0]} tone="ok">N={s.N} · {fmt(s.speedup, 2)}×</Tag>
      </Move>
    </group>
  );
}

export const amdahlScene: SceneDef<AmdahlState> = {
  Scene: AmdahlScene,
  view: { iso: [0, 0.82, 0.57], target: [-0.5, 0, -1.6], w: 19.5, d: 14.5 },
};

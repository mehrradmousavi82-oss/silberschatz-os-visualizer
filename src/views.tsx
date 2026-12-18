import type { ComponentType } from 'react';
import type { AlgoId } from '@/engine/types';
import type { SceneDef } from '@/scene/types';
import type { EditorProps, PanelProps } from '@/components/telemetry/common';
import { cpuScene } from '@/scene/CpuScene';
import { syscallScene } from '@/scene/SyscallScene';
import { amdahlScene } from '@/scene/AmdahlScene';
import { raceScene, semScene, bufferScene, philScene } from '@/scene/SyncScenes';
import { ragScene, detectionScene, bankerScene } from '@/scene/DeadlockScenes';
import { CpuPanel, CpuEditor } from '@/components/telemetry/CpuPanel';
import { SyscallPanel, SyscallEditor, AmdahlPanel, AmdahlEditor } from '@/components/telemetry/M1Panels';
import { RacePanel, RaceEditor, SemPanel, SemEditor, BufferPanel, BufferEditor, PhilPanel, PhilEditor } from '@/components/telemetry/M2Panels';
import { RagPanel, RagEditor, DetectionPanel, DetectionEditor, BankerPanel, BankerEditor } from '@/components/telemetry/M3Panels';

export interface View {
  scene: SceneDef;
  Panel: ComponentType<PanelProps>;
  Editor: ComponentType<EditorProps>;
  editorTitle: string;
}

const cpu = (scene = cpuScene): View => ({ scene: scene as SceneDef, Panel: CpuPanel as any, Editor: CpuEditor as any, editorTitle: 'Process table' });

export const VIEWS: Record<AlgoId, View> = {
  syscall: { scene: syscallScene as SceneDef, Panel: SyscallPanel as any, Editor: SyscallEditor as any, editorTitle: 'System call scenario' },
  amdahl: { scene: amdahlScene as SceneDef, Panel: AmdahlPanel as any, Editor: AmdahlEditor as any, editorTitle: "Amdahl's Law parameters" },
  fcfs: cpu(), sjf: cpu(), srtf: cpu(), priority: cpu(), rr: cpu(),
  race: { scene: raceScene as SceneDef, Panel: RacePanel as any, Editor: RaceEditor as any, editorTitle: 'Race condition parameters' },
  semaphore: { scene: semScene as SceneDef, Panel: SemPanel as any, Editor: SemEditor as any, editorTitle: 'Semaphore workload' },
  buffer: { scene: bufferScene as SceneDef, Panel: BufferPanel as any, Editor: BufferEditor as any, editorTitle: 'Bounded-buffer parameters' },
  philosophers: { scene: philScene as SceneDef, Panel: PhilPanel as any, Editor: PhilEditor as any, editorTitle: 'Dining philosophers parameters' },
  rag: { scene: ragScene as SceneDef, Panel: RagPanel as any, Editor: RagEditor as any, editorTitle: 'Resource-allocation graph editor' },
  detection: { scene: detectionScene as SceneDef, Panel: DetectionPanel as any, Editor: DetectionEditor as any, editorTitle: 'Detection matrices' },
  banker: { scene: bankerScene as SceneDef, Panel: BankerPanel as any, Editor: BankerEditor as any, editorTitle: "Banker's matrices" },
};

# Silberschatz OS Lab

**An interactive 3D laboratory for Operating System Concepts.** Every algorithm in the first three modules of Silberschatz's textbook runs as a deterministic simulation you can step through, rewind, scrub and inspect, rendered as a piece of hardware on a 3D stage, with a lesson panel beside it that explains each step in plain language.

![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-R3F-000000?logo=threedotjs&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss&logoColor=white)
![Framer Motion](https://img.shields.io/badge/Framer_Motion-15-0055FF?logo=framer&logoColor=white)

![Resource-allocation graph with a four-process circular wait, rendered in crimson](docs/screenshots/rag-deadlock.png)

> The signature scene: P1→R2→P2→R3→P3→R4→P4→R1 closes a cycle, an interlock ring lights in crimson around it and the light pulses freeze. **Simulate preemption** takes one resource back and the ring opens:

![The same graph after preempting R4 from P4: the cycle is broken](docs/screenshots/rag-preempted.png)

## Run it

```bash
npm install && npm run dev
```

Other scripts: `npm run build` (typecheck + production bundle), `npm run typecheck`, `npm test` (engine assertions against textbook answers).

## What it is

A teaching tool and an engineering showcase. The UI is a fixed 100vh studio with no page scroll: a slim module rail on the left, a 3D stage in the centre, a two-tab lesson panel on the right and a floating time-travel dock at the bottom. The look is obsidian and anodized metal with frosted glass; colour appears only as light, and only to carry meaning:

| Signal | Colour | Means |
|---|---|---|
| Ice Cyan `#38BDF8` | running, on the CPU |
| Amber `#F59E0B` | waiting, requesting |
| Emerald `#10B981` | allocated, safe, ready |
| Crimson `#F43F5E` | deadlock, unsafe, race fault |

Headings use Inter and Space Grotesk; every number is JetBrains Mono with tabular figures so values never jitter while you scrub.

## Features

- **3D Isometric or 2D Top-Down Whiteboard.** One toggle (`V`) swaps the camera between an orbitable isometric view and a flat plan view for projecting on a wall. Each scene supplies its own framing, so the whole machine fits at any window size.
- **Time travel.** Play, pause, step back and forward, scrub, and run at 0.5x, 1x or 2x. Nothing can desync, because the engine computes the whole run up front (see Architecture) and playback is only an index.
- **Presentation Mode.** `P` collapses the sidebar and input drawers, enlarges the canvas and the lesson text, and keeps arrow-key stepping, for lectures.
- **Textbook presets and custom input.** A preset menu loads the classic example for each algorithm (the 24/3/3 FCFS convoy, the 5-process Banker dataset and so on). The Custom Input drawer edits process tables, graph edges and Allocation/Max matrices and rebuilds every frame immediately.
- **Concept & Intuition tab (default).** One or two plain sentences on what is happening, a three-step causal chain showing how the state was reached, a live rule tracker (Coffman conditions, critical-section requirements, mode bit and PCB, or process states) and an everyday analogy.
- **Matrices & Kernel Log tab.** Allocation / Max / Need / Available, PCB registers, Gantt chart and semaphore queues, plus a clickable log with the full narration of each step.
- **How it works.** A slide-over primer for each of the 14 algorithms, with an SVG diagram and the usual exam trap, to read before pressing Play.
- **Break the deadlock.** On the resource-allocation graph, preempt one resource from a process in the cycle and watch the others proceed, then restore it.
- **Honest HUD.** Labels are real DOM text projected from the scene, so they stay sharp at any zoom; an automated overlap check runs against every scene.

## The curriculum

Phase 1 is implemented. Phase 2 modules are already wired into the router and sidebar as `Phase 2 // Ready` stubs.

| # | Module | Silberschatz | Status | Algorithms |
|---|---|---|---|---|
| 1 | Processes, Interrupts and CPU Scheduling | Ch. 1-5 | Live | System call and interrupt lifecycle (mode bit, trap, PCB save, context switch); Amdahl's Law lab; FCFS, SJF, SRTF, Priority, Round Robin with live Gantt chart, waiting and turnaround times, and optional I/O bursts |
| 2 | Process Synchronization | Ch. 6-7 | Live | Race condition vs mutex (lost update); counting and binary semaphores with a blocked queue; bounded buffer with in/out pointers; dining philosophers (naive deadlock vs asymmetric fix) |
| 3 | Deadlock | Ch. 8 | Live | Resource-allocation graph with cycle detection and a custom graph editor; multi-instance deadlock detection (Work/Finish); Banker's algorithm with the safety algorithm and a "Simulate New Resource Request" panel |
| 4 | Main Memory | Ch. 9 | Phase 2 | Contiguous allocation (first, best, worst fit), paging and the TLB, segmentation |
| 5 | Virtual Memory | Ch. 10 | Phase 2 | Demand paging, FIFO / LRU / Optimal replacement, thrashing |
| 6 | Mass-Storage | Ch. 11 | Phase 2 | FCFS, SSTF, SCAN, C-SCAN, LOOK head movement; RAID layouts |

| | |
|---|---|
| ![Round Robin scheduling](docs/screenshots/cpu-round-robin.png) | ![Amdahl's Law](docs/screenshots/amdahl.png) |
| ![Dining philosophers](docs/screenshots/dining-philosophers.png) | ![Banker's algorithm denying an unsafe request](docs/screenshots/bankers-unsafe.png) |
| ![Race condition in the critical-section vault](docs/screenshots/race-condition.png) | ![System call crossing from the user ring to the kernel](docs/screenshots/syscall.png) |
| ![How it works primer](docs/screenshots/how-it-works.png) | |

## Architecture

Simulation, rendering and UI are separate layers that only meet at one data type.

```
 src/engine/            src/store/lab.ts            src/scene/  +  src/components/
┌─────────────────┐    ┌───────────────────┐    ┌──────────────────────────────────┐
│ params          │    │ Playback          │    │ R3F Stage (3D scene, camera rig) │
│   ──pure fn──►  │ ──►│ Controller        │ ──►│ DOM HUD labels                   │
│ SimulationFrame │    │ frames[], index,  │    │ Matrices, queues, Gantt          │
│ []  (immutable) │    │ playing, speed    │    │ Lesson panel + time-travel dock  │
└─────────────────┘    └───────────────────┘    └──────────────────────────────────┘
```

1. **Engine** (`src/engine/`). Every algorithm is a pure function from parameters to an immutable `SimulationFrame[]`. A frame holds the step index, clock tick, narration, entity states, highlights (`highlightedCycleIds`, `activeEdgeIds`, `cameraFocusTarget`) and metrics. No rendering code and no timers live here, so the engines are testable in plain Node.
2. **Playback Controller** (`src/store/lab.ts`). A zustand store holds the frames and an index. Play, step, scrub and speed only move the index; changing an input rebuilds the array. Scrubbing backwards is as exact as going forwards.
3. **R3F Stage** (`src/scene/`). Scenes are pure functions of the current frame. A camera rig fits each scene to the viewport from its declared extents, lerps between views and gives control back the moment you touch OrbitControls.
4. **Panels** (`src/components/`). The lesson, matrices, Gantt charts, queues and log all read the same frame. `src/learn/` derives the lesson from it without touching the engines.

Adding a Phase 2 module means one registry entry (`src/engine/registry.ts`), one engine, one scene, one panel, a lesson and a primer.

### Verified against the textbook

`npm test` asserts known answers rather than just "it runs": FCFS average waiting 17, SJF 7, SRTF 6.5, Round Robin 5.67; Amdahl 1.6x at 75% parallel on 2 cores, 2.29x on 4, with a 4x limit; the race run ends with counter 4 while the mutex run ends with 5 and never has two threads in the critical section; naive dining philosophers deadlock, asymmetric ones do not; the 4P/4R preset reports the exact cycle; and the Banker dataset yields the safe sequence `<P1, P3, P4, P0, P2>`, grants `P1(1,0,2)` and denies `P4(3,3,0)` as unsafe.

## Keyboard shortcuts

| Key | Action |
|---|---|
| `Space` | Play / pause |
| `←` / `→` (or `PageUp` / `PageDown`) | Step back / forward |
| `Home` / `End` | Jump to first / last frame |
| `P` | Toggle Presentation Mode |
| `V` | Toggle 3D Isometric / 2D Top-Down |
| `Esc` | Close an open drawer |

## Project layout

```
src/
  engine/        deterministic simulations + registry (no React, no Three)
  store/         zustand playback store and hash routing
  learn/         frame → lesson (causal chain, rules, analogy) and the preemption helper
  scene/         R3F stage, camera rig, HUD label layer and one scene per algorithm
  components/    app shell, UI kit, lesson tabs, primers, telemetry panels and input editors
  styles/        design tokens and component CSS
scripts/         engine-check.ts (textbook assertions)
```

## Roadmap

Phase 2 fills the three stubs: main-memory allocation and paging, virtual-memory page replacement, and disk scheduling on a 3D platter. The registry, router, sidebar slots and frame contract are already in place.

## Reference

Silberschatz, Galvin and Gagne, *Operating System Concepts*. This is an independent teaching project and is not affiliated with the authors or publisher.

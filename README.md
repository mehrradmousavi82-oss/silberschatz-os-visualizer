# Silberschatz OS Lab

**Operating systems you can step through.** Every algorithm in the first three modules of Silberschatz's textbook runs as a deterministic simulation inside an interactive article: a guiding question, a 3D figure you can play, rewind and scrub, the textbook tables for the current step, and the next lesson.

![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-R3F-000000?logo=threedotjs&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss&logoColor=white)

## Run it

```bash
npm install && npm run dev
```

Other scripts: `npm run build` (typecheck + production bundle), `npm run typecheck`, `npm test` (engine assertions against textbook answers).

## What it is

A curriculum home page and one article per algorithm, in a light and a dark theme.

- **Concept hub.** Search (`⌘K`, `Ctrl K` or `/`), chapter filters and a card per concept. Memory and disk appear as Phase 2 roadmap cards.
- **Lesson article.** A guiding question and plain-language intuition, then the figure with play, reset, scrubber and step buttons, and the one action that changes the story (break the deadlock, add a lock, submit a banker request).
- **Tables at this step.** Gantt chart, Allocation / Max / Need / Available, PCB registers, semaphore queues, the Coffman checklist, a kernel log and a custom input editor.

Colour carries one meaning everywhere, in the text and on the 3D meshes:

| Colour | Means |
|---|---|
| Teal `#2DD4BF` | allocated, running |
| Amber `#FBBF24` | requesting, waiting |
| Crimson `#F43F5E` | deadlock cycle, fault |
| Blue `#60A5FA` | ready, hungry, available |

The light theme uses deeper shades of the same hues so text and thin lines stay legible.

## The curriculum

Phase 1 is implemented. Phase 2 modules are listed on the roadmap and not built yet.

| # | Module | Silberschatz | Status | Algorithms |
|---|---|---|---|---|
| 1 | Processes, Interrupts and CPU Scheduling | Ch. 1-5 | Live | System call and interrupt lifecycle (mode bit, trap, PCB save, context switch); Amdahl's Law lab; FCFS, SJF, SRTF, Priority, Round Robin with live Gantt chart, waiting and turnaround times, and optional I/O bursts |
| 2 | Process Synchronization | Ch. 6-7 | Live | Race condition vs mutex (lost update); counting and binary semaphores with a blocked queue; bounded buffer with in/out pointers; dining philosophers (naive deadlock vs asymmetric fix) |
| 3 | Deadlock | Ch. 8 | Live | Resource-allocation graph with cycle detection and a custom graph editor; multi-instance deadlock detection (Work/Finish); Banker's algorithm with the safety algorithm and a "Simulate New Resource Request" panel |
| 4 | Main Memory | Ch. 9 | Phase 2 | Contiguous allocation (first, best, worst fit), paging and the TLB, segmentation |
| 5 | Virtual Memory | Ch. 10 | Phase 2 | Demand paging, FIFO / LRU / Optimal replacement, thrashing |
| 6 | Mass-Storage | Ch. 11 | Phase 2 | FCFS, SSTF, SCAN, C-SCAN, LOOK head movement; RAID layouts |


## Architecture

Simulation, rendering and UI are separate layers that only meet at one data type.

```
 src/engine/            src/store/lab.ts            src/scene/  +  src/components/
┌─────────────────┐    ┌───────────────────┐    ┌──────────────────────────────────┐
│ params          │    │ Playback          │    │ R3F Stage (3D scene, camera rig) │
│   ──pure fn──►  │ ──►│ Controller        │ ──►│ DOM HUD labels                   │
│ SimulationFrame │    │ frames[], index,  │    │ Matrices, queues, Gantt          │
│ []  (immutable) │    │ playing, speed    │    │ Lesson article + scrubber        │
└─────────────────┘    └───────────────────┘    └──────────────────────────────────┘
```

1. **Engine** (`src/engine/`). Every algorithm is a pure function from parameters to an immutable `SimulationFrame[]`. A frame holds the step index, clock tick, narration, entity states, highlights (`highlightedCycleIds`, `activeEdgeIds`, `cameraFocusTarget`) and metrics. No rendering code and no timers live here, so the engines are testable in plain Node.
2. **Playback Controller** (`src/store/lab.ts`). A zustand store holds the frames and an index. Play, step, scrub and speed only move the index; changing an input rebuilds the array. Scrubbing backwards is as exact as going forwards.
3. **R3F Stage** (`src/scene/`). Scenes are pure functions of the current frame. A camera rig fits each scene to the figure from its declared extents, lerps between views and gives control back the moment you touch OrbitControls. The three.js bundle only loads when a lesson is opened.
4. **Pages** (`src/components/`). The home page, the lesson article, matrices, Gantt charts, queues and log. All read the same frame. `src/learn/` derives the lesson from it without touching the engines.

Adding a Phase 2 module means one registry entry (`src/engine/registry.ts`), one engine, one scene, one panel, a lesson and a primer.

### Verified against the textbook

`npm test` asserts known answers rather than just "it runs": FCFS average waiting 17, SJF 7, SRTF 6.5, Round Robin 5.67; Amdahl 1.6x at 75% parallel on 2 cores, 2.29x on 4, with a 4x limit; the race run ends with counter 4 while the mutex run ends with 5 and never has two threads in the critical section; naive dining philosophers deadlock, asymmetric ones do not; the 4P/4R preset reports the exact cycle; and the Banker dataset yields the safe sequence `<P1, P3, P4, P0, P2>`, grants `P1(1,0,2)` and denies `P4(3,3,0)` as unsafe.

## Keyboard shortcuts

| Key | Action |
|---|---|
| `⌘K` / `Ctrl K` / `/` | Search concepts |
| `Space` | Play / pause (figure focused) |
| `←` / `→` | Step back / forward (figure focused) |
| `Home` / `End` | First / last step (figure focused) |
| `Esc` | Close search or leave full screen |

## Project layout

```
src/
  engine/        deterministic simulations + registry (no React, no Three)
  store/         zustand playback store (with hash routes) and page state
  learn/         frame → lesson (causal chain, rules, analogy) and the preemption helper
  scene/         R3F stage, camera rig, HUD label layer and one scene per algorithm
  components/    site header and home, lesson article, UI kit, tables and input editors
  styles/        design tokens and component CSS
scripts/         engine-check.ts (textbook assertions)
```

## Roadmap

Phase 2 fills the three stubs: main-memory allocation and paging, virtual-memory page replacement, and disk scheduling on a 3D platter. The registry, routes and frame contract are already in place.

## Reference

Silberschatz, Galvin and Gagne, *Operating System Concepts*. This is an independent teaching project and is not affiliated with the authors or publisher.

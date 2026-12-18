import { FrameBuilder, type SimulationFrame } from './types';

export type SyscallScenario = 'read' | 'timer';

export interface SyscallParams {
  scenario: SyscallScenario;
}

export type Actor = 'A' | 'B' | 'kernel';
export type PcbStatus = 'running' | 'ready' | 'waiting' | 'kernel';

export interface Regs {
  pc: string;
  sp: string;
  rax: string;
  rbx: string;
  flags: string;
}

export interface PcbView {
  pid: string;
  status: PcbStatus;
  /** Register file saved in the PCB (what the kernel will restore on dispatch). */
  saved: Regs;
  /** True when `saved` was written during the current frame. */
  justSaved: boolean;
}

export interface SyscallState {
  /** 1 = user mode, 0 = kernel mode. */
  modeBit: 0 | 1;
  actor: Actor;
  /** Live CPU registers. */
  cpu: Regs;
  pcbA: PcbView;
  pcbB: PcbView;
  readyQueue: string[];
  diskQueue: string[];
  diskBusy: boolean;
  trap: string | null;
  /** Which lifecycle phase (0-based) is active, for the checklist. */
  phase: number;
  phases: string[];
  scenario: SyscallScenario;
  transition: 'none' | 'trap' | 'return' | 'switch';
}

const R = (pc: string, sp: string, rax: string, rbx: string, flags = 'IF=1'): Regs => ({ pc, sp, rax, rbx, flags });

export function buildSyscallFrames(p: SyscallParams): SimulationFrame<SyscallState>[] {
  const fb = new FrameBuilder<SyscallState>();
  const isRead = p.scenario === 'read';
  const phases = isRead
    ? ['User code calls read()', 'Trap: mode bit 1 → 0', 'Save user context in PCB', 'sys_read validates + starts DMA', 'Block A, schedule B', 'Context switch → B, mode bit 0 → 1', 'Disk interrupt arrives (mode 1 → 0)', 'Handler wakes A (waiting → ready)', 'Context switch → A', 'Return to user mode (mode bit 0 → 1)']
    : ['A computes in user mode', 'Timer interrupt (mode 1 → 0)', 'Save A in PCB', 'Scheduler: quantum expired', 'Context switch A → B', 'Return to user mode (B)', 'Timer interrupt again', 'Context switch B → A', 'Return to user mode (A)'];

  const aUser = R('0x4010', '0x7ff0', '0x0', '0x2a', 'IF=1');
  const bUser = R('0x9200', '0x6fe0', '0x11', '0x07', 'IF=1');

  let pcbA: PcbView = { pid: 'A', status: 'running', saved: R('-', '-', '-', '-', '-'), justSaved: false };
  let pcbB: PcbView = { pid: 'B', status: 'ready', saved: bUser, justSaved: false };
  let cpu: Regs = aUser;
  let actor: Actor = 'A';
  let mode: 0 | 1 = 1;
  let ready: string[] = ['B'];
  let disk: string[] = [];
  let diskBusy = false;
  let trap: string | null = null;
  let phase = 0;
  let tick = 0;

  const emit = (
    title: string,
    narration: string,
    signal: 'run' | 'wait' | 'ok' | 'fault' | 'info',
    transition: SyscallState['transition'] = 'none',
    _focus: [number, number, number] | null = null,
  ) => {
    fb.push({
      clockTick: tick++,
      title,
      narration,
      signal,
      state: {
        modeBit: mode, actor, cpu: { ...cpu },
        pcbA: { ...pcbA, saved: { ...pcbA.saved } },
        pcbB: { ...pcbB, saved: { ...pcbB.saved } },
        readyQueue: [...ready], diskQueue: [...disk], diskBusy, trap, phase, phases, scenario: p.scenario, transition,
      },
      metrics: [
        { label: 'Mode bit', value: String(mode), tone: mode === 1 ? 'run' : 'wait' },
        { label: 'Executing', value: actor === 'kernel' ? 'kernel' : `proc ${actor}` },
        { label: 'PC', value: cpu.pc },
      ],
      highlights: { activeIds: [actor], cameraFocusTarget: null },
    });
    pcbA = { ...pcbA, justSaved: false };
    pcbB = { ...pcbB, justSaved: false };
  };

  if (isRead) {
    emit('Process A runs in user mode',
      'Process A executes ordinary instructions with the mode bit = 1 (user mode). In this mode privileged instructions (I/O, changing the page table, halting) are illegal, so a buggy or hostile program cannot take over the machine.',
      'run');

    phase = 0;
    cpu = { ...cpu, pc: '0x4018', rax: '0x0' };
    emit('A calls read(fd, buf, n)',
      'The C library wrapper loads the system-call number for read (0) into rax and the arguments into rdi/rsi/rdx. A system call is the only sanctioned way for user code to ask the kernel for a privileged service such as reading a file.',
      'run');

    phase = 1;
    trap = 'syscall';
    mode = 0; actor = 'kernel';
    cpu = { pc: '0xffff8000', sp: 'kstack', rax: '0x0', rbx: '0x2a', flags: 'IF=0' };
    emit('Trap: the hardware flips the mode bit to 0',
      'The `syscall` instruction is a software-generated trap. In one atomic step the CPU sets the mode bit to 0 (kernel mode), saves the user PC, switches to the kernel stack and jumps to the entry point from the trap vector. User code cannot choose the jump target, so it cannot run arbitrary code with kernel privilege.',
      'wait', 'trap', [3, 0, 0]);

    phase = 2;
    pcbA = { ...pcbA, status: 'kernel', saved: { ...aUser, pc: '0x4018', rax: '0x0' }, justSaved: true };
    emit('Kernel saves A\'s registers into its PCB',
      'The first job of the kernel entry stub is to push the user register file into process A\'s Process Control Block. Without this snapshot the kernel could not later resume A exactly where it left off.',
      'run', 'none', [3, 0, 0]);

    phase = 3;
    trap = 'sys_read';
    emit('sys_read: validate arguments, start the transfer',
      'The kernel indexes its system-call table with rax=0 and runs sys_read. It validates that fd is open and that buf lies in A\'s address space, then programs the disk controller (DMA). The data will arrive later by interrupt, so there is nothing for A to compute meanwhile.',
      'run');

    phase = 4;
    diskBusy = true;
    disk = ['A'];
    pcbA = { ...pcbA, status: 'waiting' };
    emit('A blocks: running → waiting',
      'The read cannot complete immediately, so the kernel moves A from the running state to the waiting state and puts its PCB on the disk device queue. Blocking instead of spinning keeps the CPU useful: the CPU scheduler now picks another ready process.',
      'wait');

    phase = 5;
    mode = 0;
    ready = [];
    pcbB = { ...pcbB, status: 'running' };
    cpu = { pc: '0xffff8a40', sp: 'kstack', rax: '0x11', rbx: '0x07', flags: 'IF=0' };
    emit('Context switch: load B\'s registers from its PCB',
      'A context switch saves the state of the old process in its PCB and loads the saved state of the new one. The kernel does no useful user work while switching, so it is pure overhead; hardware support (register banks, tagged TLBs) shortens it.',
      'run', 'switch', [-3, 0, 0]);

    mode = 1; actor = 'B';
    cpu = { ...bUser, pc: '0x9204' };
    emit('Return to user mode and run B',
      'A privileged return instruction (sysret/iret) restores B\'s PC and sets the mode bit back to 1. Process B now computes in user mode while A\'s disk read progresses in parallel with it - this overlap of CPU and I/O is the point of multiprogramming.',
      'run', 'return', [-3, 0, 0]);

    phase = 6;
    mode = 0; actor = 'kernel';
    trap = 'IRQ 14';
    diskBusy = false;
    pcbB = { ...pcbB, status: 'kernel', saved: { ...bUser, pc: '0x9210', rax: '0x13' }, justSaved: true };
    cpu = { pc: '0xffff8c00', sp: 'kstack', rax: '0x13', rbx: '0x07', flags: 'IF=0' };
    emit('Hardware interrupt: disk transfer complete',
      'The disk controller raises IRQ 14. The CPU finishes its current instruction, flips the mode bit to 0 and jumps through the interrupt vector table. Interrupts are asynchronous and come from hardware, unlike traps which the program itself triggers. B\'s registers are saved in its PCB because B is being interrupted mid-computation.',
      'fault', 'trap', [3, 0, 0]);

    phase = 7;
    disk = [];
    pcbA = { ...pcbA, status: 'ready' };
    ready = ['A'];
    emit('Interrupt handler: A becomes ready (waiting → ready)',
      'The device driver\'s handler copies the data to A\'s buffer, sets the return value (rax = bytes read) in A\'s saved registers, acknowledges the interrupt controller and moves A to the ready queue. A still has not run - it has only become eligible.',
      'ok');

    phase = 8;
    pcbB = { ...pcbB, status: 'ready' };
    ready = ['B'];
    pcbA = { ...pcbA, status: 'running', saved: { ...pcbA.saved, rax: '0x40' } };
    cpu = { pc: '0xffff8a40', sp: 'kstack', rax: '0x40', rbx: '0x2a', flags: 'IF=0' };
    emit('Scheduler picks A: context switch B → A',
      'A is now the best candidate, so the dispatcher saves B in its PCB (already done) and restores A\'s registers from PCB(A). B returns to the ready queue with its saved state intact.',
      'run', 'switch', [3, 0, 0]);

    phase = 9;
    mode = 1; actor = 'A'; trap = null; ready = ['B'];
    cpu = { pc: '0x401c', sp: '0x7ff0', rax: '0x40', rbx: '0x2a', flags: 'IF=1' };
    emit('Return to user mode: read() returns 64',
      'The mode bit goes back to 1 and A resumes at the instruction after the syscall with rax = 64 (bytes read). From A\'s point of view read() was an ordinary function call; the dual-mode machinery stayed invisible.',
      'ok', 'return', [3, 0, 0]);
  } else {
    emit('Process A runs in user mode',
      'A and B are CPU-bound. A runs with mode bit 1. The OS must keep control of the CPU, so before dispatching A it loaded the interval timer with a quantum.',
      'run');
    phase = 1;
    mode = 0; actor = 'kernel'; trap = 'IRQ 0 (timer)';
    cpu = { pc: '0xffff8100', sp: 'kstack', rax: '0x0', rbx: '0x2a', flags: 'IF=0' };
    emit('Timer interrupt: quantum expired',
      'The timer reaches zero and raises an interrupt. The hardware sets the mode bit to 0 and jumps to the timer handler. Without a timer, a process could loop forever and monopolise the CPU - the timer is what makes preemptive scheduling possible.',
      'fault', 'trap', [3, 0, 0]);
    phase = 2;
    pcbA = { ...pcbA, status: 'kernel', saved: { ...aUser, pc: '0x4030' }, justSaved: true };
    emit('Kernel saves A in its PCB',
      'The handler stores A\'s PC, stack pointer and general registers in PCB(A). These bytes are all that is needed to resume A later as if nothing had happened.',
      'run');
    phase = 3;
    pcbA = { ...pcbA, status: 'ready' };
    ready = ['B', 'A'];
    emit('Scheduler: A → ready queue tail',
      'The Round-Robin scheduler moves A from running to ready, appends it to the tail and picks the head of the ready queue (B).',
      'wait');
    phase = 4;
    pcbB = { ...pcbB, status: 'running' };
    ready = ['A'];
    cpu = { pc: '0xffff8a40', sp: 'kstack', rax: '0x11', rbx: '0x07', flags: 'IF=0' };
    emit('Context switch A → B',
      'The dispatcher loads B\'s saved registers from PCB(B). The cost of this step is pure overhead (typically a few microseconds).',
      'run', 'switch', [-3, 0, 0]);
    phase = 5;
    mode = 1; actor = 'B'; trap = null;
    cpu = { ...bUser };
    emit('Return to user mode: B runs',
      'The mode bit is set to 1 and B begins executing at its saved PC. A new quantum is loaded into the timer.',
      'run', 'return', [-3, 0, 0]);
    phase = 6;
    mode = 0; actor = 'kernel'; trap = 'IRQ 0 (timer)';
    pcbB = { ...pcbB, status: 'kernel', saved: { ...bUser, pc: '0x9230' }, justSaved: true };
    cpu = { pc: '0xffff8100', sp: 'kstack', rax: '0x13', rbx: '0x07', flags: 'IF=0' };
    emit('Timer interrupt again',
      'B\'s quantum expires and the same cycle repeats: mode bit 1 → 0, save B in PCB(B).',
      'fault', 'trap', [3, 0, 0]);
    phase = 7;
    pcbB = { ...pcbB, status: 'ready' };
    pcbA = { ...pcbA, status: 'running' };
    ready = ['B'];
    cpu = { pc: '0xffff8a40', sp: 'kstack', rax: '0x0', rbx: '0x2a', flags: 'IF=0' };
    emit('Context switch B → A',
      'The scheduler now chooses A (head of the queue). PCB(A)\'s saved registers are loaded back into the CPU.',
      'run', 'switch', [3, 0, 0]);
    phase = 8;
    mode = 1; actor = 'A'; trap = null;
    cpu = { ...aUser, pc: '0x4030' };
    emit('Return to user mode: A resumes exactly where it stopped',
      'A resumes at PC 0x4030, the instruction it was about to execute when the timer fired. Neither process noticed it was ever interrupted.',
      'ok', 'return', [3, 0, 0]);
  }
  return fb.frames;
}

export const SYSCALL_PRESETS = [
  { id: 'sc-read', label: 'Ch. 2.3 · read() system call', note: 'Trap → PCB save → block → context switch → interrupt → resume.', params: { scenario: 'read' as const } },
  { id: 'sc-timer', label: 'Ch. 1.4 · timer interrupt preemption', note: 'Hardware timer forces a context switch between two CPU-bound processes.', params: { scenario: 'timer' as const } },
];

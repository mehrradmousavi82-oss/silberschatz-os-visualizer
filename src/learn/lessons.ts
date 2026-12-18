/**
 * Editorial copy for the curriculum hub and the lesson articles. No simulation logic here.
 * In `figure`, `{run:…}`, `{wait:…}`, `{ready:…}` and `{fault:…}` colour a phrase to match the meshes.
 */
import type { AlgoId } from '@/engine/types';

export type Group = 'processes' | 'sync' | 'deadlock';

export const GROUP_LABEL: Record<Group, string> = {
  processes: 'Processes & CPU',
  sync: 'Synchronization',
  deadlock: 'Deadlock',
};

export interface Concept {
  id: string;
  title: string;
  group: Group;
  chapter: string;
  summary: string;
  /** Lessons behind this card; the first is where the card leads. */
  algos: AlgoId[];
  keywords: string;
}

export const CONCEPTS: Concept[] = [
  { id: 'syscall', title: 'System calls & interrupts', group: 'processes', chapter: 'Ch. 1–3', summary: 'A program knocks on the kernel’s door, and the CPU changes sides.', algos: ['syscall'], keywords: 'trap mode bit kernel user pcb context switch timer' },
  { id: 'amdahl', title: "Amdahl's Law", group: 'processes', chapter: 'Ch. 4', summary: 'The part you cannot split decides how fast you can ever go.', algos: ['amdahl'], keywords: 'speedup multicore parallel serial threads' },
  { id: 'cpu', title: 'CPU scheduling', group: 'processes', chapter: 'Ch. 5', summary: 'Five ways to choose who gets the processor next.', algos: ['fcfs', 'sjf', 'srtf', 'priority', 'rr'], keywords: 'fcfs sjf srtf priority round robin gantt waiting turnaround quantum' },
  { id: 'race', title: 'Race vs mutex', group: 'sync', chapter: 'Ch. 6', summary: 'Two threads update one counter and one update vanishes.', algos: ['race'], keywords: 'critical section lock lost update mutual exclusion' },
  { id: 'semaphore', title: 'Semaphores', group: 'sync', chapter: 'Ch. 6', summary: 'A counter that puts latecomers to sleep and wakes them in turn.', algos: ['semaphore'], keywords: 'wait signal binary counting blocked queue' },
  { id: 'buffer', title: 'Bounded buffer', group: 'sync', chapter: 'Ch. 7', summary: 'A producer and a consumer share a ring without tripping over each other.', algos: ['buffer'], keywords: 'producer consumer empty full ring' },
  { id: 'philosophers', title: 'Dining philosophers', group: 'sync', chapter: 'Ch. 7', summary: 'Everyone takes the left chopstick, and dinner stops forever.', algos: ['philosophers'], keywords: 'chopsticks starvation asymmetric deadlock' },
  { id: 'rag', title: 'Resource-allocation graph', group: 'deadlock', chapter: 'Ch. 8', summary: 'Draw who holds what, and watch the circle of waiting close.', algos: ['rag'], keywords: 'circular wait cycle coffman preemption' },
  { id: 'detection', title: 'Deadlock detection', group: 'deadlock', chapter: 'Ch. 8', summary: 'Pretend processes finish one by one and see who is left.', algos: ['detection'], keywords: 'work finish request matrix' },
  { id: 'banker', title: "Banker's algorithm", group: 'deadlock', chapter: 'Ch. 8', summary: 'Grant a request only if everyone can still finish.', algos: ['banker'], keywords: 'safe state unsafe need max available safety sequence avoidance' },
];

export interface LessonCopy {
  title: string;
  question: string;
  intuition: string[];
  figure: string;
}

const CPU_FIGURE = '{ready:Blue processes wait in the ready queue}, {run:the teal one holds the CPU}, and {wait:amber ones are blocked on I/O}. The ring on top of each prism drains as its burst is used up.';

export const LESSONS: Record<AlgoId, LessonCopy> = {
  syscall: {
    title: 'System calls and interrupts',
    question: 'How can a program read a file when it is not allowed to touch the disk?',
    intuition: [
      'Your program runs in user mode, where the hardware refuses anything that could harm other programs. Talking to a disk is one of those things, so it has to ask the operating system.',
      'Think of a bank counter. You do not walk into the vault: you hand a slip through the window, a clerk fetches what you asked for, and you get it back on your side of the glass. The system call is the slip, and the mode bit records which side of the glass the CPU is on.',
      'The clock can also interrupt without being asked. That is how one program is stopped so another gets a turn.',
    ],
    figure: 'The CPU token is {run:teal while it runs your code} and turns {wait:amber inside the kernel}. Watch the registers get {wait:saved into a process control block} before the kernel does any work.',
  },
  amdahl: {
    title: "Amdahl's Law",
    question: 'If you buy 64 cores, why is your program not 64 times faster?',
    intuition: [
      'Almost every job has a part that must happen in order, such as reading the input or combining the results. Extra cores cannot help with that part at all.',
      'Ten cooks can chop vegetables ten times faster, but the cake still needs its hour in the oven. The more cooks you add, the more the oven is all you are waiting for.',
    ],
    figure: '{wait:Amber is the serial part}, which one core must do alone. {run:Teal is the part that splits across cores}. Move the sliders and see how little the amber bar cares.',
  },
  fcfs: {
    title: 'First come, first served',
    question: 'Why can one slow customer ruin the afternoon for everyone behind them?',
    intuition: [
      'The simplest rule a scheduler can follow is the rule of a queue: whoever arrived first runs first, and keeps the CPU until it lets go.',
      'At a supermarket till, one full trolley in front means three people holding a single carton of milk each wait for all of it. Textbooks call this the convoy effect.',
    ],
    figure: CPU_FIGURE,
  },
  sjf: {
    title: 'Shortest job first',
    question: 'If you knew how long every job would take, which would you run first?',
    intuition: [
      'Letting the short jobs go first means fewer processes spend time waiting behind a long one. For a given set of waiting processes it gives the smallest average wait.',
      'It is the colleague who answers all the two-minute emails before starting the report. The catch: a real system has to guess how long the next CPU burst will be.',
    ],
    figure: CPU_FIGURE,
  },
  srtf: {
    title: 'Shortest remaining time first',
    question: 'Should a short newcomer be allowed to push ahead of a half-finished job?',
    intuition: [
      'This is shortest job first with permission to interrupt. Every arrival is compared with what is left of the running process, and the smaller amount wins.',
      'A repair shop might pause an engine rebuild to fix a flat tyre in ten minutes. The tyre owner leaves happy, and the engine is barely later than before.',
    ],
    figure: CPU_FIGURE,
  },
  priority: {
    title: 'Priority scheduling',
    question: 'What happens to the least important job if important ones never stop arriving?',
    intuition: [
      'Each process carries a number, and the most urgent ready process runs next. In this lab a smaller number means more urgent.',
      'A hospital emergency room works this way. It is fair to the critically ill and hard on the sprained ankle, which can wait all night. The usual cure is ageing: the longer you wait, the more urgent you become.',
    ],
    figure: CPU_FIGURE,
  },
  rr: {
    title: 'Round robin',
    question: 'How does one processor make five programs feel as if they all run at once?',
    intuition: [
      'Each process gets a small slice of time, the quantum. When the slice ends, the timer interrupts and the process goes to the back of the line.',
      'A chess master playing twenty boards makes one move at each and moves on. Nobody waits long for a reply. Take slices that are too small, though, and the walking between boards is all that happens.',
    ],
    figure: CPU_FIGURE,
  },
  race: {
    title: 'Race condition and mutex',
    question: 'How can one thread add one, another subtract one, and the total still come out wrong?',
    intuition: [
      'A line such as counter++ is really three steps: copy the value out, change the copy, write it back. A thread can be paused between any two of them.',
      'Two people edit the same shared shopping list from photos taken at the same moment. Whoever saves second wipes out the other change. A mutex is a single pen: you may only edit while you hold it.',
    ],
    figure: 'A thread is {ready:blue when ready}, {run:teal while it executes} and {wait:amber while it is held at the gate}. If {fault:both get into the critical section}, the glass chamber turns crimson.',
  },
  semaphore: {
    title: 'Semaphores',
    question: 'How do eight processes share three printers without anyone counting by hand?',
    intuition: [
      'A semaphore is a number that can only be changed through two operations. wait() takes a permit, or puts you to sleep if there is none. signal() gives a permit back and wakes a sleeper.',
      'A car park with a counter at the gate works the same way. When the sign shows zero, you queue; when a car leaves, the barrier lifts for the next one.',
    ],
    figure: '{wait:Amber processes are asleep on the waiting list} and {run:teal ones are inside the critical section}. The block behind the chamber shows S.value.',
  },
  buffer: {
    title: 'Bounded buffer',
    question: 'What should a fast producer do when there is nowhere left to put things?',
    intuition: [
      'A producer makes items and a consumer uses them, at different speeds. Between them sits a fixed number of slots arranged as a ring.',
      'A sushi belt only holds so many plates. The chef stops when it is full, the diner waits when it is empty, and only one hand reaches onto the belt at a time. Those three rules are the three semaphores: empty, full and mutex.',
    ],
    figure: '{run:Teal tokens are items in the ring}. The {run:teal pointer marks in}, the {wait:amber pointer marks out}, and the producer or consumer turns {wait:amber when it is blocked}.',
  },
  philosophers: {
    title: 'Dining philosophers',
    question: 'How can five polite people starve at a table full of food?',
    intuition: [
      'Each philosopher needs the chopstick on the left and the one on the right. There are only as many chopsticks as people, so neighbours have to share.',
      'If everyone picks up the left one first, every stick is taken and every hand waits for another. No one did anything wrong. Letting one seat reach in the other order breaks the circle.',
    ],
    figure: '{ready:Blue is hungry}, {run:teal is eating} and {wait:amber is waiting for a chopstick}. When everyone waits for someone else, {fault:the whole ring turns crimson}.',
  },
  rag: {
    title: 'Resource-allocation graph and circular wait',
    question: 'Why can four processes freeze forever even when none of them has crashed?',
    intuition: [
      'A process holds one resource and asks for another that is busy, so it waits. Waiting is normal. The trouble starts when the chain of who waits for whom loops back to its beginning.',
      'Four cars arrive at a four-way junction and each noses into one quarter. Every driver is waiting for the car on the right to move. Nobody is broken down, and nobody will ever move.',
      'Deadlock needs four conditions at once. Remove any one of them, for example by taking a resource back, and the circle opens.',
    ],
    figure: '{run:Teal arrows and tokens are allocated resources}, {wait:amber arrows are requests still waiting}, and {fault:crimson marks a deadlock cycle}.',
  },
  detection: {
    title: 'Deadlock detection',
    question: 'If a system never tries to prevent deadlock, how does it find out that one happened?',
    intuition: [
      'Take what is free right now. Find a process whose pending request fits, assume it finishes, and add everything it holds back to the pile. Repeat.',
      'It is like untangling a queue of people who each owe someone else: settle whoever can be settled today. Those still left when no one else can pay are stuck for good.',
    ],
    figure: '{run:Teal bars show what each process holds} and {wait:amber glass bars what it is asking for}. The {ready:blue columns are the Work vector}. Processes that can never finish {fault:turn crimson}.',
  },
  banker: {
    title: "Banker's algorithm",
    question: 'Why would a system refuse a request when it has the resources to satisfy it?',
    intuition: [
      'Every process declares the most it could ever need. Before granting a request, the system pretends to grant it and checks that some order still lets everyone finish.',
      'A small bank lends to builders who each need their full loan before they can repay anything. Hand out too much in small pieces and no builder can finish, so no money ever comes back. A careful banker keeps enough in the drawer to complete at least one.',
    ],
    figure: '{run:Teal bars are allocations}, {wait:amber glass bars are what each process may still need} and {ready:blue columns are what is available}. If no safe order exists, the stuck processes {fault:turn crimson}.',
  },
};

export const LESSON_ORDER: AlgoId[] = CONCEPTS.flatMap((c) => c.algos);
export const conceptOf = (a: AlgoId): Concept => CONCEPTS.find((c) => c.algos.includes(a))!;

/**
 * Floating pill header. Layout follows the floating pill navbars on 21st.dev
 * (https://21st.dev/@hasral/components/dashral-pill-header); the sun/moon segmented switch follows
 * the sliding theme switcher (https://21st.dev/@haydenbleasel/components/theme-switcher).
 */
import { useSite } from '@/store/site';
import type { Theme } from '@/theme';
import { Icon } from '../ui';

export function Mark() {
  return (
    <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-bg">
      {/* four nodes in a circle of waiting */}
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
        <path d="M6 5h8M15 6v8M14 15H6M5 14V6" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="5" cy="5" r="2.4" fill="var(--mesh-run)" /><circle cx="15" cy="5" r="2.4" fill="var(--mesh-wait)" />
        <circle cx="15" cy="15" r="2.4" fill="var(--mesh-run)" /><circle cx="5" cy="15" r="2.4" fill="var(--mesh-fault)" />
      </svg>
    </span>
  );
}

function ThemeToggle() {
  const theme = useSite((s) => s.theme);
  const setTheme = useSite((s) => s.setTheme);
  const opt = (value: Theme, icon: 'sun' | 'moon', label: string) => (
    <button
      type="button" aria-pressed={theme === value} aria-label={label} title={label} onClick={() => setTheme(value)}
      className={`relative z-10 grid h-9 w-9 place-items-center rounded-full transition-colors ${theme === value ? 'text-ink' : 'text-ink-3 hover:text-ink'}`}
    >
      <Icon name={icon} size={17} />
    </button>
  );
  return (
    <div role="group" aria-label="Colour theme" className="relative flex shrink-0 rounded-full border border-line bg-surface-2 p-0.5">
      <span aria-hidden="true" className={`absolute left-0.5 top-0.5 h-9 w-9 rounded-full border border-line-strong bg-surface transition-transform duration-200 ${theme === 'dark' ? 'translate-x-9' : ''}`} />
      {opt('light', 'sun', 'Light theme')}
      {opt('dark', 'moon', 'Dark theme')}
    </div>
  );
}

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

export function Header() {
  const setSearchOpen = useSite((s) => s.setSearchOpen);
  const link = 'whitespace-nowrap rounded-full px-3 py-2 text-[14px] font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink';
  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6">
      <div className="mx-auto flex max-w-[1080px] items-center gap-2 rounded-full border border-line bg-surface/85 py-1.5 pl-2 pr-2 shadow-[0_8px_30px_rgba(17,24,39,0.07)] backdrop-blur-md">
        <a href="#/" className="flex min-w-0 items-center gap-2.5 rounded-full pr-1">
          <Mark />
          <span translate="no" className="truncate font-display text-[15px] font-semibold text-ink max-[420px]:sr-only">Silberschatz OS Lab</span>
        </a>
        <nav aria-label="Main" className="ml-1 flex items-center max-md:hidden">
          <a className={link} href="#/curriculum">Curriculum</a>
          <a className={link} href="#/roadmap">Phase 2 Roadmap</a>
        </nav>
        <button
          type="button" onClick={() => setSearchOpen(true)} aria-haspopup="dialog" aria-label="Search concepts"
          className="ml-auto flex h-10 items-center gap-2 rounded-full border border-line px-3 text-[14px] text-ink-3 transition-colors hover:border-line-strong hover:text-ink max-sm:w-10 max-sm:justify-center max-sm:px-0"
        >
          <Icon name="search" />
          <span className="max-sm:hidden lg:mr-10">Search concepts…</span>
          <kbd className="max-sm:hidden">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
        </button>
        <ThemeToggle />
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-24 border-t border-line">
      <div className="mx-auto flex max-w-[1080px] flex-wrap items-start justify-between gap-8 px-5 py-10">
        <div className="max-w-md">
          <p translate="no" className="font-display text-[16px] font-semibold text-ink">Silberschatz OS Lab</p>
          <p className="mt-1 text-[14px] text-ink-3">Lessons follow the chapters of Operating System Concepts by Silberschatz, Galvin and Gagne. An independent study aid, not affiliated with the authors or publisher.</p>
        </div>
        <nav aria-label="Footer" className="flex flex-col items-start gap-1 text-[14px] text-ink-2">
          <a className="py-1 hover:text-ink hover:underline" href="#/curriculum">Curriculum</a>
          <a className="py-1 hover:text-ink hover:underline" href="#/roadmap">Phase 2 Roadmap</a>
          <a className="py-1 hover:text-ink hover:underline" href="https://github.com/mehrradmousavi82-oss/silberschatz-os-visualizer" target="_blank" rel="noreferrer">Source on GitHub</a>
        </nav>
      </div>
    </footer>
  );
}

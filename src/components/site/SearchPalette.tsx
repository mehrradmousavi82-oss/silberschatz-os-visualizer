/**
 * Instant concept search (⌘K, Ctrl K or /). Structure and keyboard model follow the 21st.dev
 * command palettes (https://21st.dev/@ddoemonn/components/command-palette), on a native <dialog>
 * so focus trapping and Escape come from the browser.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { MODULES } from '@/engine/registry';
import { lessonHref } from '@/store/lab';
import { useSite } from '@/store/site';
import { LESSONS, LESSON_ORDER, conceptOf, GROUP_LABEL } from '@/learn/lessons';
import { Icon } from '../ui';

interface Hit { href: string; title: string; hint: string; text: string }

const INDEX: Hit[] = [
  ...LESSON_ORDER.map((a) => {
    const c = conceptOf(a);
    return {
      href: lessonHref(a), title: LESSONS[a].title, hint: `${GROUP_LABEL[c.group]}, ${c.chapter}`,
      text: `${LESSONS[a].title} ${c.title} ${c.summary} ${c.keywords} ${a} ${c.chapter} ${GROUP_LABEL[c.group]}`.toLowerCase(),
    };
  }),
  ...MODULES.filter((m) => m.status === 'stub').map((m) => ({
    href: '#/roadmap', title: m.title, hint: `Coming in Phase 2, ${m.chapters}`,
    text: `${m.title} ${m.planned?.join(' ')} phase 2`.toLowerCase(),
  })),
];

export function SearchPalette() {
  const open = useSite((s) => s.searchOpen);
  const setOpen = useSite((s) => s.setSearchOpen);
  const dialog = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);

  const hits = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return INDEX.filter((h) => words.every((w) => h.text.includes(w)));
  }, [q]);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) { setQ(''); setActive(0); d.showModal(); }
    else if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el.matches('input:not([type="range"]), textarea, select, [contenteditable="true"]');
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(true); }
      else if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); setOpen(true); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [setOpen]);

  useEffect(() => { document.getElementById(`hit-${active}`)?.scrollIntoView({ block: 'nearest' }); }, [active]);

  const go = (h: Hit) => { setOpen(false); location.hash = h.href; };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(hits.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter' && hits[active]) { e.preventDefault(); go(hits[active]!); }
  };

  return (
    <dialog ref={dialog} className="palette" aria-label="Search concepts" onClose={() => setOpen(false)} onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Icon name="search" size={18} className="text-ink-3" />
        <input
          type="search" name="concept-search" autoComplete="off" spellCheck={false} autoFocus
          role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={hits[active] ? `hit-${active}` : undefined}
          aria-label="Search concepts" placeholder="Try “deadlock” or “round robin”…"
          className="h-14 min-w-0 flex-1 bg-transparent text-[16px] text-ink"
          value={q} onChange={(e) => { setQ(e.target.value); setActive(0); }} onKeyDown={onKey}
        />
        <button type="button" className="rounded-md" aria-label="Close search" onClick={() => setOpen(false)}><kbd>Esc</kbd></button>
      </div>
      <ul id="palette-list" role="listbox" aria-label="Matching concepts" className="max-h-[min(420px,56vh)] overflow-y-auto overscroll-contain p-2">
        {hits.map((h, i) => (
          <li key={h.title} id={`hit-${i}`} role="option" aria-selected={i === active} onPointerMove={() => setActive(i)} onClick={() => go(h)}
            className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2.5 ${i === active ? 'bg-surface-2' : ''}`}>
            <span className="min-w-0 truncate text-[15px] font-medium text-ink">{h.title}</span>
            <span className="shrink-0 text-[13px] text-ink-3 max-sm:hidden">{h.hint}</span>
          </li>
        ))}
      </ul>
      {!hits.length && <p className="px-5 pb-5 text-[14px] text-ink-3" role="status">No concept matches “{q}”. Try a chapter topic such as “scheduling” or “semaphore”.</p>}
    </dialog>
  );
}

/** Page-level UI state that is not part of a simulation: theme, search, curriculum filter. */
import { create } from 'zustand';
import type { Theme } from '@/theme';

export type Filter = 'all' | 'processes' | 'sync' | 'deadlock' | 'phase2';

interface SiteState {
  theme: Theme;
  query: string;
  filter: Filter;
  searchOpen: boolean;
  setTheme: (t: Theme) => void;
  setQuery: (q: string) => void;
  setFilter: (f: Filter) => void;
  setSearchOpen: (o: boolean) => void;
}

export const useSite = create<SiteState>((set) => ({
  // index.html sets the attribute before first paint, so there is no flash
  theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
  query: '',
  filter: 'all',
  searchOpen: false,
  setTheme: (theme) => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#08090A' : '#FAF9F6');
    try { localStorage.setItem('oslab-theme', theme); } catch { /* private mode: the choice lasts for this visit */ }
    set({ theme });
  },
  setQuery: (query) => set({ query }),
  setFilter: (filter) => set({ filter }),
  setSearchOpen: (searchOpen) => set({ searchOpen }),
}));

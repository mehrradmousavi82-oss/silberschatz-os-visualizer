import { lazy, Suspense, useEffect, useState } from 'react';
import { ALGOS } from '@/engine/registry';
import { parseHash, useLab } from '@/store/lab';
import { LESSONS } from '@/learn/lessons';
import { Footer, Header } from '@/components/site/Header';
import { Home } from '@/components/site/Home';
import { SearchPalette } from '@/components/site/SearchPalette';

// three.js only downloads when a lesson is opened
const LessonPage = lazy(() => import('@/components/lesson/LessonPage').then((m) => ({ default: m.LessonPage })));

function usePlayback() {
  const playing = useLab((s) => s.playing);
  const speed = useLab((s) => s.speed);
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => useLab.getState().step(1), 1000 / speed);
    return () => clearInterval(id);
  }, [playing, speed]);
}

/** The URL hash is the only router: it picks the lesson, or the home page and a section on it. */
function useRoute() {
  const [route, setRoute] = useState(parseHash);
  useEffect(() => {
    const on = () => setRoute(parseHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  useEffect(() => {
    useLab.getState().openAlgo(route.a);
    document.title = route.a ? `${LESSONS[route.a].title} | Silberschatz OS Lab` : 'Silberschatz OS Lab: operating systems you can step through';
    const section = route.section && document.getElementById(route.section);
    if (section) section.scrollIntoView();
    else window.scrollTo({ top: 0, behavior: 'instant' });
  }, [route]);

  return route;
}

export default function App() {
  usePlayback();
  useRoute();
  const algoId = useLab((s) => s.algoId);

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-4 focus:py-2 focus:text-bg"
        onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}
      >
        Skip to content
      </a>
      <Header />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {algoId && ALGOS[algoId] ? (
          <Suspense fallback={<p className="p-16 text-center text-ink-3" role="status">Loading the lesson…</p>}>
            <LessonPage key={algoId} algo={algoId} />
          </Suspense>
        ) : (
          <Home />
        )}
      </main>
      <Footer />
      <SearchPalette />
    </div>
  );
}

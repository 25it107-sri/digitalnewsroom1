import React, { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './index.css';

const NewsroomApp = lazy(() => import('./App'));
const ReaderApp = lazy(() => import('../../reader/src/App'));
const newsroomPrefixes = ['/stories/', '/queue/'];
const legacyNewsroomPaths = new Set([
  '/login',
  '/dashboard',
  '/planning',
  '/assignments',
  '/my-stories',
  '/breaking',
  '/scheduled',
  '/media',
  '/corrections',
  '/analytics',
  '/users',
  '/sections',
  '/settings',
]);
const pathname = window.location.pathname;
const isNewsroom = pathname === '/newsroom' || pathname.startsWith('/newsroom/');
const isLegacyNewsroom =
  legacyNewsroomPaths.has(pathname) || newsroomPrefixes.some((prefix) => pathname.startsWith(prefix));

if (isLegacyNewsroom && !isNewsroom) {
  window.location.replace(`/newsroom${pathname}${window.location.search}${window.location.hash}`);
} else {
  const root = ReactDOM.createRoot(document.getElementById('root')!);
  const render = (app: React.ReactNode, basename: string) => {
    root.render(
      <React.StrictMode>
        <BrowserRouter basename={basename}>
          <Suspense fallback={<div className="p-8 text-center" role="status">Loading Digital News...</div>}>
            {app}
          </Suspense>
        </BrowserRouter>
      </React.StrictMode>,
    );
  };

  if (isNewsroom) {
    render(<NewsroomApp />, '/newsroom');
  } else {
    import('../../reader/src/index.css')
      .then(() => render(<ReaderApp />, '/'))
      .catch((error: unknown) => {
        console.error('Unable to load public reader styles', error);
        render(<ReaderApp />, '/');
      });
  }
}

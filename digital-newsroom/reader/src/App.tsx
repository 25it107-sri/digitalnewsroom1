import { lazy, Suspense, type ReactNode } from 'react';
import { Route, Routes } from 'react-router-dom';
import ReaderLayout from './components/ReaderLayout';
import { LoadingState, NotFoundState } from './components/PageStates';

const ArticlePage = lazy(() => import('./pages/ArticlePage'));
const BreakingPage = lazy(() => import('./pages/BreakingPage'));
const HomePage = lazy(() => import('./pages/HomePage'));
const SearchPage = lazy(() => import('./pages/SearchPage'));
const SectionPage = lazy(() => import('./pages/SectionPage'));
const TagPage = lazy(() => import('./pages/TagPage'));

function lazyPage(page: ReactNode) {
  return <Suspense fallback={<LoadingState />}>{page}</Suspense>;
}

export default function App() {
  return (
    <Routes>
      <Route element={<ReaderLayout />}>
        <Route index element={lazyPage(<HomePage />)} />
        <Route path="breaking-news" element={lazyPage(<BreakingPage />)} />
        <Route path="sections/:slug" element={lazyPage(<SectionPage />)} />
        <Route path="articles/:slug" element={lazyPage(<ArticlePage />)} />
        <Route path="search" element={lazyPage(<SearchPage />)} />
        <Route path="tags/:slug" element={lazyPage(<TagPage />)} />
        <Route path=":sectionSlug/:slug" element={lazyPage(<ArticlePage />)} />
        <Route path="*" element={<NotFoundState />} />
      </Route>
    </Routes>
  );
}

import { FormEvent, useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { Menu, Newspaper, Search, X } from 'lucide-react';
import { usePublicData } from '../lib/use-public-data';
import type { Section } from '../types';

const newsroomUrl = import.meta.env.VITE_NEWSROOM_URL || 'https://digitalnewsroom1-7k70udmff-25it107-sris-projects.vercel.app/login';

export default function ReaderLayout() {
  const sections = usePublicData<Section[]>('/sections');
  const [query, setQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = query.trim();
    if (value) navigate(`/search?q=${encodeURIComponent(value)}`);
    setMenuOpen(false);
  }

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <header className="border-b border-rule bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-5 px-4 py-5 sm:px-8">
          <Link to="/" className="flex items-center gap-3 text-ink" aria-label="Digital News home">
            <Newspaper className="h-8 w-8 text-breaking" aria-hidden="true" />
            <span className="font-headline text-3xl font-bold tracking-tight sm:text-4xl">Digital News</span>
          </Link>
          <form onSubmit={submitSearch} role="search" className="hidden max-w-sm flex-1 items-center border-b border-ink sm:flex">
            <label className="sr-only" htmlFor="desktop-search">Search news</label>
            <input
              id="desktop-search"
              className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm outline-none"
              placeholder="Search news"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <button type="submit" className="p-2" aria-label="Submit search">
              <Search className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
          <button
            type="button"
            className="rounded p-2 sm:hidden"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
        <nav aria-label="Main navigation" className={`${menuOpen ? 'block' : 'hidden'} border-t border-rule sm:block`}>
          <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-2 sm:flex-row sm:items-center sm:px-8">
            <Link className="nav-link" to="/" onClick={() => setMenuOpen(false)}>Home</Link>
            <Link className="nav-link text-breaking" to="/breaking-news" onClick={() => setMenuOpen(false)}>Breaking</Link>
            <a className="nav-link" href={newsroomUrl} onClick={() => setMenuOpen(false)}>Newsroom sign-in</a>
            {sections.data?.map((section) => (
              <Link className="nav-link" key={section.id} to={`/sections/${encodeURIComponent(section.slug)}`} onClick={() => setMenuOpen(false)}>
                {section.name}
              </Link>
            ))}
            <form onSubmit={submitSearch} role="search" className="mt-2 flex border-b border-ink sm:hidden">
              <label className="sr-only" htmlFor="mobile-search">Search news</label>
              <input
                id="mobile-search"
                className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm outline-none"
                placeholder="Search news"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <button type="submit" className="p-2" aria-label="Submit search">
                <Search className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        </nav>
      </header>
      <main id="main-content" className="mx-auto min-h-[65vh] max-w-7xl px-4 py-8 sm:px-8 sm:py-12">
        <Outlet />
      </main>
      <footer className="border-t border-rule bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span className="font-headline text-lg font-bold text-ink">Digital News</span>
          <p>Independent reporting. Published stories only.</p>
        </div>
      </footer>
    </>
  );
}

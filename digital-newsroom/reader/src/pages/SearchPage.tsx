import { Search } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { ArticleCard } from '../components/ArticleCard';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates';
import { Pagination } from '../components/Pagination';
import { Seo } from '../components/Seo';
import { paginationPath } from '../lib/article-path';
import { usePublicData } from '../lib/use-public-data';
import type { SearchPage as SearchPageData, Section, Tag } from '../types';

export default function SearchPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const query = params.get('q')?.trim() || '';
  const section = params.get('section') || '';
  const tag = params.get('tag') || '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [input, setInput] = useState(query);
  useEffect(() => setInput(query), [query]);
  const sections = usePublicData<Section[]>('/sections');
  const tags = usePublicData<Tag[]>('/tags');
  const searchParams = new URLSearchParams();
  searchParams.set('q', query);
  searchParams.set('page', String(page));
  searchParams.set('limit', '12');
  if (section) searchParams.set('section', section);
  if (tag) searchParams.set('tag', tag);
  const result = usePublicData<SearchPageData>(
    query ? `/search?${searchParams.toString()}` : null,
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = input.trim();
    if (value) {
      const next = new URLSearchParams(params);
      next.set('q', value);
      next.delete('page');
      navigate(`/search?${next.toString()}`);
    }
  }

  function updateFilter(key: 'section' | 'tag', value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('page');
    navigate(`/search?${next.toString()}`);
  }

  return (
    <>
      <Seo title={query ? `Search: ${query} | Digital News Reader` : 'Search | Digital News Reader'} />
      <h1 className="font-headline text-4xl font-bold">Search</h1>
      <form onSubmit={submit} role="search" className="mt-5 flex max-w-2xl border-b-2 border-ink">
        <label className="sr-only" htmlFor="reader-search">Search published articles</label>
        <input
          id="reader-search"
          className="min-w-0 flex-1 py-3 text-lg outline-none"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Search published articles"
        />
        <button type="submit" className="px-3" aria-label="Search">
          <Search aria-hidden="true" />
        </button>
      </form>
      <div className="mt-4 flex flex-wrap gap-4">
        <div>
          <label htmlFor="search-section" className="mr-2 text-sm font-bold">Section</label>
          <select
            id="search-section"
            className="border border-rule bg-white px-3 py-2 text-sm"
            value={section}
            onChange={(event) => updateFilter('section', event.target.value)}
          >
            <option value="">All sections</option>
            {sections.data?.map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="search-tag" className="mr-2 text-sm font-bold">Topic</label>
          <select
            id="search-tag"
            className="border border-rule bg-white px-3 py-2 text-sm"
            value={tag}
            onChange={(event) => updateFilter('tag', event.target.value)}
          >
            <option value="">All topics</option>
            {tags.data?.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
        </div>
      </div>
      {!query && <p className="mt-4 text-muted">Search headlines, article text, topics and sections.</p>}
      {result.loading && <LoadingState />}
      {result.error && <ErrorState message={result.error} />}
      {result.data && (
        <section className="mt-8" aria-labelledby="search-results-heading">
          <h2 id="search-results-heading" className="mb-5 text-sm text-muted">
            {result.data.total} {result.data.total === 1 ? 'result' : 'results'} for “{result.data.query}”
          </h2>
          {result.data.items.length ? (
            <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {result.data.items.map((article) => <ArticleCard key={article.id} article={article} />)}
            </div>
          ) : <EmptyState>No published articles matched your search.</EmptyState>}
          <Pagination
            page={result.data.page}
            totalPages={result.data.totalPages}
            href={(next) => paginationPath('/search', params.toString(), next)}
          />
        </section>
      )}
    </>
  );
}

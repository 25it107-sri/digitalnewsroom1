import { useSearchParams, useParams } from 'react-router-dom';
import { ArticleCard } from '../components/ArticleCard';
import { EmptyState, ErrorState, LoadingState, NotFoundState } from '../components/PageStates';
import { Pagination } from '../components/Pagination';
import { Seo } from '../components/Seo';
import { paginationPath } from '../lib/article-path';
import { usePublicData } from '../lib/use-public-data';
import type { SectionPage as SectionPageData } from '../types';

export default function SectionPage() {
  const { slug = '' } = useParams();
  const [params] = useSearchParams();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const result = usePublicData<SectionPageData>(`/sections/${encodeURIComponent(slug)}/articles?page=${page}&limit=12`);
  if (result.loading) return <LoadingState />;
  if (result.error) return result.error === 'Section not found' ? <NotFoundState /> : <ErrorState message={result.error} />;
  if (!result.data) return <NotFoundState />;

  return (
    <>
      <Seo title={`${result.data.section.name} | Digital News`} description={result.data.section.description} />
      <div className="mb-8 border-b-2 border-ink pb-4">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-muted">Section</p>
        <h1 className="mt-2 font-headline text-4xl font-bold sm:text-5xl">{result.data.section.name}</h1>
        {result.data.section.description && <p className="mt-3 max-w-2xl text-muted">{result.data.section.description}</p>}
      </div>
      {result.data.items.length ? (
        <>
          <ArticleCard article={result.data.items[0]} featured />
          {result.data.items.length > 1 && (
            <div className="mt-9 grid gap-x-8 gap-y-10 border-t border-rule pt-8 sm:grid-cols-2 lg:grid-cols-3">
              {result.data.items.slice(1).map((article) => <ArticleCard key={article.id} article={article} />)}
            </div>
          )}
        </>
      ) : <EmptyState />}
      <Pagination page={result.data.page} totalPages={result.data.totalPages} href={(next) => paginationPath(`/sections/${encodeURIComponent(slug)}`, '', next)} />
    </>
  );
}

import { useParams, useSearchParams } from 'react-router-dom';
import { ArticleCard } from '../components/ArticleCard';
import { EmptyState, ErrorState, LoadingState, NotFoundState } from '../components/PageStates';
import { Pagination } from '../components/Pagination';
import { Seo } from '../components/Seo';
import { paginationPath } from '../lib/article-path';
import { usePublicData } from '../lib/use-public-data';
import type { TagPage as TagPageData } from '../types';

export default function TagPage() {
  const { slug = '' } = useParams();
  const [params] = useSearchParams();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const result = usePublicData<TagPageData>(`/tags/${encodeURIComponent(slug)}/articles?page=${page}&limit=12`);
  if (result.loading) return <LoadingState />;
  if (result.error) return result.error === 'Tag not found' ? <NotFoundState /> : <ErrorState message={result.error} />;
  if (!result.data) return <NotFoundState />;

  return (
    <>
      <Seo title={`#${result.data.tag.name} | Digital News`} />
      <div className="mb-8 border-b-2 border-ink pb-4">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-muted">Topic</p>
        <h1 className="mt-2 font-headline text-4xl font-bold">#{result.data.tag.name}</h1>
      </div>
      {result.data.items.length ? (
        <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {result.data.items.map((article) => <ArticleCard key={article.id} article={article} />)}
        </div>
      ) : <EmptyState />}
      <Pagination page={result.data.page} totalPages={result.data.totalPages} href={(next) => paginationPath(`/tags/${encodeURIComponent(slug)}`, '', next)} />
    </>
  );
}

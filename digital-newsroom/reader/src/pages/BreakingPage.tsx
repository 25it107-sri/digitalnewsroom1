import { useSearchParams } from 'react-router-dom';
import { ArticleCard } from '../components/ArticleCard';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates';
import { Pagination } from '../components/Pagination';
import { Seo } from '../components/Seo';
import { paginationPath } from '../lib/article-path';
import { usePublicData } from '../lib/use-public-data';
import type { ArticlePage } from '../types';

export default function BreakingPage() {
  const [params] = useSearchParams();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const result = usePublicData<ArticlePage>(`/breaking-news?page=${page}&limit=12`);
  return (
    <>
      <Seo title="Breaking News | Digital News" />
      <div className="mb-8 border-b-2 border-breaking pb-4">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-breaking">Live desk</p>
        <h1 className="mt-2 font-headline text-4xl font-bold sm:text-5xl">Breaking News</h1>
      </div>
      {result.loading && <LoadingState />}
      {result.error && <ErrorState message={result.error} />}
      {result.data && (
        <>
          {result.data.items.length ? (
            <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {result.data.items.map((article) => <ArticleCard key={article.id} article={article} />)}
            </div>
          ) : <EmptyState>There are no published breaking stories right now.</EmptyState>}
          <Pagination page={result.data.page} totalPages={result.data.totalPages} href={(next) => paginationPath('/breaking-news', '', next)} />
        </>
      )}
    </>
  );
}

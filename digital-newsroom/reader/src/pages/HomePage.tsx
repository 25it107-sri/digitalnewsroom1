import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { ArticleCard } from '../components/ArticleCard';
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates';
import { Seo } from '../components/Seo';
import { usePublicData } from '../lib/use-public-data';
import type { ArticlePage, PopularPage, Section } from '../types';

export default function HomePage() {
  const latest = usePublicData<ArticlePage>('/articles?limit=10');
  const featured = usePublicData<ArticlePage>('/articles?priority=URGENT,HIGH&limit=1');
  const breaking = usePublicData<ArticlePage>('/breaking-news?limit=3');
  const popular = usePublicData<PopularPage>('/popular?limit=3');
  const sections = usePublicData<Section[]>('/sections');
  if (latest.loading || featured.loading || breaking.loading || sections.loading) return <LoadingState />;
  const error = latest.error || featured.error || breaking.error || sections.error;
  const featureArticle = featured.data?.items[0] ?? latest.data?.items[0];
  const latestItems = latest.data?.items.filter((article) => article.id !== featureArticle?.id) ?? [];

  return (
    <>
      <Seo title="Digital News Reader Website | Latest reporting and analysis" />
      {error && <ErrorState message={error} />}
      {!error && (
        <>
          {breaking.data?.items.length ? (
            <section aria-labelledby="breaking-heading" className="mb-10 border-y-2 border-breaking py-5">
              <div className="mb-4 flex items-center justify-between">
                <h1 id="breaking-heading" className="text-sm font-bold uppercase tracking-[0.18em] text-breaking">Breaking news</h1>
                <Link to="/breaking-news" className="inline-flex items-center gap-1 text-sm font-bold">
                  More <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
              <div className="grid gap-6 md:grid-cols-3">
                {breaking.data.items.map((article) => <ArticleCard key={article.id} article={article} />)}
              </div>
            </section>
          ) : null}
          {featureArticle && (
            <section aria-labelledby="featured-heading">
              <div className="mb-5 flex items-center gap-3">
                <span className="h-7 w-1 bg-breaking" aria-hidden="true" />
                <h1 id="featured-heading" className="text-sm font-bold uppercase tracking-[0.18em]">Featured news</h1>
              </div>
              <ArticleCard article={featureArticle} featured />
            </section>
          )}
          {latestItems.length ? (
            <section aria-labelledby="latest-heading" className="mt-10 border-t border-rule pt-7">
              <h2 id="latest-heading" className="mb-5 text-sm font-bold uppercase tracking-[0.18em]">Latest news</h2>
              <div className="grid gap-x-7 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
                {latestItems.map((article) => <ArticleCard key={article.id} article={article} />)}
              </div>
            </section>
          ) : !featureArticle && !error ? <EmptyState /> : null}
          {popular.error && <ErrorState message={popular.error} />}
          {popular.data?.items.length ? (
            <section aria-labelledby="popular-heading" className="mt-12 border-t-2 border-ink pt-6">
              <h2 id="popular-heading" className="mb-5 font-headline text-2xl font-bold">Popular stories</h2>
              <div className="grid gap-x-7 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
                {popular.data.items.map((article) => (
                  <div key={article.id}>
                    <ArticleCard article={article} />
                    <p className="mt-2 text-xs font-bold uppercase tracking-wide text-muted">{article.views.toLocaleString()} views in the last 30 days</p>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
          {sections.data?.length ? (
            <section aria-labelledby="sections-heading" className="mt-12 border-t-2 border-ink pt-6">
              <h2 id="sections-heading" className="mb-4 font-headline text-2xl font-bold">Explore sections</h2>
              <div className="flex flex-wrap gap-3">
                {sections.data.map((section) => (
                  <Link key={section.id} className="border border-rule px-4 py-2 text-sm font-bold hover:border-ink" to={`/sections/${encodeURIComponent(section.slug)}`}>
                    {section.name} <span className="text-muted">({section.articleCount})</span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
        </>
      )}
    </>
  );
}

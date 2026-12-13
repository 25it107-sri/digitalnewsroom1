import DOMPurify from 'dompurify';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArticleCard, formatDate } from '../components/ArticleCard';
import { EmptyState, ErrorState, LoadingState, NotFoundState } from '../components/PageStates';
import { Seo } from '../components/Seo';
import { recordArticleView } from '../lib/api';
import { usePublicData } from '../lib/use-public-data';
import type { Article, ArticlePage } from '../types';

export default function ArticlePage() {
  const { slug = '' } = useParams();
  const articleState = usePublicData<Article>(`/articles/${encodeURIComponent(slug)}`);
  const article = articleState.data;
  const related = usePublicData<ArticlePage>(article ? `/articles/${encodeURIComponent(article.id)}/related?limit=3` : null);
  const viewedIds = useRef(new Set<string>());
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    if (!article || viewedIds.current.has(article.id)) return;
    viewedIds.current.add(article.id);
    recordArticleView(article.id).catch((error: unknown) => console.error('Could not record public article view', error));
  }, [article]);

  useEffect(() => setImageFailed(false), [article?.id]);

  if (articleState.loading) return <LoadingState label="Loading article" />;
  if (articleState.error) {
    return articleState.error === 'Article not found' ? <NotFoundState /> : <ErrorState message={articleState.error} />;
  }
  if (!article) return <NotFoundState />;

  const description = article.standfirst || article.headline;
  const image = article.featuredImage ? new URL(article.featuredImage.url, window.location.origin).toString() : null;
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: article.headline,
    description,
    datePublished: article.publishedAt,
    dateModified: article.updatedAt || article.publishedAt,
    author: article.author.byline ? { '@type': 'Person', name: article.author.byline } : undefined,
    image: image ? [image] : undefined,
    articleSection: article.section.name,
    keywords: article.tags.map((tag) => tag.name).join(', '),
    mainEntityOfPage: article.publishedUrl || window.location.href,
  };

  return (
    <article>
      <Seo
        title={`${article.headline} | Digital News`}
        description={description}
        canonical={article.publishedUrl}
        image={image}
        type="article"
        structuredData={structuredData}
      />
      <div className="mx-auto max-w-4xl">
        <div className="mb-4 flex flex-wrap items-center gap-3 text-xs font-bold uppercase tracking-[0.14em]">
          <Link className="text-muted hover:text-ink" to={`/sections/${encodeURIComponent(article.section.slug)}`}>{article.section.name}</Link>
          {article.isBreaking && <span className="text-breaking">Breaking News</span>}
        </div>
        <h1 className="font-headline text-4xl font-bold leading-[1.08] tracking-tight sm:text-6xl">{article.headline}</h1>
        {article.standfirst && <p className="mt-5 text-xl leading-relaxed text-muted sm:text-2xl">{article.standfirst}</p>}
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-rule pb-5 text-sm text-muted">
          {article.author.byline && <span>By <strong className="text-ink">{article.author.byline}</strong></span>}
          {article.publishedAt && <time dateTime={article.publishedAt}>{formatDate(article.publishedAt)}</time>}
          {article.publishedAt && new Date(article.updatedAt) > new Date(article.publishedAt) && (
            <span>Updated <time dateTime={article.updatedAt}>{formatDate(article.updatedAt)}</time></span>
          )}
        </div>
        {article.featuredImage && !imageFailed && (
          <figure className="my-7">
            <img
              src={article.featuredImage.url}
              alt={article.imageCaption || article.featuredImage.caption || ''}
              loading="lazy"
              decoding="async"
              onError={() => setImageFailed(true)}
              className="max-h-[38rem] w-full bg-slate-100 object-cover"
            />
            {(article.imageCaption || article.featuredImage.credit || article.imageCredit) && (
              <figcaption className="mt-2 text-xs text-muted">
                {article.imageCaption || article.featuredImage.caption}
                {(article.imageCredit || article.featuredImage.credit) && ` Photo: ${article.imageCredit || article.featuredImage.credit}`}
              </figcaption>
            )}
          </figure>
        )}
        {article.corrections.length > 0 && (
          <aside aria-label="Corrections" className="my-7 border-l-4 border-breaking bg-red-50 px-5 py-4">
            <h2 className="font-bold text-breaking">Correction{article.corrections.length > 1 ? 's' : ''}</h2>
            <ul className="mt-2 space-y-2 text-sm leading-relaxed">
              {article.corrections.map((correction, index) => (
                <li key={`${correction.versionNumber ?? correction.createdAt}-${index}`}>
                  <time className="mr-2 text-xs text-muted" dateTime={correction.createdAt}>{formatDate(correction.createdAt)}</time>
                  {correction.publicNote}
                </li>
              ))}
            </ul>
          </aside>
        )}
        <div
          className="article-body mx-auto max-w-none font-headline"
          dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(article.body, { USE_PROFILES: { html: true } }) }}
        />
        {article.tags.length > 0 && (
          <nav aria-label="Article topics" className="mt-9 flex flex-wrap gap-2 border-t border-rule pt-5">
            {article.tags.map((tag) => (
              <Link key={tag.slug} className="border border-rule px-3 py-1 text-sm hover:border-ink" to={`/tags/${encodeURIComponent(tag.slug)}`}>
                #{tag.name}
              </Link>
            ))}
          </nav>
        )}
      </div>
      {related.error && <div className="mt-10"><ErrorState message={related.error} /></div>}
      {related.loading && <div className="mt-10"><LoadingState label="Loading related stories" /></div>}
      {related.data && (
        <section aria-labelledby="related-heading" className="mt-12 border-t-2 border-ink pt-6">
          <h2 id="related-heading" className="mb-6 font-headline text-3xl font-bold">Related stories</h2>
          {related.data.items.length ? (
            <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {related.data.items.map((item) => <ArticleCard key={item.id} article={item} />)}
            </div>
          ) : <EmptyState>No related published stories are available.</EmptyState>}
        </section>
      )}
    </article>
  );
}

import { ArrowRight, Clock3 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { articlePath } from '../lib/article-path';
import type { Article } from '../types';

export function formatDate(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function ArticleCard({ article, featured = false }: { article: Article; featured?: boolean }) {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <article className={`group flex min-w-0 flex-col ${featured ? 'lg:grid lg:grid-cols-2 lg:gap-8' : ''}`}>
      {article.featuredImage && !imageFailed && (
        <Link to={articlePath(article)} tabIndex={-1} aria-hidden="true" className={featured ? 'mb-5 lg:mb-0' : 'mb-4'}>
          <img
            src={article.featuredImage.url}
            alt={article.imageCaption || article.featuredImage.caption || ''}
            loading="lazy"
            decoding="async"
            onError={() => setImageFailed(true)}
            className="aspect-[16/9] w-full bg-slate-100 object-cover"
          />
        </Link>
      )}
      <div className={featured ? 'flex flex-col justify-center' : ''}>
        <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold uppercase tracking-[0.12em]">
          {article.isBreaking && <span className="text-breaking">Breaking</span>}
          <Link className="text-muted hover:text-ink" to={`/sections/${encodeURIComponent(article.section.slug)}`}>
            {article.section.name}
          </Link>
        </div>
        <h2 className={`font-headline font-bold leading-tight tracking-tight group-hover:underline ${featured ? 'text-3xl sm:text-5xl' : 'text-2xl'}`}>
          <Link to={articlePath(article)}>{article.headline}</Link>
        </h2>
        {article.standfirst && <p className={`mt-3 leading-relaxed text-muted ${featured ? 'text-lg' : ''}`}>{article.standfirst}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
          {article.author.byline && <span>By {article.author.byline}</span>}
          {article.publishedAt && (
            <span className="inline-flex items-center gap-1">
              <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
              <time dateTime={article.publishedAt}>{formatDate(article.publishedAt)}</time>
            </span>
          )}
        </div>
        {!featured && (
          <Link className="mt-4 inline-flex w-fit items-center gap-2 text-sm font-bold" to={articlePath(article)}>
            Read story <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </div>
    </article>
  );
}

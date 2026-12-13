import { Router } from 'express';
import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { getPublicCached, PUBLIC_CACHE_TTL_MS } from '../lib/public-cache';

export const publicRouter = Router();
export const publicSeoRouter = Router();

const recentPublicViews = new Map<string, number>();
const VIEW_DEDUPE_WINDOW_MS = 30_000;

const paginationInput = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

const publicArticleSelect = {
  id: true,
  slug: true,
  publishedUrl: true,
  headline: true,
  standfirst: true,
  body: true,
  isBreaking: true,
  priority: true,
  publishedAt: true,
  updatedAt: true,
  imageCaption: true,
  imageCredit: true,
  author: { select: { byline: true, fullName: true } },
  section: { select: { name: true, slug: true } },
  tags: { select: { name: true, slug: true } },
  featuredImage: {
    select: {
      url: true,
      caption: true,
      credit: true,
      usageRight: { select: { expiresAt: true } },
    },
  },
  corrections: {
    where: { publicNote: { not: null } },
    select: { severity: true, publicNote: true, versionNumber: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  },
} satisfies Prisma.StorySelect;

type PublicArticleRecord = Prisma.StoryGetPayload<{ select: typeof publicArticleSelect }>;

export function publicArticleWhere(now: Date): Prisma.StoryWhereInput {
  return {
    status: 'PUBLISHED',
    publishedAt: { not: null, lte: now },
    unpublishedAt: null,
    section: { isActive: true },
    AND: [
      { OR: [{ embargoUntil: null }, { embargoUntil: { lte: now } }] },
      {
        OR: [
          { legallySensitive: false },
          {
            legallySensitive: true,
            legalClearedAt: { not: null },
            legalReviews: { some: { decision: 'CLEARED' } },
          },
        ],
      },
    ],
  };
}

export function toPublicArticle(article: PublicArticleRecord, now = new Date()) {
  const image = article.featuredImage;
  const imageExpiry = image?.usageRight?.expiresAt;
  const imageExpiresBeforeCache =
    !!imageExpiry && imageExpiry.getTime() < now.getTime() + PUBLIC_CACHE_TTL_MS;
  return {
    ...article,
    author: { byline: article.author.byline ?? article.author.fullName },
    featuredImage:
      image && !imageExpiresBeforeCache
        ? { url: image.url, caption: image.caption, credit: image.credit }
        : null,
  };
}

function publicSiteUrl() {
  return (process.env.PUBLIC_SITE_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173').replace(/\/+$/, '');
}

function cacheResponse<T>(
  req: { originalUrl: string },
  res: { set: (name: string, value: string) => unknown; json: (body: T) => unknown },
  loader: () => Promise<T>,
) {
  return getPublicCached(req.originalUrl, loader).then((body) => {
    res.set('Cache-Control', 'public, max-age=60');
    res.json(body);
  });
}

function pageResult<T>(items: T[], page: number, limit: number, total: number) {
  return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
}

async function findArticles(
  where: Prisma.StoryWhereInput,
  page: number,
  limit: number,
  orderBy: Prisma.StoryOrderByWithRelationInput[] = [{ publishedAt: 'desc' }, { id: 'asc' }],
) {
  const now = new Date();
  const [records, total] = await Promise.all([
    prisma.story.findMany({
      where,
      select: publicArticleSelect,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.story.count({ where }),
  ]);
  return pageResult(records.map((record) => toPublicArticle(record, now)), page, limit, total);
}

function escapeXml(value: string) {
  return value.replace(/[<>&"']/g, (char) => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    '"': '&quot;',
    "'": '&apos;',
  })[char]!);
}

publicRouter.get('/articles', async (req, res, next) => {
  try {
    const { page, limit } = paginationInput.parse(req.query);
    const where = publicArticleWhere(new Date());
    const section = typeof req.query.section === 'string' ? req.query.section : undefined;
    const tag = typeof req.query.tag === 'string' ? req.query.tag : undefined;
    const priority = typeof req.query.priority === 'string' ? req.query.priority.split(',') : undefined;
    if (section) where.section = { slug: section, isActive: true };
    if (tag) where.tags = { some: { slug: tag } };
    if (priority?.length) {
      where.priority = {
        in: z.array(z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT'])).parse(priority),
      };
    }

    await cacheResponse(req, res, () => findArticles(where, page, limit));
  } catch (err) {
    next(err);
  }
});

publicRouter.get('/articles/:id/related', async (req, res, next) => {
  try {
    const { page, limit } = paginationInput.parse(req.query);
    const now = new Date();
    const article = await prisma.story.findFirst({
      where: { ...publicArticleWhere(now), id: req.params.id },
      select: { id: true, sectionId: true, tags: { select: { id: true } } },
    });
    if (!article) return res.status(404).json({ error: 'Article not found' });

    const relatedWhere: Prisma.StoryWhereInput = {
      AND: [
        publicArticleWhere(now),
        {
          id: { not: article.id },
          OR: [
            { sectionId: article.sectionId },
            ...(article.tags.length ? [{ tags: { some: { id: { in: article.tags.map((tag) => tag.id) } } } }] : []),
          ],
        },
      ],
    };
    await cacheResponse(req, res, () => findArticles(relatedWhere, page, limit));
  } catch (err) {
    next(err);
  }
});

publicRouter.get('/articles/:slug', async (req, res, next) => {
  try {
    const record = await getPublicCached(req.originalUrl, async () => {
      const record = await prisma.story.findFirst({
        where: { ...publicArticleWhere(new Date()), slug: req.params.slug },
        select: publicArticleSelect,
      });
      return record ? toPublicArticle(record) : null;
    });
    res.set('Cache-Control', 'public, max-age=60');
    if (!record) return res.status(404).json({ error: 'Article not found' });
    res.json(record);
  } catch (err) {
    next(err);
  }
});

publicRouter.post('/articles/:id/views', async (req, res, next) => {
  try {
    const now = new Date();
    const article = await prisma.story.findFirst({
      where: { ...publicArticleWhere(now), id: req.params.id },
      select: { id: true },
    });
    if (!article) return res.status(404).json({ error: 'Article not found' });

    const fingerprint = createHash('sha256')
      .update(`${article.id}\0${req.ip}\0${req.get('user-agent') ?? ''}`)
      .digest('hex');
    for (const [key, seenAt] of recentPublicViews) {
      if (seenAt <= now.getTime() - VIEW_DEDUPE_WINDOW_MS) recentPublicViews.delete(key);
    }
    if (recentPublicViews.has(fingerprint)) return res.status(204).end();

    recentPublicViews.set(fingerprint, now.getTime());
    if (recentPublicViews.size > 5_000) {
      const oldest = recentPublicViews.keys().next().value;
      if (oldest !== undefined) recentPublicViews.delete(oldest);
    }

    const day = new Date(now);
    day.setUTCHours(0, 0, 0, 0);
    try {
      await prisma.pageViewStat.upsert({
        where: { storyId_day: { storyId: article.id, day } },
        create: { storyId: article.id, day, views: 1 },
        update: { views: { increment: 1 } },
      });
    } catch (error) {
      recentPublicViews.delete(fingerprint);
      throw error;
    }
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

publicRouter.get('/popular', async (req, res, next) => {
  try {
    const { page, limit } = paginationInput.parse(req.query);
    await cacheResponse(req, res, async () => {
      const now = new Date();
      const since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      const stats = await prisma.pageViewStat.groupBy({
        by: ['storyId'],
        where: { day: { gte: since }, story: publicArticleWhere(now) },
        _sum: { views: true },
        orderBy: [{ _sum: { views: 'desc' } }, { storyId: 'asc' }],
      });
      const total = stats.length;
      const popularPage = stats.slice((page - 1) * limit, page * limit);
      const records = popularPage.length
        ? await prisma.story.findMany({
            where: {
              AND: [publicArticleWhere(now), { id: { in: popularPage.map((item) => item.storyId) } }],
            },
            select: publicArticleSelect,
          })
        : [];
      const byId = new Map(records.map((record) => [record.id, record]));
      const items = popularPage.flatMap((item) => {
        const record = byId.get(item.storyId);
        return record ? [{ ...toPublicArticle(record, now), views: item._sum.views ?? 0 }] : [];
      });
      return pageResult(items, page, limit, total);
    });
  } catch (err) {
    next(err);
  }
});

publicRouter.get('/sections', async (req, res, next) => {
  try {
    await cacheResponse(req, res, async () => {
      const visibleStories = publicArticleWhere(new Date());
      const sections = await prisma.section.findMany({
        where: { isActive: true, stories: { some: visibleStories } },
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          _count: { select: { stories: { where: visibleStories } } },
        },
        orderBy: { name: 'asc' },
      });
      return sections.map(({ _count, ...section }) => ({ ...section, articleCount: _count.stories }));
    });
  } catch (err) {
    next(err);
  }
});

publicRouter.get('/sections/:slug/articles', async (req, res, next) => {
  try {
    const { page, limit } = paginationInput.parse(req.query);
    const section = await prisma.section.findFirst({
      where: { slug: req.params.slug, isActive: true },
      select: { id: true, name: true, slug: true, description: true },
    });
    if (!section) return res.status(404).json({ error: 'Section not found' });

    const where: Prisma.StoryWhereInput = {
      ...publicArticleWhere(new Date()),
      sectionId: section.id,
    };
    await cacheResponse(req, res, async () => ({
      section,
      ...(await findArticles(where, page, limit)),
    }));
  } catch (err) {
    next(err);
  }
});

publicRouter.get('/search', async (req, res, next) => {
  try {
    const { q, page, limit, section, tag } = z.object({
      q: z.string().trim().min(1).max(200),
      page: paginationInput.shape.page,
      limit: paginationInput.shape.limit,
      section: z.string().optional(),
      tag: z.string().optional(),
    }).parse(req.query);
    const now = new Date();
    const storyVector = Prisma.sql`
      to_tsvector(
        'simple'::regconfig,
        coalesce(s."headline", '') || ' ' || coalesce(s."standfirst", '') || ' ' || coalesce(s."body", '')
      )
    `;
    const queryVector = Prisma.sql`websearch_to_tsquery('simple'::regconfig, ${q})`;
    const sectionVector = Prisma.sql`to_tsvector('simple'::regconfig, sec."name")`;
    const tagMatch = Prisma.sql`
      EXISTS (
        SELECT 1
        FROM "_StoryTags" story_tags
        JOIN "Tag" tag_record ON tag_record."id" = story_tags."B"
        WHERE story_tags."A" = s."id"
          AND to_tsvector('simple'::regconfig, tag_record."name") @@ ${queryVector}
      )
    `;
    const sectionFilter = section ? Prisma.sql`AND sec."slug" = ${section}` : Prisma.empty;
    const tagFilter = tag
      ? Prisma.sql`
          AND EXISTS (
            SELECT 1
            FROM "_StoryTags" filter_tags
            JOIN "Tag" filter_tag ON filter_tag."id" = filter_tags."B"
            WHERE filter_tags."A" = s."id" AND filter_tag."slug" = ${tag}
          )
        `
      : Prisma.empty;
    const fromWhere = Prisma.sql`
      FROM "Story" s
      JOIN "Section" sec ON sec."id" = s."sectionId"
      WHERE s."status" = 'PUBLISHED'
        AND s."publishedAt" IS NOT NULL
        AND s."publishedAt" <= ${now}
        AND s."unpublishedAt" IS NULL
        AND (s."embargoUntil" IS NULL OR s."embargoUntil" <= ${now})
        AND sec."isActive" = TRUE
        AND (
          s."legallySensitive" = FALSE
          OR (
            s."legalClearedAt" IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM "LegalReview" legal_review
              WHERE legal_review."storyId" = s."id"
                AND legal_review."decision" = 'CLEARED'
            )
          )
        )
        ${sectionFilter}
        ${tagFilter}
        AND (${storyVector} @@ ${queryVector} OR ${sectionVector} @@ ${queryVector} OR ${tagMatch})
    `;
    await cacheResponse(req, res, async () => {
      const [countRows, rankedRows] = await Promise.all([
        prisma.$queryRaw<Array<{ total: bigint }>>(Prisma.sql`SELECT COUNT(*)::bigint AS total ${fromWhere}`),
        prisma.$queryRaw<Array<{ id: string; rank: number }>>(Prisma.sql`
          SELECT
            s."id",
            GREATEST(
              ts_rank(${storyVector}, ${queryVector}),
              CASE WHEN ${sectionVector} @@ ${queryVector} THEN 0.25 ELSE 0 END,
              CASE WHEN ${tagMatch} THEN 0.25 ELSE 0 END
            ) AS rank
          ${fromWhere}
          ORDER BY rank DESC, s."publishedAt" DESC, s."id" ASC
          LIMIT ${limit} OFFSET ${(page - 1) * limit}
        `),
      ]);
      const ids = rankedRows.map((row) => row.id);
      const records = ids.length
        ? await prisma.story.findMany({
            where: { AND: [publicArticleWhere(now), { id: { in: ids } }] },
            select: publicArticleSelect,
          })
        : [];
      const byId = new Map(records.map((record) => [record.id, record]));
      const items = ids.flatMap((id) => {
        const record = byId.get(id);
        return record ? [toPublicArticle(record, now)] : [];
      });
      return {
        query: q,
        ...pageResult(items, page, limit, Number(countRows[0]?.total ?? 0n)),
      };
    });
  } catch (err) {
    next(err);
  }
});

publicRouter.get('/tags', async (req, res, next) => {
  try {
    await cacheResponse(req, res, async () => {
      const visibleStories = publicArticleWhere(new Date());
      const tags = await prisma.tag.findMany({
        where: { stories: { some: visibleStories } },
        select: {
          name: true,
          slug: true,
          _count: { select: { stories: { where: visibleStories } } },
        },
        orderBy: { name: 'asc' },
      });
      return tags.map(({ _count, ...tag }) => ({ ...tag, articleCount: _count.stories }));
    });
  } catch (err) {
    next(err);
  }
});

publicRouter.get('/tags/:slug/articles', async (req, res, next) => {
  try {
    const { page, limit } = paginationInput.parse(req.query);
    const tag = await prisma.tag.findFirst({
      where: { slug: req.params.slug, stories: { some: publicArticleWhere(new Date()) } },
      select: { name: true, slug: true },
    });
    if (!tag) return res.status(404).json({ error: 'Tag not found' });
    const where: Prisma.StoryWhereInput = {
      ...publicArticleWhere(new Date()),
      tags: { some: { slug: tag.slug } },
    };
    await cacheResponse(req, res, async () => ({
      tag,
      ...(await findArticles(where, page, limit)),
    }));
  } catch (err) {
    next(err);
  }
});

publicRouter.get('/breaking-news', async (req, res, next) => {
  try {
    const { page, limit } = paginationInput.parse(req.query);
    const where: Prisma.StoryWhereInput = { ...publicArticleWhere(new Date()), isBreaking: true };
    await cacheResponse(req, res, () =>
      findArticles(where, page, limit, [{ priority: 'desc' }, { publishedAt: 'desc' }, { id: 'asc' }]),
    );
  } catch (err) {
    next(err);
  }
});

publicSeoRouter.get('/robots.txt', (_req, res) => {
  res.type('text/plain').send(`User-agent: *\nAllow: /\nSitemap: ${publicSiteUrl()}/sitemap.xml\n`);
});

publicSeoRouter.get('/sitemap.xml', async (_req, res, next) => {
  try {
    const now = new Date();
    const siteUrl = publicSiteUrl();
    const stories = await getPublicCached('seo:sitemap', () =>
      prisma.story.findMany({
        where: publicArticleWhere(now),
        select: { slug: true, publishedUrl: true, section: { select: { slug: true } }, publishedAt: true },
        orderBy: { publishedAt: 'desc' },
        take: 50_000,
      }),
    );
    const urls = stories.map((story) => {
      const loc = story.publishedUrl || `${siteUrl}/${story.section.slug}/${story.slug}`;
      const lastmod = story.publishedAt ? `<lastmod>${story.publishedAt.toISOString()}</lastmod>` : '';
      return `<url><loc>${escapeXml(loc)}</loc>${lastmod}</url>`;
    });
    res.type('application/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`,
    );
  } catch (err) {
    next(err);
  }
});

import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';

export const analyticsRouter = Router();
analyticsRouter.use(authenticate);

analyticsRouter.get('/overview', async (_req, res, next) => {
  try {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [published, breaking, views, topStories, bySection, daily] = await Promise.all([
      prisma.story.count({ where: { status: 'PUBLISHED' } }),
      prisma.story.count({ where: { status: 'PUBLISHED', isBreaking: true } }),
      prisma.pageViewStat.aggregate({ _sum: { views: true } }),
      prisma.pageViewStat.groupBy({
        by: ['storyId'],
        _sum: { views: true },
        orderBy: { _sum: { views: 'desc' } },
        take: 10,
      }),
      prisma.story.groupBy({ by: ['sectionId'], where: { status: 'PUBLISHED' }, _count: { _all: true } }),
      prisma.pageViewStat.groupBy({
        by: ['day'],
        where: { day: { gte: since } },
        _sum: { views: true },
        orderBy: { day: 'asc' },
      }),
    ]);

    const storyIds = topStories.map((t) => t.storyId);
    const stories = await prisma.story.findMany({
      where: { id: { in: storyIds } },
      include: { section: true, author: { select: { fullName: true } } },
    });
    const sections = await prisma.section.findMany();

    const breakingViews = await prisma.pageViewStat.aggregate({
      _sum: { views: true },
      where: { story: { isBreaking: true } },
    });

    res.json({
      totals: {
        published,
        breaking,
        totalViews: views._sum.views ?? 0,
        breakingViews: breakingViews._sum.views ?? 0,
        averageViews: published ? Math.round((views._sum.views ?? 0) / published) : 0,
      },
      topStories: topStories.map((t) => {
        const s = stories.find((x) => x.id === t.storyId);
        return {
          id: t.storyId,
          headline: s?.headline ?? 'Removed story',
          section: s?.section.name ?? '—',
          author: s?.author.fullName ?? '—',
          isBreaking: s?.isBreaking ?? false,
          views: t._sum.views ?? 0,
        };
      }),
      sections: bySection
        .map((b) => ({
          section: sections.find((s) => s.id === b.sectionId)?.name ?? '—',
          published: b._count._all,
        }))
        .sort((a, b) => b.published - a.published),
      daily: daily.map((d) => ({ day: d.day, views: d._sum.views ?? 0 })),
    });
  } catch (err) {
    next(err);
  }
});

/** Called by the public site; the only unauthenticated-ish write we accept. */
analyticsRouter.post('/view/:storyId', async (req, res, next) => {
  try {
    const day = new Date();
    day.setUTCHours(0, 0, 0, 0);
    const stat = await prisma.pageViewStat.upsert({
      where: { storyId_day: { storyId: req.params.storyId, day } },
      create: { storyId: req.params.storyId, day, views: 1 },
      update: { views: { increment: 1 } },
    });
    res.json(stat);
  } catch (err) {
    next(err);
  }
});

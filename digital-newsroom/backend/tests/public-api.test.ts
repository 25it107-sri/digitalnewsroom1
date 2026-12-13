import { describe, expect, it } from 'vitest';
import { publicArticleWhere } from '../src/routes/public.routes';

describe('public article eligibility', () => {
  it('requires publication, a reached publish time, and no unpublish time', () => {
    const now = new Date('2026-12-12T12:00:00Z');
    const where = publicArticleWhere(now);

    expect(where.status).toBe('PUBLISHED');
    expect(where.publishedAt).toEqual({ not: null, lte: now });
    expect(where.unpublishedAt).toBeNull();
    expect(where.section).toEqual({ isActive: true });
  });

  it('excludes future embargoes and requires legal clearance for sensitive stories', () => {
    const where = publicArticleWhere(new Date('2026-12-12T12:00:00Z'));
    const clauses = where.AND as Record<string, unknown>[];

    expect(clauses[0]).toEqual({
      OR: [{ embargoUntil: null }, { embargoUntil: { lte: new Date('2026-12-12T12:00:00Z') } }],
    });
    expect(clauses[1]).toEqual({
      OR: [
        { legallySensitive: false },
        { legallySensitive: true, legalClearedAt: { not: null }, legalReviews: { some: { decision: 'CLEARED' } } },
      ],
    });
  });
});

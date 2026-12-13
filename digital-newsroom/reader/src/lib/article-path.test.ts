import { describe, expect, it } from 'vitest';
import { articlePath, paginationPath } from './article-path';

describe('reader navigation paths', () => {
  it('uses the permanent section and story slugs for article URLs', () => {
    expect(articlePath({
      slug: 'budget-vote',
      section: { slug: 'city' },
    })).toBe('/city/budget-vote');
  });

  it('preserves search parameters when changing pages', () => {
    expect(paginationPath('/search', '?q=transport', 2)).toBe('/search?q=transport&page=2');
  });
});

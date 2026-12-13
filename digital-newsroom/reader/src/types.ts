export interface Article {
  id: string;
  slug: string;
  publishedUrl: string | null;
  headline: string;
  standfirst: string | null;
  body: string;
  isBreaking: boolean;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  publishedAt: string | null;
  updatedAt: string;
  imageCaption: string | null;
  imageCredit: string | null;
  author: { byline: string | null };
  section: { name: string; slug: string };
  tags: { name: string; slug: string }[];
  featuredImage: { url: string; caption: string | null; credit: string | null } | null;
  corrections: {
    severity: 'TYPO' | 'CLARIFICATION' | 'MATERIAL';
    publicNote: string;
    versionNumber: number | null;
    createdAt: string;
  }[];
}

export interface ArticlePage {
  items: Article[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PopularPage extends ArticlePage {
  items: (Article & { views: number })[];
}

export interface Section {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  articleCount: number;
}

export interface Tag {
  name: string;
  slug: string;
  articleCount: number;
}

export interface SectionPage extends ArticlePage {
  section: Pick<Section, 'name' | 'slug' | 'description'>;
}

export interface TagPage extends ArticlePage {
  tag: { name: string; slug: string };
}

export interface SearchPage extends ArticlePage {
  query: string;
}

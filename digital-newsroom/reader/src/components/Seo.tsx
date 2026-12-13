import { useEffect } from 'react';

interface SeoProps {
  title: string;
  description?: string | null;
  canonical?: string | null;
  image?: string | null;
  type?: 'website' | 'article';
  structuredData?: Record<string, unknown> | null;
}

function setMeta(attribute: 'name' | 'property', key: string, content: string) {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.append(element);
  }
  element.content = content;
}

export function Seo({ title, description, canonical, image, type = 'website', structuredData }: SeoProps) {
  useEffect(() => {
    const summary = description || 'Independent reporting, latest news and analysis.';
    document.title = title;
    setMeta('name', 'description', summary);
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', summary);
    setMeta('property', 'og:type', type);
    setMeta('property', 'og:url', canonical || window.location.href);
    if (image) setMeta('property', 'og:image', image);
    else document.head.querySelector('meta[property="og:image"]')?.remove();

    let canonicalLink = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.rel = 'canonical';
      document.head.append(canonicalLink);
    }
    canonicalLink.href = canonical || window.location.href;

    let jsonLd = document.getElementById('article-structured-data');
    if (structuredData) {
      if (!jsonLd) {
        jsonLd = document.createElement('script');
        jsonLd.id = 'article-structured-data';
        jsonLd.setAttribute('type', 'application/ld+json');
        document.head.append(jsonLd);
      }
      jsonLd.textContent = JSON.stringify(structuredData);
    } else {
      jsonLd?.remove();
    }
  }, [title, description, canonical, image, type, structuredData]);

  return null;
}

export function articlePath(article: { slug: string; section: { slug: string } }) {
  return `/${encodeURIComponent(article.section.slug)}/${encodeURIComponent(article.slug)}`;
}

export function paginationPath(pathname: string, search: string, page: number) {
  const params = new URLSearchParams(search);
  params.set('page', String(page));
  return `${pathname}?${params.toString()}`;
}

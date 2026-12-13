import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export function Pagination({
  page,
  totalPages,
  href,
}: {
  page: number;
  totalPages: number;
  href: (page: number) => string;
}) {
  if (totalPages < 2) return null;
  return (
    <nav aria-label="Article pages" className="mt-10 flex items-center justify-between border-t border-rule pt-5">
      {page > 1 ? (
        <Link className="inline-flex items-center gap-1 font-bold" to={href(page - 1)}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Previous
        </Link>
      ) : <span aria-hidden="true" />}
      <span className="text-sm text-muted" aria-live="polite">Page {page} of {totalPages}</span>
      {page < totalPages ? (
        <Link className="inline-flex items-center gap-1 font-bold" to={href(page + 1)}>
          Next <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      ) : <span aria-hidden="true" />}
    </nav>
  );
}

import { Link } from 'react-router-dom';
import { AlertCircle, LoaderCircle } from 'lucide-react';

export function LoadingState({ label = 'Loading stories' }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 py-16 text-muted" role="status" aria-live="polite">
      <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="border border-red-200 bg-red-50 p-5 text-red-900" role="alert">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-bold">We couldn’t load this content</p>
          <p className="mt-1 text-sm">{message}</p>
          {retry && <button className="mt-3 text-sm font-bold underline" onClick={retry}>Try again</button>}
        </div>
      </div>
    </div>
  );
}

export function EmptyState({ children = 'There are no published stories here yet.' }: { children?: string }) {
  return <p className="border-y border-rule py-8 text-muted">{children}</p>;
}

export function NotFoundState() {
  return (
    <section className="py-16 text-center">
      <p className="text-sm font-bold uppercase tracking-widest text-breaking">404</p>
      <h1 className="mt-3 font-headline text-4xl font-bold">This page is not available</h1>
      <p className="mt-3 text-muted">The story may have moved or may no longer be published.</p>
      <Link to="/" className="mt-6 inline-block font-bold underline">Return to the homepage</Link>
    </section>
  );
}

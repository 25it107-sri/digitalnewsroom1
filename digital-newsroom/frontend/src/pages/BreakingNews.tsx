import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Radio } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { Story } from '../lib/types';
import { STATUS_LABEL, when } from '../lib/labels';
import { Empty, ErrorNote, PageHeader, Spinner, StatusBadge } from '../components/ui';

const STAGES = ['Draft', 'Rapid check', 'Authorised', 'Legal', 'Published', 'Post-publication review'];

export default function BreakingNews() {
  const { can } = useAuth();
  const [items, setItems] = useState<Story[] | null>(null);
  const [error, setError] = useState('');

  const load = () => api.get<Story[]>('/stories?breaking=true').then(setItems).catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  async function act(id: string, action: 'fast-track' | 'publish') {
    try {
      if (action === 'fast-track') await api.post(`/stories/${id}/fast-track`, {});
      else await api.post(`/stories/${id}/transition`, { to: 'PUBLISHED', note: 'Breaking-news publication' });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (!items) return <Spinner />;

  return (
    <>
      <PageHeader
        title="Breaking news"
        description="Fast-track review for stories that cannot wait for the usual queue. Legal still has to answer, and every publication raises a review task."
      />
      {error && <ErrorNote message={error} onDismiss={() => setError('')} />}

      <ol className="mb-6 flex flex-wrap items-center gap-2 text-xs text-slate-500">
        {STAGES.map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            <span className="rounded bg-slate-100 px-2 py-1">{s}</span>
            {i < STAGES.length - 1 && <span aria-hidden>›</span>}
          </li>
        ))}
      </ol>

      {items.length === 0 ? (
        <Empty title="Nothing is running as breaking news." />
      ) : (
        <ul className="space-y-3">
          {items.map((s) => (
            <li key={s.id} className="card border-l-4 border-l-breaking">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <Link to={`/stories/${s.id}`} className="font-display text-lg font-bold hover:underline">
                    {s.headline}
                  </Link>
                  <p className="mt-1 text-sm text-slate-600">{s.standfirst}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    {s.section.name} · {s.author.fullName} · {when(s.updatedAt)} · {STATUS_LABEL[s.status]}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={s.status} />
                  {can('SECTION_EDITOR', 'EDITOR_IN_CHIEF') && !['PUBLISHED', 'APPROVED'].includes(s.status) && (
                    <button className="btn-danger" onClick={() => act(s.id, 'fast-track')}>
                      <Radio className="h-4 w-4" /> Fast-track
                    </button>
                  )}
                  {can('SECTION_EDITOR', 'EDITOR_IN_CHIEF') && s.status === 'APPROVED' && (
                    <button className="btn-primary" onClick={() => act(s.id, 'publish')}>
                      Publish now
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

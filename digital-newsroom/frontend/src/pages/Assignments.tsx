import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { Assignment } from '../lib/types';
import { ASSIGNMENT_LABEL, PRIORITY_TONE, when } from '../lib/labels';
import { Empty, ErrorNote, PageHeader, Spinner, StatusBadge } from '../components/ui';

export default function Assignments() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState<Assignment[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get<Assignment[]>('/assignments').then(setItems).catch((e) => setError(e.message));
  }, []);

  async function startWriting(a: Assignment) {
    try {
      const story = await api.post<{ id: string }>('/stories', {
        headline: a.title,
        sectionId: a.section.id,
        assignmentId: a.id,
        standfirst: '',
        body: '',
      });
      navigate(`/stories/${story.id}`);
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (!items) return <Spinner />;

  return (
    <>
      <PageHeader
        title="Assignments"
        description={user?.role === 'REPORTER' ? 'Everything commissioned to you.' : 'Every assignment on the board.'}
      />
      {error && <ErrorNote message={error} onDismiss={() => setError('')} />}

      {items.length === 0 ? (
        <Empty title="Nothing has been commissioned to you yet." />
      ) : (
        <ul className="space-y-3">
          {items.map((a) => (
            <li key={a.id} className="card">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-display text-lg font-bold">{a.title}</p>
                  {a.brief && <p className="mt-1 max-w-prose text-sm text-slate-600">{a.brief}</p>}
                  <p className="mt-2 text-xs text-slate-500">
                    {a.section.name} · {a.reporter?.fullName ?? 'Unassigned'} · commissioned by {a.createdBy.fullName}
                  </p>
                  <p className={`mt-1 text-xs ${PRIORITY_TONE[a.priority]}`}>
                    {a.priority.toLowerCase()} priority · due {when(a.deadline)} · {ASSIGNMENT_LABEL[a.status]}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  {a.stories.length > 0 ? (
                    a.stories.map((s) => (
                      <Link key={s.id} to={`/stories/${s.id}`} className="flex items-center gap-2 text-sm hover:underline">
                        <StatusBadge status={s.status} /> Open copy
                      </Link>
                    ))
                  ) : a.reporter?.id === user?.id ? (
                    <button className="btn-primary" onClick={() => startWriting(a)}>
                      Start writing
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400">No copy filed</span>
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

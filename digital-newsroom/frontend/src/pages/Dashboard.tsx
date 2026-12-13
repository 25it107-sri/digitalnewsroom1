import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { DashboardData } from '../lib/types';
import { dateTime, STATUS_LABEL, when } from '../lib/labels';
import { BreakingFlag, Empty, ErrorNote, PageHeader, Spinner, StatusBadge, Stat } from '../components/ui';

const TASK_HEADING: Record<string, string> = {
  REPORTER: 'Your copy',
  SUB_EDITOR: 'Waiting on the subs desk',
  SECTION_EDITOR: 'Waiting on your desk',
  LEGAL_REVIEWER: 'Waiting on legal',
  EDITOR_IN_CHIEF: 'Waiting on final approval',
  ADMINISTRATOR: 'Moving through review',
};

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get<DashboardData>('/dashboard').then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <ErrorNote message={error} />;
  if (!data) return <Spinner label="Loading the newsroom" />;

  const c = data.cards;

  return (
    <>
      <PageHeader
        title={`Good day, ${user?.fullName.split(' ')[0]}`}
        description={`${user?.roleLabel}${user?.section ? ` · ${user.section.name} desk` : ''}`}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Assignments" value={c.assignments} />
        <Stat label="In progress" value={c.inProgress} />
        <Stat label="Awaiting review" value={c.awaitingReview} />
        <Stat label="Awaiting legal" value={c.awaitingLegal} />
        <Stat label="Approved" value={c.approved} />
        <Stat label="Scheduled" value={c.scheduled} />
        <Stat label="Published" value={c.published} />
        <Stat label="Breaking" value={c.breaking} tone="breaking" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="lg:col-span-2">
          <h2 className="mb-3 font-display text-lg font-bold">{TASK_HEADING[user!.role]}</h2>
          {data.tasks.length === 0 ? (
            <Empty title="Nothing is waiting on you right now." />
          ) : (
            <div className="overflow-hidden rounded-lg border border-rule">
              <table className="w-full">
                <tbody className="divide-y divide-rule">
                  {data.tasks.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="td">
                        <Link to={`/stories/${s.id}`} className="font-medium hover:underline">
                          {s.headline}
                        </Link>
                        <p className="mt-1 text-xs text-slate-500">
                          {s.section.name} · {s.author.fullName} · {when(s.updatedAt)}
                        </p>
                      </td>
                      <td className="td w-40 text-right">
                        <div className="flex justify-end gap-1.5">
                          {s.isBreaking && <BreakingFlag />}
                          <StatusBadge status={s.status} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h2 className="mb-3 mt-8 font-display text-lg font-bold">Recent activity</h2>
          <ul className="space-y-2.5">
            {data.recent.map((r) => (
              <li key={r.id} className="flex items-baseline gap-2 text-sm">
                <span className="text-slate-400">{when(r.createdAt)}</span>
                <span>
                  <span className="font-medium">{r.actor.fullName}</span> moved{' '}
                  <Link to={`/stories/${r.story.id}`} className="text-navy-600 hover:underline">
                    {r.story.headline}
                  </Link>{' '}
                  to {STATUS_LABEL[r.toStatus].toLowerCase()}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <aside className="space-y-6">
          <section>
            <h2 className="mb-3 font-display text-lg font-bold">Upcoming deadlines</h2>
            {data.deadlines.length === 0 ? (
              <p className="text-sm text-slate-500">No deadlines in the diary.</p>
            ) : (
              <ul className="space-y-3">
                {data.deadlines.map((a) => (
                  <li key={a.id} className="card py-3">
                    <p className="text-sm font-medium">{a.title}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {a.section.name} · {a.reporter?.fullName ?? 'Unassigned'} · due {when(a.deadline)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {data.reviewTasks.length > 0 && (
            <section>
              <h2 className="mb-3 font-display text-lg font-bold">Post-publication review</h2>
              <ul className="space-y-3">
                {data.reviewTasks.map((t) => (
                  <li key={t.id} className="card border-l-4 border-l-breaking py-3">
                    <Link to={`/stories/${t.story.id}`} className="text-sm font-medium hover:underline">
                      {t.story.headline}
                    </Link>
                    <p className="mt-1 text-xs text-slate-600">{t.description}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h2 className="mb-3 font-display text-lg font-bold">Notifications</h2>
            {data.notifications.length === 0 ? (
              <p className="text-sm text-slate-500">You are up to date.</p>
            ) : (
              <ul className="space-y-2">
                {data.notifications.map((n) => (
                  <li key={n.id} className="text-sm">
                    {n.title}
                    <span className="ml-2 text-xs text-slate-400">{dateTime(n.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}

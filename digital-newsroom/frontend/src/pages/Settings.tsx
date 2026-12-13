import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { dateTime } from '../lib/labels';
import { ErrorNote, PageHeader, Spinner } from '../components/ui';

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  createdAt: string;
  actor?: { fullName: string; email: string } | null;
  metadata?: Record<string, unknown> | null;
}

const RULES = [
  'Reporters cannot approve their own stories.',
  'Only one person edits a story at a time; the lock expires after ten quiet minutes.',
  'Legally sensitive stories need a legal decision before they can be approved.',
  'Embargoed stories cannot be scheduled or published early.',
  'A published URL never changes, even after a correction.',
  'Killed stories stay on file and only the Editor-in-Chief can reopen them.',
  'Material corrections require a note shown to readers.',
  'Images whose rights have lapsed cannot be put into new copy.',
  'Unpublishing needs the Editor-in-Chief, a reason, and an audit entry.',
  'Fast-tracked breaking news raises a post-publication review task.',
];

export default function Settings() {
  const { user, can } = useAuth();
  const [logs, setLogs] = useState<AuditRow[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!can('ADMINISTRATOR', 'EDITOR_IN_CHIEF')) return setLogs([]);
    api.get<AuditRow[]>('/audit-logs').then(setLogs).catch((e) => setError(e.message));
  }, []);

  return (
    <>
      <PageHeader title="Settings" description="Your account, the rules the system enforces, and the audit trail." />
      {error && <ErrorNote message={error} onDismiss={() => setError('')} />}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 font-display text-lg font-bold">Your account</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Name</dt>
              <dd>{user?.fullName}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Email</dt>
              <dd>{user?.email}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Role</dt>
              <dd>{user?.roleLabel}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Desk</dt>
              <dd>{user?.section?.name ?? 'All desks'}</dd>
            </div>
          </dl>
        </section>

        <section className="card">
          <h2 className="mb-3 font-display text-lg font-bold">Workflow rules</h2>
          <ul className="space-y-1.5 text-sm text-slate-700">
            {RULES.map((r) => (
              <li key={r} className="flex gap-2">
                <span className="text-slate-400" aria-hidden>
                  ·
                </span>
                {r}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {can('ADMINISTRATOR', 'EDITOR_IN_CHIEF') && (
        <section className="mt-6">
          <h2 className="mb-3 font-display text-lg font-bold">Audit log</h2>
          {!logs ? (
            <Spinner />
          ) : (
            <div className="max-h-[32rem] overflow-y-auto rounded-lg border border-rule">
              <table className="w-full">
                <thead className="sticky top-0 bg-slate-50">
                  <tr>
                    <th className="th">When</th>
                    <th className="th">Who</th>
                    <th className="th">Action</th>
                    <th className="th">Entity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="td whitespace-nowrap text-slate-500">{dateTime(l.createdAt)}</td>
                      <td className="td">{l.actor?.fullName ?? 'System'}</td>
                      <td className="td font-mono text-xs">{l.action}</td>
                      <td className="td text-slate-500">{l.entityType}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </>
  );
}

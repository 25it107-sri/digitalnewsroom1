import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LayoutGrid, Plus, Table2 } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { Assignment, AssignmentStatus, CurrentUser, Section } from '../lib/types';
import { ASSIGNMENT_LABEL, PRIORITY_TONE, when } from '../lib/labels';
import { Empty, ErrorNote, Modal, PageHeader, Spinner } from '../components/ui';

const COLUMNS: AssignmentStatus[] = ['PLANNED', 'ASSIGNED', 'IN_PROGRESS', 'SUBMITTED', 'COMPLETED'];

export default function Planning() {
  const { can } = useAuth();
  const [view, setView] = useState<'board' | 'table'>('board');
  const [items, setItems] = useState<Assignment[] | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [reporters, setReporters] = useState<(CurrentUser & { sectionId?: string })[]>([]);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);

  const load = () => api.get<Assignment[]>('/assignments').then(setItems).catch((e) => setError(e.message));

  useEffect(() => {
    load();
    api.get<Section[]>('/sections').then(setSections);
    api.get<any[]>('/users').then((u) => setReporters(u.filter((x) => x.role === 'REPORTER')));
  }, []);

  async function move(a: Assignment, status: AssignmentStatus) {
    await api.patch(`/assignments/${a.id}`, { status }).catch((e) => setError(e.message));
    load();
  }

  if (!items) return <Spinner label="Loading the planning board" />;

  return (
    <>
      <PageHeader
        title="Story planning"
        description="What the desk has commissioned, and where each assignment has got to."
        actions={
          <>
            <div className="flex rounded-md border border-rule">
              <button
                className={`px-3 py-1.5 text-sm ${view === 'board' ? 'bg-slate-100' : ''}`}
                onClick={() => setView('board')}
              >
                <LayoutGrid className="h-4 w-4" aria-label="Board view" />
              </button>
              <button
                className={`px-3 py-1.5 text-sm ${view === 'table' ? 'bg-slate-100' : ''}`}
                onClick={() => setView('table')}
              >
                <Table2 className="h-4 w-4" aria-label="Table view" />
              </button>
            </div>
            {can('SECTION_EDITOR', 'EDITOR_IN_CHIEF', 'ADMINISTRATOR') && (
              <button className="btn-primary" onClick={() => setOpen(true)}>
                <Plus className="h-4 w-4" /> New assignment
              </button>
            )}
          </>
        }
      />

      {error && <ErrorNote message={error} onDismiss={() => setError('')} />}

      {items.length === 0 ? (
        <Empty title="No assignments yet. Commission the first one." />
      ) : view === 'board' ? (
        <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-5">
          {COLUMNS.map((col) => {
            const inCol = items.filter((i) => i.status === col);
            return (
              <div key={col} className="rounded-lg bg-slate-50 p-3">
                <p className="mb-3 flex items-center justify-between text-sm font-semibold">
                  {ASSIGNMENT_LABEL[col]}
                  <span className="text-xs font-normal text-slate-500">{inCol.length}</span>
                </p>
                <ul className="space-y-2">
                  {inCol.map((a) => (
                    <li key={a.id} className="rounded-md border border-rule bg-white p-3">
                      <p className="text-sm font-medium leading-snug">{a.title}</p>
                      <p className="mt-1.5 text-xs text-slate-500">
                        {a.section.name} · {a.reporter?.fullName ?? 'Unassigned'}
                      </p>
                      <p className={`mt-1 text-xs ${PRIORITY_TONE[a.priority]}`}>
                        {a.priority.toLowerCase()} · due {when(a.deadline)}
                      </p>
                      {a.stories[0] && (
                        <Link to={`/stories/${a.stories[0].id}`} className="mt-2 block text-xs text-navy-600 hover:underline">
                          Open the copy
                        </Link>
                      )}
                      <select
                        className="mt-2 w-full rounded border border-rule px-1.5 py-1 text-xs"
                        value={a.status}
                        onChange={(e) => move(a, e.target.value as AssignmentStatus)}
                        aria-label={`Status of ${a.title}`}
                      >
                        {COLUMNS.map((s) => (
                          <option key={s} value={s}>
                            {ASSIGNMENT_LABEL[s]}
                          </option>
                        ))}
                      </select>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-rule">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Assignment</th>
                <th className="th">Section</th>
                <th className="th">Reporter</th>
                <th className="th">Priority</th>
                <th className="th">Deadline</th>
                <th className="th">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {items.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="td font-medium">{a.title}</td>
                  <td className="td">{a.section.name}</td>
                  <td className="td">{a.reporter?.fullName ?? '—'}</td>
                  <td className={`td ${PRIORITY_TONE[a.priority]}`}>{a.priority.toLowerCase()}</td>
                  <td className="td">{when(a.deadline)}</td>
                  <td className="td">{ASSIGNMENT_LABEL[a.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <NewAssignment
        open={open}
        sections={sections}
        reporters={reporters}
        onClose={() => setOpen(false)}
        onSaved={() => {
          setOpen(false);
          load();
        }}
      />
    </>
  );
}

function NewAssignment({
  open,
  sections,
  reporters,
  onClose,
  onSaved,
}: {
  open: boolean;
  sections: Section[];
  reporters: any[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({ title: '', brief: '', sectionId: '', reporterId: '', deadline: '', priority: 'NORMAL' });
  const [error, setError] = useState('');

  async function save() {
    setError('');
    try {
      await api.post('/assignments', {
        title: form.title,
        brief: form.brief || undefined,
        sectionId: form.sectionId,
        reporterId: form.reporterId || null,
        deadline: form.deadline || null,
        priority: form.priority,
      });
      onSaved();
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <Modal open={open} title="New assignment" onClose={onClose}>
      {error && <ErrorNote message={error} />}
      <label className="label">Working title</label>
      <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />

      <label className="label mt-4">Brief</label>
      <textarea
        className="input h-24"
        placeholder="What the story needs to stand up"
        value={form.brief}
        onChange={(e) => setForm({ ...form, brief: e.target.value })}
      />

      <div className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <label className="label">Section</label>
          <select className="input" value={form.sectionId} onChange={(e) => setForm({ ...form, sectionId: e.target.value })}>
            <option value="">Choose a section</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Reporter</label>
          <select className="input" value={form.reporterId} onChange={(e) => setForm({ ...form, reporterId: e.target.value })}>
            <option value="">Leave unassigned</option>
            {reporters.map((r) => (
              <option key={r.id} value={r.id}>
                {r.fullName}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Deadline</label>
          <input
            type="datetime-local"
            className="input"
            value={form.deadline}
            onChange={(e) => setForm({ ...form, deadline: e.target.value })}
          />
        </div>
        <div>
          <label className="label">Priority</label>
          <select className="input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
            {['LOW', 'NORMAL', 'HIGH', 'URGENT'].map((p) => (
              <option key={p} value={p}>
                {p.toLowerCase()}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-6 flex justify-end gap-2">
        <button className="btn-secondary" onClick={onClose}>
          Cancel
        </button>
        <button className="btn-primary" onClick={save} disabled={!form.title || !form.sectionId}>
          Create assignment
        </button>
      </div>
    </Modal>
  );
}

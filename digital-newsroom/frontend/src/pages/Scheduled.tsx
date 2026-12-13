import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { Story } from '../lib/types';
import { dateTime } from '../lib/labels';
import { Empty, ErrorNote, Modal, PageHeader, Spinner, StatusBadge } from '../components/ui';

interface Schedule {
  id: string;
  publishAt: string;
  state: 'PENDING' | 'PUBLISHED' | 'CANCELLED' | 'FAILED';
  failureReason?: string | null;
  story: Story;
  createdBy: { fullName: string };
}

export default function Scheduled() {
  const { can } = useAuth();
  const [schedules, setSchedules] = useState<Schedule[] | null>(null);
  const [approved, setApproved] = useState<Story[]>([]);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ storyId: '', publishAt: '' });

  const load = () => {
    api.get<Schedule[]>('/schedules').then(setSchedules).catch((e) => setError(e.message));
    api.get<Story[]>('/stories?status=APPROVED').then(setApproved).catch(() => undefined);
  };
  useEffect(load, []);

  async function schedule() {
    try {
      await api.post('/schedules', { storyId: form.storyId, publishAt: new Date(form.publishAt).toISOString() });
      setOpen(false);
      setForm({ storyId: '', publishAt: '' });
      load();
    } catch (e: any) {
      setError(e.message);
      setOpen(false);
    }
  }

  if (!schedules) return <Spinner />;

  return (
    <>
      <PageHeader
        title="Scheduled stories"
        description="The publishing queue. The scheduler re-checks approval, legal clearance, embargo and picture rights at the moment it fires."
        actions={
          can('SECTION_EDITOR', 'EDITOR_IN_CHIEF') && (
            <button className="btn-primary" onClick={() => setOpen(true)}>
              Schedule a story
            </button>
          )
        }
      />
      {error && <ErrorNote message={error} onDismiss={() => setError('')} />}

      {schedules.length === 0 ? (
        <Empty title="Nothing is queued for publication." />
      ) : (
        <div className="overflow-hidden rounded-lg border border-rule">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Story</th>
                <th className="th">Publishes</th>
                <th className="th">Queued by</th>
                <th className="th">Queue state</th>
                <th className="th"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {schedules.map((s) => (
                <tr key={s.id}>
                  <td className="td">
                    <Link to={`/stories/${s.story.id}`} className="font-medium hover:underline">
                      {s.story.headline}
                    </Link>
                    <p className="mt-1 text-xs text-slate-500">{s.story.section.name}</p>
                    {s.failureReason && <p className="mt-1 text-xs text-breaking">{s.failureReason}</p>}
                  </td>
                  <td className="td">{dateTime(s.publishAt)}</td>
                  <td className="td">{s.createdBy.fullName}</td>
                  <td className="td">
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-medium ${
                        s.state === 'PUBLISHED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : s.state === 'FAILED'
                            ? 'bg-red-100 text-red-800'
                            : s.state === 'CANCELLED'
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-cyan-100 text-cyan-900'
                      }`}
                    >
                      {s.state.toLowerCase()}
                    </span>
                  </td>
                  <td className="td text-right">
                    {s.state === 'PENDING' && can('SECTION_EDITOR', 'EDITOR_IN_CHIEF') && (
                      <button
                        className="text-sm text-navy-600 hover:underline"
                        onClick={async () => {
                          await api.del(`/schedules/${s.id}`).catch((e) => setError(e.message));
                          load();
                        }}
                      >
                        Cancel
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} title="Schedule a story" onClose={() => setOpen(false)}>
        <label className="label">Approved story</label>
        <select className="input" value={form.storyId} onChange={(e) => setForm({ ...form, storyId: e.target.value })}>
          <option value="">Choose a story</option>
          {approved.map((s) => (
            <option key={s.id} value={s.id}>
              {s.headline}
              {s.embargoUntil ? ` (embargoed to ${dateTime(s.embargoUntil)})` : ''}
            </option>
          ))}
        </select>

        <label className="label mt-4">Publish at</label>
        <input
          type="datetime-local"
          className="input"
          value={form.publishAt}
          onChange={(e) => setForm({ ...form, publishAt: e.target.value })}
        />
        <p className="mt-2 text-xs text-slate-500">
          A time before a story's embargo is refused, with the embargo time in the message.
        </p>

        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setOpen(false)}>
            Cancel
          </button>
          <button className="btn-primary" disabled={!form.storyId || !form.publishAt} onClick={schedule}>
            Add to queue
          </button>
        </div>
      </Modal>
    </>
  );
}

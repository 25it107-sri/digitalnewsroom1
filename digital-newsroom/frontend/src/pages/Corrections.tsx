import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { Correction, Story } from '../lib/types';
import { dateTime } from '../lib/labels';
import { Empty, ErrorNote, Modal, PageHeader, Spinner, StatusBadge } from '../components/ui';

const SEVERITY_COPY = {
  TYPO: 'Typographic fix. No public note needed.',
  CLARIFICATION: 'Clarifies without changing the facts. A public note is optional.',
  MATERIAL: 'Changes a fact readers relied on. A public note is required.',
};

export default function Corrections() {
  const { can } = useAuth();
  const [items, setItems] = useState<Correction[] | null>(null);
  const [published, setPublished] = useState<Story[]>([]);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [unpublish, setUnpublish] = useState<Story | null>(null);
  const [reason, setReason] = useState('');
  const [form, setForm] = useState({ storyId: '', severity: 'MATERIAL' as keyof typeof SEVERITY_COPY, publicNote: '', internalNote: '' });

  const load = () => {
    api.get<Correction[]>('/corrections').then(setItems).catch((e) => setError(e.message));
    api.get<Story[]>('/stories?status=PUBLISHED').then(setPublished).catch(() => undefined);
  };
  useEffect(load, []);

  async function save() {
    try {
      await api.post(`/corrections/${form.storyId}`, {
        severity: form.severity,
        publicNote: form.publicNote || undefined,
        internalNote: form.internalNote || undefined,
      });
      setOpen(false);
      setForm({ storyId: '', severity: 'MATERIAL', publicNote: '', internalNote: '' });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function doUnpublish() {
    if (!unpublish) return;
    try {
      await api.post(`/corrections/${unpublish.id}/unpublish`, { reason });
      setUnpublish(null);
      setReason('');
      load();
    } catch (e: any) {
      setError(e.message);
      setUnpublish(null);
    }
  }

  if (!items) return <Spinner />;

  return (
    <>
      <PageHeader
        title="Corrections"
        description="What the paper got wrong, and what readers were told about it. Unpublishing needs the Editor-in-Chief and a reason on the record."
        actions={
          can('SUB_EDITOR', 'SECTION_EDITOR', 'EDITOR_IN_CHIEF') && (
            <button className="btn-primary" onClick={() => setOpen(true)}>
              Log a correction
            </button>
          )
        }
      />
      {error && <ErrorNote message={error} onDismiss={() => setError('')} />}

      {items.length === 0 ? (
        <Empty title="No corrections have been logged." />
      ) : (
        <ul className="space-y-3">
          {items.map((c) => (
            <li key={c.id} className="card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <Link to={`/stories/${c.story?.id}`} className="font-medium hover:underline">
                    {c.story?.headline}
                  </Link>
                  <p className="mt-1.5 text-sm">{c.publicNote ?? c.internalNote}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    {c.severity.toLowerCase()} · version {c.versionNumber} · {c.createdBy?.fullName} · {dateTime(c.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {c.story && <StatusBadge status={c.story.status} />}
                  {c.publicNote && (
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-900">shown to readers</span>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {can('EDITOR_IN_CHIEF') && published.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 font-display text-lg font-bold">Unpublish a story</h2>
          <ul className="space-y-2">
            {published.map((s) => (
              <li key={s.id} className="flex items-center justify-between rounded-md border border-rule px-4 py-3">
                <span className="text-sm">{s.headline}</span>
                <button className="btn-danger" onClick={() => setUnpublish(s)}>
                  Unpublish
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Modal open={open} title="Log a correction" onClose={() => setOpen(false)}>
        <label className="label">Published story</label>
        <select className="input" value={form.storyId} onChange={(e) => setForm({ ...form, storyId: e.target.value })}>
          <option value="">Choose a story</option>
          {published.map((s) => (
            <option key={s.id} value={s.id}>
              {s.headline}
            </option>
          ))}
        </select>

        <label className="label mt-4">Severity</label>
        <select
          className="input"
          value={form.severity}
          onChange={(e) => setForm({ ...form, severity: e.target.value as any })}
        >
          <option value="TYPO">Typo</option>
          <option value="CLARIFICATION">Clarification</option>
          <option value="MATERIAL">Material</option>
        </select>
        <p className="mt-1.5 text-xs text-slate-500">{SEVERITY_COPY[form.severity]}</p>

        <label className="label mt-4">Public note</label>
        <textarea
          className="input h-20"
          placeholder="An earlier version said… It has been corrected to…"
          value={form.publicNote}
          onChange={(e) => setForm({ ...form, publicNote: e.target.value })}
        />

        <label className="label mt-4">Internal note</label>
        <textarea
          className="input h-16"
          value={form.internalNote}
          onChange={(e) => setForm({ ...form, internalNote: e.target.value })}
        />

        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setOpen(false)}>
            Cancel
          </button>
          <button
            className="btn-primary"
            disabled={!form.storyId || (form.severity === 'MATERIAL' && !form.publicNote.trim())}
            onClick={save}
          >
            Log correction
          </button>
        </div>
      </Modal>

      <Modal open={!!unpublish} title="Unpublish story" onClose={() => setUnpublish(null)}>
        <p className="text-sm text-slate-600">{unpublish?.headline}</p>
        <p className="mt-2 text-sm text-slate-600">
          The story leaves the site but keeps its record, its versions and its URL. The reason goes into the audit log.
        </p>
        <label className="label mt-4">Reason</label>
        <textarea className="input h-24" value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setUnpublish(null)}>
            Cancel
          </button>
          <button className="btn-danger" disabled={reason.trim().length < 10} onClick={doUnpublish}>
            Unpublish
          </button>
        </div>
      </Modal>
    </>
  );
}

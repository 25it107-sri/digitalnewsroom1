import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { Section } from '../lib/types';
import { ErrorNote, Modal, PageHeader, Spinner } from '../components/ui';

export default function Sections() {
  const { can } = useAuth();
  const [items, setItems] = useState<Section[] | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', description: '' });

  const load = () => {
    api.get<Section[]>('/sections').then(setItems).catch((e) => setError(e.message));
  };
  useEffect(load, []);

  async function save() {
    try {
      await api.post('/sections', form);
      setOpen(false);
      setForm({ name: '', description: '' });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (!items) return <Spinner />;
  const editable = can('ADMINISTRATOR', 'SECTION_EDITOR', 'EDITOR_IN_CHIEF');

  return (
    <>
      <PageHeader
        title="Sections"
        description="The desks stories are filed to. A section cannot be deleted once work is attached to it, only retired."
        actions={
          editable && (
            <button className="btn-primary" onClick={() => setOpen(true)}>
              Add a section
            </button>
          )
        }
      />
      {error && <ErrorNote message={error} onDismiss={() => setError('')} />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((s) => (
          <div key={s.id} className="card">
            <div className="flex items-start justify-between">
              <p className="font-display text-lg font-bold">{s.name}</p>
              {editable && (
                <button
                  className="text-xs text-navy-600 hover:underline"
                  onClick={async () => {
                    await api.patch(`/sections/${s.id}`, { isActive: !s.isActive });
                    load();
                  }}
                >
                  {s.isActive ? 'Retire' : 'Reinstate'}
                </button>
              )}
            </div>
            {s.description && <p className="mt-1 text-sm text-slate-600">{s.description}</p>}
            <p className="mt-3 text-xs text-slate-500">
              {s._count?.stories ?? 0} stories · {s._count?.assignments ?? 0} assignments
              {!s.isActive && ' · retired'}
            </p>
          </div>
        ))}
      </div>

      <Modal open={open} title="Add a section" onClose={() => setOpen(false)}>
        <label className="label">Name</label>
        <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <label className="label mt-4">Description</label>
        <textarea
          className="input h-20"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setOpen(false)}>
            Cancel
          </button>
          <button className="btn-primary" disabled={form.name.length < 2} onClick={save}>
            Add section
          </button>
        </div>
      </Modal>
    </>
  );
}

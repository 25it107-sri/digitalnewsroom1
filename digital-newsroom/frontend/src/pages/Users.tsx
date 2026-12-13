import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { Role, Section } from '../lib/types';
import { ROLE_LABEL } from '../lib/labels';
import { ErrorNote, Modal, PageHeader, Spinner } from '../components/ui';

interface Row {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  roleLabel: string;
  section: string | null;
  sectionId: string | null;
  isActive: boolean;
}

const ROLES = Object.keys(ROLE_LABEL) as Role[];

export default function Users() {
  const { can } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ fullName: '', email: '', password: '', role: 'REPORTER' as Role, sectionId: '' });

  const load = () => api.get<Row[]>('/users').then(setRows).catch((e) => setError(e.message));
  useEffect(() => {
    load();
    api.get<Section[]>('/sections').then(setSections);
  }, []);

  async function save() {
    try {
      await api.post('/users', { ...form, sectionId: form.sectionId || null });
      setOpen(false);
      setForm({ fullName: '', email: '', password: '', role: 'REPORTER', sectionId: '' });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function update(id: string, patch: Record<string, unknown>) {
    try {
      await api.patch(`/users/${id}`, patch);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (!rows) return <Spinner />;
  const editable = can('ADMINISTRATOR');

  return (
    <>
      <PageHeader
        title="Users"
        description="Who works here and what they are allowed to do. Role changes take effect at the next sign-in."
        actions={
          editable && (
            <button className="btn-primary" onClick={() => setOpen(true)}>
              Add a user
            </button>
          )
        }
      />
      {error && <ErrorNote message={error} onDismiss={() => setError('')} />}

      <div className="overflow-hidden rounded-lg border border-rule">
        <table className="w-full">
          <thead className="bg-slate-50">
            <tr>
              <th className="th">Name</th>
              <th className="th">Email</th>
              <th className="th">Role</th>
              <th className="th">Desk</th>
              <th className="th">Account</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {rows.map((u) => (
              <tr key={u.id}>
                <td className="td font-medium">{u.fullName}</td>
                <td className="td text-slate-600">{u.email}</td>
                <td className="td">
                  {editable ? (
                    <select
                      className="rounded border border-rule px-2 py-1 text-sm"
                      value={u.role}
                      onChange={(e) => update(u.id, { role: e.target.value })}
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABEL[r]}
                        </option>
                      ))}
                    </select>
                  ) : (
                    u.roleLabel
                  )}
                </td>
                <td className="td">
                  {editable ? (
                    <select
                      className="rounded border border-rule px-2 py-1 text-sm"
                      value={u.sectionId ?? ''}
                      onChange={(e) => update(u.id, { sectionId: e.target.value || null })}
                    >
                      <option value="">All desks</option>
                      {sections.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    (u.section ?? 'All desks')
                  )}
                </td>
                <td className="td">
                  {editable ? (
                    <button
                      className="text-sm text-navy-600 hover:underline"
                      onClick={() => update(u.id, { isActive: !u.isActive })}
                    >
                      {u.isActive ? 'Active — suspend' : 'Suspended — restore'}
                    </button>
                  ) : u.isActive ? (
                    'Active'
                  ) : (
                    'Suspended'
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={open} title="Add a user" onClose={() => setOpen(false)}>
        <label className="label">Full name</label>
        <input className="input" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
        <label className="label mt-4">Work email</label>
        <input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <label className="label mt-4">Temporary password</label>
        <input className="input" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <div className="mt-4 grid grid-cols-2 gap-4">
          <div>
            <label className="label">Role</label>
            <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Desk</label>
            <select className="input" value={form.sectionId} onChange={(e) => setForm({ ...form, sectionId: e.target.value })}>
              <option value="">All desks</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setOpen(false)}>
            Cancel
          </button>
          <button className="btn-primary" disabled={!form.fullName || !form.email || form.password.length < 8} onClick={save}>
            Add user
          </button>
        </div>
      </Modal>
    </>
  );
}

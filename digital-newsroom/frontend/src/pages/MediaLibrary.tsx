import { useEffect, useRef, useState } from 'react';
import { Search, Upload } from 'lucide-react';
import { api } from '../lib/api';
import type { MediaAsset } from '../lib/types';
import { dateTime } from '../lib/labels';
import { Empty, ErrorNote, Modal, PageHeader, Spinner } from '../components/ui';

export default function MediaLibrary() {
  const [assets, setAssets] = useState<MediaAsset[] | null>(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [meta, setMeta] = useState({ caption: '', credit: '', licence: 'Editorial use', licensor: '', territory: '', expiresAt: '' });

  const load = (q = '') =>
    api.get<MediaAsset[]>(`/media${q ? `?search=${encodeURIComponent(q)}` : ''}`).then(setAssets).catch((e) => setError(e.message));

  useEffect(() => {
    load();
  }, []);

  async function upload() {
    const file = fileRef.current?.files?.[0];
    if (!file) return setError('Choose an image first');
    const fd = new FormData();
    fd.append('file', file);
    Object.entries(meta).forEach(([k, v]) => v && fd.append(k, v));
    try {
      await api.post('/media', fd);
      setOpen(false);
      setMeta({ caption: '', credit: '', licence: 'Editorial use', licensor: '', territory: '', expiresAt: '' });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (!assets) return <Spinner />;

  return (
    <>
      <PageHeader
        title="Media library"
        description="Every picture the newsroom holds, with the licence that governs it. Images whose rights have lapsed cannot be put into new copy."
        actions={
          <button className="btn-primary" onClick={() => setOpen(true)}>
            <Upload className="h-4 w-4" /> Upload image
          </button>
        }
      />
      {error && <ErrorNote message={error} onDismiss={() => setError('')} />}

      <div className="mb-5 flex max-w-sm items-center gap-2 rounded-md border border-rule px-3">
        <Search className="h-4 w-4 text-slate-400" />
        <input
          className="w-full border-0 py-2 text-sm outline-none"
          placeholder="Search caption, credit or filename"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            load(e.target.value);
          }}
        />
      </div>

      {assets.length === 0 ? (
        <Empty title="No images match that search." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {assets.map((a) => (
            <figure key={a.id} className={`card ${a.rightsExpired ? 'border-red-300 bg-red-50/40' : ''}`}>
              <div className="flex h-32 items-center justify-center rounded bg-slate-100 text-center text-xs text-slate-500">
                {a.filename}
              </div>
              <figcaption className="mt-3">
                <p className="text-sm">{a.caption ?? 'No caption yet'}</p>
                <p className="mt-1 text-xs text-slate-500">{a.credit ?? 'No credit'}</p>
                <p className="mt-2 text-xs text-slate-500">
                  {a.usageRight?.licence}
                  {a.usageRight?.territory ? ` · ${a.usageRight.territory}` : ''}
                </p>
                {a.usageRight?.expiresAt && (
                  <p className={`mt-1 text-xs ${a.rightsExpired ? 'font-medium text-breaking' : 'text-slate-500'}`}>
                    {a.rightsExpired ? 'Rights expired ' : 'Rights run to '}
                    {dateTime(a.usageRight.expiresAt)}
                  </p>
                )}
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      <Modal open={open} title="Upload an image" onClose={() => setOpen(false)}>
        <label className="label">Image file</label>
        <input ref={fileRef} type="file" accept="image/*" className="input" />

        <label className="label mt-4">Caption</label>
        <input className="input" value={meta.caption} onChange={(e) => setMeta({ ...meta, caption: e.target.value })} />

        <label className="label mt-4">Credit</label>
        <input className="input" value={meta.credit} onChange={(e) => setMeta({ ...meta, credit: e.target.value })} />

        <div className="mt-4 grid grid-cols-2 gap-4">
          <div>
            <label className="label">Licence</label>
            <input className="input" value={meta.licence} onChange={(e) => setMeta({ ...meta, licence: e.target.value })} />
          </div>
          <div>
            <label className="label">Licensor</label>
            <input className="input" value={meta.licensor} onChange={(e) => setMeta({ ...meta, licensor: e.target.value })} />
          </div>
          <div>
            <label className="label">Territory</label>
            <input className="input" value={meta.territory} onChange={(e) => setMeta({ ...meta, territory: e.target.value })} />
          </div>
          <div>
            <label className="label">Rights expire</label>
            <input
              type="date"
              className="input"
              value={meta.expiresAt}
              onChange={(e) => setMeta({ ...meta, expiresAt: e.target.value })}
            />
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setOpen(false)}>
            Cancel
          </button>
          <button className="btn-primary" onClick={upload}>
            Upload
          </button>
        </div>
      </Modal>
    </>
  );
}

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import type { StoryVersion } from '../lib/types';
import { dateTime } from '../lib/labels';
import { ErrorNote, PageHeader, Spinner } from '../components/ui';

interface Diff {
  from: { versionNumber: number; headline: string };
  to: { versionNumber: number; headline: string };
  headlineDiff: { type: string; value: string }[];
  bodyDiff: { type: string; value: string }[];
}

export default function VersionHistory() {
  const { id } = useParams<{ id: string }>();
  const [versions, setVersions] = useState<StoryVersion[] | null>(null);
  const [from, setFrom] = useState<number | null>(null);
  const [to, setTo] = useState<number | null>(null);
  const [diff, setDiff] = useState<Diff | null>(null);
  const [error, setError] = useState('');

  const load = () =>
    api
      .get<StoryVersion[]>(`/stories/${id}/versions`)
      .then((v) => {
        setVersions(v);
        if (v.length >= 2) {
          setTo(v[0].versionNumber);
          setFrom(v[1].versionNumber);
        }
      })
      .catch((e) => setError(e.message));

  useEffect(() => {
    load();
  }, [id]);

  useEffect(() => {
    if (from == null || to == null) return;
    api
      .get<Diff>(`/stories/${id}/versions/compare?from=${from}&to=${to}`)
      .then(setDiff)
      .catch((e) => setError(e.message));
  }, [from, to, id]);

  async function restore(n: number) {
    try {
      await api.post(`/stories/${id}/versions/${n}/restore`, {});
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (!versions) return <Spinner />;

  return (
    <>
      <PageHeader
        title="Version history"
        description="Every edit is kept. Restoring an earlier version writes a new one rather than erasing what came after."
        actions={
          <Link to={`/stories/${id}`} className="btn-secondary">
            Back to the story
          </Link>
        }
      />
      {error && <ErrorNote message={error} onDismiss={() => setError('')} />}

      <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
        <ul className="space-y-2">
          {versions.map((v) => (
            <li key={v.id} className={`card py-3 ${v.isPublished ? 'border-l-4 border-l-navy' : ''}`}>
              <div className="flex items-baseline justify-between">
                <p className="text-sm font-medium">Version {v.versionNumber}</p>
                {v.isPublished && <span className="text-xs text-navy-600">published edition</span>}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {v.modifiedBy.fullName} · {dateTime(v.createdAt)}
              </p>
              {v.changeSummary && <p className="mt-1 text-xs text-slate-600">{v.changeSummary}</p>}
              <div className="mt-2 flex gap-3 text-xs">
                <button className="text-navy-600 hover:underline" onClick={() => setFrom(v.versionNumber)}>
                  Compare from
                </button>
                <button className="text-navy-600 hover:underline" onClick={() => setTo(v.versionNumber)}>
                  Compare to
                </button>
                <button className="text-navy-600 hover:underline" onClick={() => restore(v.versionNumber)}>
                  Restore
                </button>
              </div>
            </li>
          ))}
        </ul>

        <div>
          {diff ? (
            <div className="card">
              <p className="mb-4 text-sm text-slate-600">
                Comparing version {diff.from.versionNumber} with version {diff.to.versionNumber}
              </p>

              <h2 className="mb-2 font-display font-bold">Headline</h2>
              <p className="mb-6 font-display text-xl leading-snug">
                {diff.headlineDiff.map((p, i) => (
                  <span key={i} className={tone(p.type)}>
                    {p.value}
                  </span>
                ))}
              </p>

              <h2 className="mb-2 font-display font-bold">Body</h2>
              <div className="prose-sm max-w-none font-display leading-relaxed">
                {diff.bodyDiff.map((p, i) => (
                  <span key={i} className={tone(p.type)}>
                    {p.value}
                  </span>
                ))}
              </div>

              <p className="mt-6 flex gap-4 text-xs text-slate-500">
                <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">added</span>
                <span className="rounded bg-red-100 px-1.5 py-0.5 text-red-800 line-through">removed</span>
              </p>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Pick two versions to compare.</p>
          )}
        </div>
      </div>
    </>
  );
}

function tone(type: string) {
  if (type === 'added') return 'bg-emerald-100 text-emerald-900';
  if (type === 'removed') return 'bg-red-100 text-red-900 line-through';
  return '';
}

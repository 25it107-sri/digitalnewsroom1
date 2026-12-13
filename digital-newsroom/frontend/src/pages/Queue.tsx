import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { Story } from '../lib/types';
import { when } from '../lib/labels';
import { BreakingFlag, Empty, ErrorNote, Modal, PageHeader, Spinner, StatusBadge } from '../components/ui';

type QueueKind = 'subedit' | 'section' | 'legal' | 'final' | 'mine';

const COPY: Record<QueueKind, { title: string; description: string; empty: string }> = {
  subedit: {
    title: 'Sub-editing queue',
    description: 'Copy filed by reporters, waiting on headlines, grammar and house style.',
    empty: 'Nothing is waiting on the subs desk.',
  },
  section: {
    title: 'Section review queue',
    description: 'Sub-edited copy waiting on a desk decision: approve, return or kill.',
    empty: 'The desk is clear.',
  },
  legal: {
    title: 'Legal review queue',
    description: 'Stories flagged legally sensitive. Nothing here publishes without a decision.',
    empty: 'No stories are waiting on legal.',
  },
  final: {
    title: 'Final approval queue',
    description: 'Cleared copy waiting on the Editor-in-Chief.',
    empty: 'Nothing is waiting on final approval.',
  },
  mine: {
    title: 'My stories',
    description: 'Everything you have filed, at whatever stage it has reached.',
    empty: 'You have not filed a story yet. Start one from an assignment.',
  },
};

export default function Queue({ kind }: { kind: QueueKind }) {
  const { user, can } = useAuth();
  const [items, setItems] = useState<Story[] | null>(null);
  const [error, setError] = useState('');
  const [decide, setDecide] = useState<{ story: Story; decision: 'CLEARED' | 'REJECTED' } | null>(null);
  const [note, setNote] = useState('');

  const load = () =>
    api
      .get<Story[]>(kind === 'legal' ? '/legal/queue' : `/stories?queue=${kind}`)
      .then(setItems)
      .catch((e) => setError(e.message));

  useEffect(() => {
    setItems(null);
    load();
  }, [kind]);

  async function submitLegal() {
    if (!decide) return;
    try {
      await api.post(`/legal/${decide.story.id}/decision`, { decision: decide.decision, note });
      setDecide(null);
      setNote('');
      load();
    } catch (e: any) {
      setError(e.message);
      setDecide(null);
    }
  }

  if (!items) return <Spinner />;
  const copy = COPY[kind];

  return (
    <>
      <PageHeader title={copy.title} description={copy.description} />
      {error && <ErrorNote message={error} onDismiss={() => setError('')} />}

      {items.length === 0 ? (
        <Empty title={copy.empty} />
      ) : (
        <div className="overflow-hidden rounded-lg border border-rule">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Story</th>
                <th className="th">Section</th>
                <th className="th">Filed by</th>
                <th className="th">Waiting</th>
                <th className="th text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {items.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="td">
                    <Link to={`/stories/${s.id}`} className="font-medium hover:underline">
                      {s.headline}
                    </Link>
                    {s.standfirst && <p className="mt-1 max-w-prose text-xs text-slate-500">{s.standfirst}</p>}
                    {kind === 'legal' && s.legalReviews?.[0]?.note && (
                      <p className="mt-1 text-xs text-violet-700">{s.legalReviews[0].note}</p>
                    )}
                  </td>
                  <td className="td">{s.section.name}</td>
                  <td className="td">{s.author.fullName}</td>
                  <td className="td text-slate-500">{when(s.updatedAt)}</td>
                  <td className="td">
                    <div className="flex items-center justify-end gap-1.5">
                      {s.isBreaking && <BreakingFlag />}
                      <StatusBadge status={s.status} />
                    </div>
                    {kind === 'legal' && can('LEGAL_REVIEWER', 'EDITOR_IN_CHIEF') && s.status === 'IN_LEGAL_REVIEW' && (
                      <div className="mt-2 flex justify-end gap-1.5">
                        <button
                          className="btn-secondary px-2 py-1 text-xs"
                          onClick={() => setDecide({ story: s, decision: 'REJECTED' })}
                        >
                          Reject
                        </button>
                        <button
                          className="btn-primary px-2 py-1 text-xs"
                          onClick={() => setDecide({ story: s, decision: 'CLEARED' })}
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={!!decide}
        title={decide?.decision === 'CLEARED' ? 'Clear for publication' : 'Reject and return to the desk'}
        onClose={() => setDecide(null)}
      >
        <p className="text-sm text-slate-600">{decide?.story.headline}</p>
        <label className="label mt-4">Reasoning for the newsroom</label>
        <textarea
          className="input h-28"
          placeholder={
            decide?.decision === 'CLEARED'
              ? 'What you checked, and any wording that must stay as it is.'
              : 'What needs to change before this can be cleared.'
          }
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setDecide(null)}>
            Cancel
          </button>
          <button className="btn-primary" disabled={!note.trim()} onClick={submitLegal}>
            Record decision
          </button>
        </div>
      </Modal>
    </>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import LinkExt from '@tiptap/extension-link';
import {
  Bold,
  History,
  Italic,
  Link2,
  List,
  Lock,
  Quote,
  Radio,
  Scale,
  Send,
  Heading2,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { MediaAsset, Story, StoryStatus } from '../lib/types';
import { dateTime, STATUS_LABEL, when } from '../lib/labels';
import { BreakingFlag, ErrorNote, Modal, Spinner, StatusBadge } from '../components/ui';

/** Which move each role is offered at each stage. The server decides; this only declutters. */
function actionsFor(story: Story, role: string, isAuthor: boolean) {
  const a: { to: StoryStatus; label: string; tone?: 'primary' | 'danger' | 'secondary' }[] = [];
  const s = story.status;

  if (s === 'DRAFT' && (isAuthor || ['SECTION_EDITOR', 'EDITOR_IN_CHIEF'].includes(role))) {
    a.push({ to: 'IN_SUB_EDIT', label: 'Submit to subs', tone: 'primary' });
  }
  if (s === 'IN_SUB_EDIT' && ['SUB_EDITOR', 'SECTION_EDITOR', 'EDITOR_IN_CHIEF'].includes(role)) {
    a.push({ to: 'IN_SECTION_REVIEW', label: 'Approve for section review', tone: 'primary' });
    a.push({ to: 'DRAFT', label: 'Return to reporter', tone: 'secondary' });
  }
  if (s === 'IN_SECTION_REVIEW' && ['SECTION_EDITOR', 'EDITOR_IN_CHIEF'].includes(role)) {
    if (story.legallySensitive) a.push({ to: 'IN_LEGAL_REVIEW', label: 'Send to legal', tone: 'primary' });
    else a.push({ to: 'AWAITING_FINAL_APPROVAL', label: 'Send for final approval', tone: 'primary' });
    a.push({ to: 'IN_SUB_EDIT', label: 'Return to subs', tone: 'secondary' });
    a.push({ to: 'KILLED', label: 'Kill story', tone: 'danger' });
  }
  if (s === 'AWAITING_FINAL_APPROVAL' && role === 'EDITOR_IN_CHIEF') {
    a.push({ to: 'APPROVED', label: 'Approve for publication', tone: 'primary' });
    a.push({ to: 'IN_SECTION_REVIEW', label: 'Return to the desk', tone: 'secondary' });
    a.push({ to: 'KILLED', label: 'Kill story', tone: 'danger' });
  }
  if (s === 'APPROVED' && ['SECTION_EDITOR', 'EDITOR_IN_CHIEF'].includes(role)) {
    a.push({ to: 'PUBLISHED', label: 'Publish now', tone: 'primary' });
  }
  if (s === 'KILLED' && role === 'EDITOR_IN_CHIEF') {
    a.push({ to: 'DRAFT', label: 'Reopen story', tone: 'secondary' });
  }
  if (s === 'PUBLISHED' && role === 'EDITOR_IN_CHIEF') {
    a.push({ to: 'UNPUBLISHED', label: 'Unpublish', tone: 'danger' });
  }
  return a;
}

export default function StoryEditor() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [story, setStory] = useState<Story | null>(null);
  const [media, setMedia] = useState<MediaAsset[]>([]);
  const [headline, setHeadline] = useState('');
  const [standfirst, setStandfirst] = useState('');
  const [error, setError] = useState('');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [lockedBy, setLockedBy] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [confirm, setConfirm] = useState<{ to: StoryStatus; label: string } | null>(null);
  const [note, setNote] = useState('');
  const [unsaved, setUnsaved] = useState(false);

  const dirty = useRef(false);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] } }),
      Placeholder.configure({ placeholder: 'Write the story. The intro carries the news.' }),
      LinkExt.configure({ openOnClick: false }),
    ],
    content: '',
    onUpdate: () => {
      dirty.current = true;
      setUnsaved(true);
    },
  });

  const readOnly = !!lockedBy || !!(story && ['KILLED', 'IN_LEGAL_REVIEW'].includes(story.status) && user?.role !== 'EDITOR_IN_CHIEF');

  /* ------------------------------- loading ------------------------------- */

  const load = useCallback(async () => {
    const s = await api.get<Story>(`/stories/${id}`);
    setStory(s);
    setHeadline(s.headline);
    setStandfirst(s.standfirst ?? '');
    editor?.commands.setContent(s.body || '');
    dirty.current = false;
    setUnsaved(false);
  }, [id, editor]);

  useEffect(() => {
    if (!editor) return;
    load().catch((e) => setError(e.message));
    api.get<MediaAsset[]>('/media?usable=true').then(setMedia).catch(() => undefined);
  }, [editor, load]);

  /* -------------------------- lock + recovery ---------------------------- */

  useEffect(() => {
    if (!id) return;
    let alive = true;

    const claim = async () => {
      try {
        await api.post(`/stories/${id}/lock`);
        if (alive) setLockedBy(null);
      } catch (e: any) {
        if (alive) setLockedBy(e.message.replace('Being edited by ', ''));
      }
    };
    claim();

    // Renew while the tab is open; the server drops it after ten quiet minutes.
    const beat = setInterval(() => {
      api.post(`/stories/${id}/lock/heartbeat`).catch(() => undefined);
    }, 60_000);

    const release = () => {
      navigator.sendBeacon?.(`/api/stories/${id}/lock`);
      api.del(`/stories/${id}/lock`).catch(() => undefined);
    };
    window.addEventListener('beforeunload', release);

    return () => {
      alive = false;
      clearInterval(beat);
      window.removeEventListener('beforeunload', release);
      release();
    };
  }, [id]);

  // Local recovery buffer, so a crash does not lose the last few sentences.
  useEffect(() => {
    if (!id || !editor) return;
    const key = `newsroom.recovery.${id}`;
    const stored = localStorage.getItem(key);
    if (stored && story && stored !== story.body) {
      // Offer it rather than silently overwriting the server copy.
      if (confirm == null && window.confirm('Unsaved changes from your last session were found. Restore them?')) {
        editor.commands.setContent(stored);
        setUnsaved(true);
      }
      localStorage.removeItem(key);
    }
  }, [id, editor, story]);

  /* -------------------------------- saving ------------------------------- */

  const save = useCallback(
    async (silent: boolean) => {
      if (!id || !editor || readOnly) return;
      const body = editor.getHTML();
      try {
        const res = await api.patch<{ savedAt: string }>(`/stories/${id}?silent=${silent}`, {
          headline,
          standfirst,
          body,
        });
        setSavedAt(res.savedAt);
        dirty.current = false;
        setUnsaved(false);
        localStorage.removeItem(`newsroom.recovery.${id}`);
      } catch (e: any) {
        setError(e.message);
        localStorage.setItem(`newsroom.recovery.${id}`, body);
      }
    },
    [id, editor, headline, standfirst, readOnly],
  );

  // Auto-save every 15 seconds, but only when something actually changed.
  useEffect(() => {
    const t = setInterval(() => {
      if (dirty.current) save(true);
    }, 15_000);
    return () => clearInterval(t);
  }, [save]);

  /* ------------------------------- actions ------------------------------- */

  async function transition(to: StoryStatus) {
    try {
      await save(false);
      await api.post(`/stories/${id}/transition`, { to, note: note || undefined });
      setConfirm(null);
      setNote('');
      await load();
    } catch (e: any) {
      setError(e.message);
      setConfirm(null);
    }
  }

  async function fastTrack() {
    try {
      await api.post(`/stories/${id}/fast-track`, { note: 'Breaking-news fast track' });
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function toggleFlag(field: 'isBreaking' | 'legallySensitive') {
    if (!story) return;
    try {
      if (field === 'isBreaking') await api.post(`/stories/${id}/breaking`, { isBreaking: !story.isBreaking });
      else await api.patch(`/stories/${id}`, { legallySensitive: !story.legallySensitive });
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function addComment() {
    if (!comment.trim()) return;
    await api.post(`/stories/${id}/comments`, { body: comment, stage: story?.status });
    setComment('');
    await load();
  }

  if (!story || !editor) return <Spinner label="Opening the story" />;

  const isAuthor = story.author.id === user!.id;
  const actions = actionsFor(story, user!.role, isAuthor);
  const legal = story.legalReviews?.[0];

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={story.status} />
          {story.isBreaking && <BreakingFlag />}
          {story.legallySensitive && (
            <span className="rounded bg-violet-100 px-2 py-0.5 text-xs font-medium text-violet-800">
              Legally sensitive
            </span>
          )}
          <span className="text-xs text-slate-500">
            v{story.version} · {story.section.name} · {story.author.fullName}
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-500">
          {unsaved ? 'Unsaved changes' : savedAt ? `Saved ${when(savedAt)}` : `Updated ${when(story.updatedAt)}`}
          <Link to={`/stories/${story.id}/versions`} className="flex items-center gap-1 text-navy-600 hover:underline">
            <History className="h-3.5 w-3.5" /> Version history
          </Link>
        </div>
      </div>

      {error && <ErrorNote message={error} onDismiss={() => setError('')} />}

      {lockedBy && (
        <div className="mb-4 flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <Lock className="h-4 w-4" /> Being edited by {lockedBy}. You are reading a live copy.
        </div>
      )}

      {story.embargoUntil && new Date(story.embargoUntil) > new Date() && (
        <div className="mb-4 rounded-md border border-cyan-200 bg-cyan-50 p-3 text-sm text-cyan-900">
          Embargoed until {dateTime(story.embargoUntil)}. Scheduling before then will be refused.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div>
          <input
            className="w-full border-0 p-0 font-display text-3xl font-bold leading-tight outline-none placeholder:text-slate-300"
            placeholder="Headline"
            value={headline}
            disabled={readOnly}
            onChange={(e) => {
              setHeadline(e.target.value);
              dirty.current = true;
              setUnsaved(true);
            }}
          />
          <textarea
            className="mt-3 w-full resize-none border-0 p-0 font-display text-lg leading-snug text-slate-600 outline-none placeholder:text-slate-300"
            placeholder="Standfirst — one sentence on why this matters"
            rows={2}
            value={standfirst}
            disabled={readOnly}
            onChange={(e) => {
              setStandfirst(e.target.value);
              dirty.current = true;
              setUnsaved(true);
            }}
          />

          <div className="mt-5 flex items-center gap-1 border-y border-rule py-2">
            {[
              { icon: Bold, cmd: () => editor.chain().focus().toggleBold().run(), name: 'bold', label: 'Bold' },
              { icon: Italic, cmd: () => editor.chain().focus().toggleItalic().run(), name: 'italic', label: 'Italic' },
              {
                icon: Heading2,
                cmd: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
                name: 'heading',
                label: 'Crosshead',
              },
              { icon: List, cmd: () => editor.chain().focus().toggleBulletList().run(), name: 'bulletList', label: 'List' },
              {
                icon: Quote,
                cmd: () => editor.chain().focus().toggleBlockquote().run(),
                name: 'blockquote',
                label: 'Pull quote',
              },
              {
                icon: Link2,
                cmd: () => {
                  const url = window.prompt('Link to');
                  if (url) editor.chain().focus().setLink({ href: url }).run();
                },
                name: 'link',
                label: 'Add link',
              },
            ].map(({ icon: Icon, cmd, name, label }) => (
              <button
                key={name}
                onClick={cmd}
                disabled={readOnly}
                title={label}
                aria-label={label}
                className={`rounded p-1.5 hover:bg-slate-100 ${editor.isActive(name) ? 'bg-slate-200' : ''}`}
              >
                <Icon className="h-4 w-4" />
              </button>
            ))}
          </div>

          <div className="mt-4">
            <EditorContent editor={editor} />
          </div>

          <div className="mt-6 flex gap-2">
            <button className="btn-secondary" onClick={() => save(false)} disabled={readOnly}>
              Save version
            </button>
            {actions.map((a) => (
              <button
                key={a.to}
                className={a.tone === 'danger' ? 'btn-danger' : a.tone === 'primary' ? 'btn-primary' : 'btn-secondary'}
                onClick={() => setConfirm(a)}
              >
                {a.tone === 'primary' && <Send className="h-4 w-4" />}
                {a.label}
              </button>
            ))}
          </div>

          <section className="mt-10">
            <h2 className="mb-3 font-display text-lg font-bold">Editorial comments</h2>
            <div className="flex gap-2">
              <input
                className="input"
                placeholder="Leave a note for whoever picks this up next"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addComment()}
              />
              <button className="btn-secondary" onClick={addComment}>
                Comment
              </button>
            </div>
            <ul className="mt-4 space-y-3">
              {story.comments?.map((c) => (
                <li key={c.id} className="border-l-2 border-rule pl-3">
                  <p className="text-sm">{c.body}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {c.author.fullName} · {when(c.createdAt)}
                    {c.stage ? ` · ${STATUS_LABEL[c.stage as StoryStatus] ?? c.stage}` : ''}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="space-y-5">
          <div className="card">
            <h2 className="mb-3 font-display font-bold">Story settings</h2>

            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={story.isBreaking} onChange={() => toggleFlag('isBreaking')} />
              <Radio className="h-3.5 w-3.5 text-breaking" /> Breaking news
            </label>
            <label className="mt-2 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={story.legallySensitive}
                disabled={readOnly}
                onChange={() => toggleFlag('legallySensitive')}
              />
              <Scale className="h-3.5 w-3.5 text-violet-700" /> Legally sensitive
            </label>

            {story.isBreaking && ['SECTION_EDITOR', 'EDITOR_IN_CHIEF'].includes(user!.role) && (
              <button className="btn-danger mt-4 w-full justify-center" onClick={fastTrack}>
                Fast-track through review
              </button>
            )}

            {story.publishedUrl && (
              <p className="mt-4 break-all text-xs text-slate-500">
                Permanent URL
                <br />
                <span className="text-navy-600">{story.publishedUrl}</span>
              </p>
            )}
          </div>

          <div className="card">
            <h2 className="mb-3 font-display font-bold">Featured image</h2>
            {story.featuredImage ? (
              <>
                <div className="flex h-28 items-center justify-center rounded bg-slate-100 text-xs text-slate-500">
                  {story.featuredImage.filename}
                </div>
                <p className="mt-2 text-xs text-slate-600">{story.imageCaption}</p>
                <p className="text-xs text-slate-500">{story.imageCredit}</p>
              </>
            ) : (
              <p className="text-sm text-slate-500">No image attached.</p>
            )}
            <select
              className="input mt-3 text-sm"
              disabled={readOnly}
              value={story.featuredImageId ?? ''}
              onChange={async (e) => {
                try {
                  await api.patch(`/stories/${id}`, { featuredImageId: e.target.value || null });
                  await load();
                } catch (err: any) {
                  setError(err.message);
                }
              }}
            >
              <option value="">No featured image</option>
              {media.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.filename}
                </option>
              ))}
            </select>
            <p className="mt-2 text-xs text-slate-500">Only images with live rights are listed.</p>
          </div>

          {legal && (
            <div className="card border-l-4 border-l-violet-500">
              <h2 className="mb-2 font-display font-bold">Legal</h2>
              <p className="text-sm">
                {legal.decision === 'PENDING' ? 'Awaiting a decision' : legal.decision === 'CLEARED' ? 'Cleared' : 'Rejected'}
              </p>
              {legal.note && <p className="mt-1 text-xs text-slate-600">{legal.note}</p>}
            </div>
          )}

          <div className="card">
            <h2 className="mb-3 font-display font-bold">Workflow history</h2>
            <ul className="space-y-2 text-xs">
              {story.workflowStates?.slice(0, 8).map((w, i) => (
                <li key={i}>
                  <span className="font-medium">{STATUS_LABEL[w.toStatus]}</span> · {w.actor.fullName} · {when(w.createdAt)}
                  {w.note && <p className="text-slate-500">{w.note}</p>}
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      <Modal open={!!confirm} title={confirm?.label ?? ''} onClose={() => setConfirm(null)}>
        <p className="text-sm text-slate-600">
          This moves the story to {confirm ? STATUS_LABEL[confirm.to].toLowerCase() : ''} and records it in the audit log.
        </p>
        <label className="label mt-4">Note {confirm?.to === 'KILLED' ? '(required)' : '(optional)'}</label>
        <textarea className="input h-24" value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setConfirm(null)}>
            Cancel
          </button>
          <button
            className={confirm?.to === 'KILLED' ? 'btn-danger' : 'btn-primary'}
            disabled={confirm?.to === 'KILLED' && !note.trim()}
            onClick={() => confirm && transition(confirm.to)}
          >
            {confirm?.label}
          </button>
        </div>
      </Modal>
    </>
  );
}

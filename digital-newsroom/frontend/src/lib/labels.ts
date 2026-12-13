import type { AssignmentStatus, Priority, Role, StoryStatus } from './types';

export const STATUS_LABEL: Record<StoryStatus, string> = {
  DRAFT: 'Draft',
  IN_SUB_EDIT: 'Sub-editing',
  IN_SECTION_REVIEW: 'Section review',
  IN_LEGAL_REVIEW: 'Legal review',
  AWAITING_FINAL_APPROVAL: 'Final approval',
  APPROVED: 'Approved',
  SCHEDULED: 'Scheduled',
  PUBLISHED: 'Published',
  UNPUBLISHED: 'Unpublished',
  KILLED: 'Killed',
};

export const STATUS_TONE: Record<StoryStatus, string> = {
  DRAFT: 'bg-slate-100 text-slate-700',
  IN_SUB_EDIT: 'bg-amber-100 text-amber-800',
  IN_SECTION_REVIEW: 'bg-blue-100 text-blue-800',
  IN_LEGAL_REVIEW: 'bg-violet-100 text-violet-800',
  AWAITING_FINAL_APPROVAL: 'bg-indigo-100 text-indigo-800',
  APPROVED: 'bg-emerald-100 text-emerald-800',
  SCHEDULED: 'bg-cyan-100 text-cyan-900',
  PUBLISHED: 'bg-navy text-white',
  UNPUBLISHED: 'bg-orange-100 text-orange-800',
  KILLED: 'bg-slate-800 text-slate-100',
};

export const ASSIGNMENT_LABEL: Record<AssignmentStatus, string> = {
  PLANNED: 'Planned',
  ASSIGNED: 'Assigned',
  IN_PROGRESS: 'In progress',
  SUBMITTED: 'Submitted',
  COMPLETED: 'Completed',
};

export const PRIORITY_TONE: Record<Priority, string> = {
  LOW: 'text-slate-500',
  NORMAL: 'text-slate-600',
  HIGH: 'text-amber-700',
  URGENT: 'text-breaking',
};

export const ROLE_LABEL: Record<Role, string> = {
  REPORTER: 'Reporter',
  SUB_EDITOR: 'Sub-editor',
  SECTION_EDITOR: 'Section editor',
  LEGAL_REVIEWER: 'Legal reviewer',
  EDITOR_IN_CHIEF: 'Editor-in-chief',
  ADMINISTRATOR: 'Administrator',
};

export function when(iso?: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const mins = Math.round(diff / 60000);
  if (Math.abs(mins) < 1) return 'just now';
  if (Math.abs(mins) < 60) return mins > 0 ? `${mins}m ago` : `in ${-mins}m`;
  const hrs = Math.round(mins / 60);
  if (Math.abs(hrs) < 24) return hrs > 0 ? `${hrs}h ago` : `in ${-hrs}h`;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function dateTime(iso?: string | null) {
  return iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';
}

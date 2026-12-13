/**
 * Pure editorial rules. No database, no Prisma - so the newsroom's policy
 * can be unit tested on its own and reasoned about in one screen.
 */

export type StoryStatusName =
  | 'DRAFT'
  | 'IN_SUB_EDIT'
  | 'IN_SECTION_REVIEW'
  | 'IN_LEGAL_REVIEW'
  | 'AWAITING_FINAL_APPROVAL'
  | 'APPROVED'
  | 'SCHEDULED'
  | 'PUBLISHED'
  | 'UNPUBLISHED'
  | 'KILLED';

export type RoleNameValue =
  | 'REPORTER'
  | 'SUB_EDITOR'
  | 'SECTION_EDITOR'
  | 'LEGAL_REVIEWER'
  | 'EDITOR_IN_CHIEF'
  | 'ADMINISTRATOR';

/**
 *   DRAFT -> IN_SUB_EDIT -> IN_SECTION_REVIEW -> [IN_LEGAL_REVIEW]
 *         -> AWAITING_FINAL_APPROVAL -> APPROVED -> SCHEDULED | PUBLISHED
 */
export const TRANSITIONS: Record<StoryStatusName, StoryStatusName[]> = {
  DRAFT: ['IN_SUB_EDIT', 'KILLED'],
  IN_SUB_EDIT: ['DRAFT', 'IN_SECTION_REVIEW', 'KILLED'],
  IN_SECTION_REVIEW: ['IN_SUB_EDIT', 'DRAFT', 'IN_LEGAL_REVIEW', 'AWAITING_FINAL_APPROVAL', 'KILLED'],
  IN_LEGAL_REVIEW: ['IN_SECTION_REVIEW', 'AWAITING_FINAL_APPROVAL', 'KILLED'],
  AWAITING_FINAL_APPROVAL: ['APPROVED', 'IN_SECTION_REVIEW', 'IN_LEGAL_REVIEW', 'KILLED'],
  APPROVED: ['SCHEDULED', 'PUBLISHED', 'IN_SECTION_REVIEW', 'KILLED'],
  SCHEDULED: ['PUBLISHED', 'APPROVED', 'KILLED'],
  PUBLISHED: ['UNPUBLISHED'],
  UNPUBLISHED: ['APPROVED', 'PUBLISHED'],
  KILLED: ['DRAFT'], // Rule 7: the Editor-in-Chief alone may reopen.
};

/** Who may push a story into each state. */
export const STAGE_PERMISSIONS: Record<StoryStatusName, RoleNameValue[]> = {
  DRAFT: ['REPORTER', 'SUB_EDITOR', 'SECTION_EDITOR', 'EDITOR_IN_CHIEF'],
  IN_SUB_EDIT: ['REPORTER', 'SECTION_EDITOR', 'EDITOR_IN_CHIEF'],
  IN_SECTION_REVIEW: ['SUB_EDITOR', 'SECTION_EDITOR', 'EDITOR_IN_CHIEF', 'LEGAL_REVIEWER'],
  IN_LEGAL_REVIEW: ['SECTION_EDITOR', 'EDITOR_IN_CHIEF', 'SUB_EDITOR'],
  AWAITING_FINAL_APPROVAL: ['SECTION_EDITOR', 'EDITOR_IN_CHIEF', 'LEGAL_REVIEWER'],
  APPROVED: ['EDITOR_IN_CHIEF', 'SECTION_EDITOR'],
  SCHEDULED: ['SECTION_EDITOR', 'EDITOR_IN_CHIEF'],
  PUBLISHED: ['SECTION_EDITOR', 'EDITOR_IN_CHIEF'],
  UNPUBLISHED: ['EDITOR_IN_CHIEF'],
  KILLED: ['SECTION_EDITOR', 'EDITOR_IN_CHIEF'],
};

/** Stages a story's own author must not push it into (rule 1). */
export const SELF_APPROVAL_STAGES: StoryStatusName[] = [
  'IN_SECTION_REVIEW',
  'AWAITING_FINAL_APPROVAL',
  'APPROVED',
  'PUBLISHED',
  'SCHEDULED',
];

export function canTransition(from: StoryStatusName, to: StoryStatusName) {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export function roleCanReach(role: RoleNameValue, to: StoryStatusName) {
  return STAGE_PERMISSIONS[to]?.includes(role) ?? false;
}

/** Rule 1, as a predicate. */
export function isSelfApproval(authorId: string, actorId: string, to: StoryStatusName, role: RoleNameValue) {
  return authorId === actorId && SELF_APPROVAL_STAGES.includes(to) && role !== 'EDITOR_IN_CHIEF';
}

/** Rule 5. */
export function embargoBlocks(embargoUntil: Date | null | undefined, at: Date) {
  return !!embargoUntil && at < embargoUntil;
}

/** Rule 9. */
export function rightsExpired(expiresAt: Date | null | undefined, at: Date) {
  return !!expiresAt && expiresAt < at;
}

/** Rule 8. */
export function needsPublicNote(severity: string, publicNote?: string | null) {
  return severity === 'MATERIAL' && !publicNote?.trim();
}

/** The desk a story is sitting on, in the words the newsroom uses. */
export function label(status: StoryStatusName) {
  return {
    DRAFT: 'in drafting',
    IN_SUB_EDIT: 'with the sub-editor',
    IN_SECTION_REVIEW: 'in section review',
    IN_LEGAL_REVIEW: 'in legal review',
    AWAITING_FINAL_APPROVAL: 'awaiting final approval',
    APPROVED: 'approved',
    SCHEDULED: 'scheduled',
    PUBLISHED: 'published',
    UNPUBLISHED: 'unpublished',
    KILLED: 'killed',
  }[status];
}

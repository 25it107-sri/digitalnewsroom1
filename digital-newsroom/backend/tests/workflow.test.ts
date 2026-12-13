import { describe, expect, it } from 'vitest';
import {
  canTransition,
  embargoBlocks,
  isSelfApproval,
  label,
  needsPublicNote,
  rightsExpired,
  roleCanReach,
} from '../src/services/state-machine';
import { diffWords } from './diff-fixture';

describe('editorial state machine', () => {
  it('walks the full pipeline', () => {
    expect(canTransition('DRAFT', 'IN_SUB_EDIT')).toBe(true);
    expect(canTransition('IN_SUB_EDIT', 'IN_SECTION_REVIEW')).toBe(true);
    expect(canTransition('IN_SECTION_REVIEW', 'IN_LEGAL_REVIEW')).toBe(true);
    expect(canTransition('IN_LEGAL_REVIEW', 'AWAITING_FINAL_APPROVAL')).toBe(true);
    expect(canTransition('AWAITING_FINAL_APPROVAL', 'APPROVED')).toBe(true);
    expect(canTransition('APPROVED', 'PUBLISHED')).toBe(true);
  });

  it('refuses to skip review stages', () => {
    expect(canTransition('DRAFT', 'PUBLISHED')).toBe(false);
    expect(canTransition('DRAFT', 'APPROVED')).toBe(false);
    expect(canTransition('IN_SUB_EDIT', 'PUBLISHED')).toBe(false);
  });

  it('lets an editor send a story back down the chain', () => {
    expect(canTransition('IN_SUB_EDIT', 'DRAFT')).toBe(true);
    expect(canTransition('IN_SECTION_REVIEW', 'IN_SUB_EDIT')).toBe(true);
  });

  it('keeps killed stories out of publication (rule 7)', () => {
    expect(canTransition('KILLED', 'PUBLISHED')).toBe(false);
    expect(canTransition('KILLED', 'APPROVED')).toBe(false);
    expect(canTransition('KILLED', 'DRAFT')).toBe(true);
  });

  it('only unpublishes from published', () => {
    expect(canTransition('PUBLISHED', 'UNPUBLISHED')).toBe(true);
    expect(canTransition('APPROVED', 'UNPUBLISHED')).toBe(false);
  });

  it('describes stages in newsroom language', () => {
    expect(label('IN_SUB_EDIT')).toBe('with the sub-editor');
  });
});

describe('role permissions', () => {
  it('reserves final approval for the editor-in-chief', () => {
    expect(roleCanReach('EDITOR_IN_CHIEF', 'APPROVED')).toBe(true);
    expect(roleCanReach('SUB_EDITOR', 'APPROVED')).toBe(false);
    expect(roleCanReach('REPORTER', 'APPROVED')).toBe(false);
  });

  it('reserves unpublishing for the editor-in-chief (rule 10)', () => {
    expect(roleCanReach('EDITOR_IN_CHIEF', 'UNPUBLISHED')).toBe(true);
    expect(roleCanReach('SECTION_EDITOR', 'UNPUBLISHED')).toBe(false);
  });

  it('lets a reporter file but not review', () => {
    expect(roleCanReach('REPORTER', 'IN_SUB_EDIT')).toBe(true);
    expect(roleCanReach('REPORTER', 'IN_SECTION_REVIEW')).toBe(false);
  });
});

describe('business rules', () => {
  const now = new Date('2026-06-01T10:00:00Z');

  it('stops a reporter approving their own story (rule 1)', () => {
    expect(isSelfApproval('u1', 'u1', 'APPROVED', 'REPORTER')).toBe(true);
    expect(isSelfApproval('u1', 'u1', 'IN_SUB_EDIT', 'REPORTER')).toBe(false);
    expect(isSelfApproval('u1', 'u2', 'APPROVED', 'SECTION_EDITOR')).toBe(false);
    expect(isSelfApproval('u1', 'u1', 'APPROVED', 'EDITOR_IN_CHIEF')).toBe(false);
  });

  it('holds embargoed copy (rule 5)', () => {
    expect(embargoBlocks(new Date('2026-06-01T18:00:00Z'), now)).toBe(true);
    expect(embargoBlocks(new Date('2026-06-01T09:00:00Z'), now)).toBe(false);
    expect(embargoBlocks(null, now)).toBe(false);
  });

  it('blocks expired picture rights (rule 9)', () => {
    expect(rightsExpired(new Date('2026-05-01T00:00:00Z'), now)).toBe(true);
    expect(rightsExpired(new Date('2027-01-01T00:00:00Z'), now)).toBe(false);
    expect(rightsExpired(null, now)).toBe(false);
  });

  it('demands a public note on material corrections (rule 8)', () => {
    expect(needsPublicNote('MATERIAL', '')).toBe(true);
    expect(needsPublicNote('MATERIAL', '   ')).toBe(true);
    expect(needsPublicNote('MATERIAL', 'The vote was 31-18.')).toBe(false);
    expect(needsPublicNote('TYPO', '')).toBe(false);
  });
});

describe('version diff', () => {
  it('marks additions and removals', () => {
    const d = diffWords('the vote was 31-19', 'the vote was 31-18');
    expect(d.some((p) => p.type === 'removed' && p.value === '31-19')).toBe(true);
    expect(d.some((p) => p.type === 'added' && p.value === '31-18')).toBe(true);
  });

  it('reports no change for identical text', () => {
    expect(diffWords('same text', 'same text').every((p) => p.type === 'same')).toBe(true);
  });
});

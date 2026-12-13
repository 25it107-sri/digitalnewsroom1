export type Role =
  | 'REPORTER'
  | 'SUB_EDITOR'
  | 'SECTION_EDITOR'
  | 'LEGAL_REVIEWER'
  | 'EDITOR_IN_CHIEF'
  | 'ADMINISTRATOR';

export type StoryStatus =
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

export type AssignmentStatus = 'PLANNED' | 'ASSIGNED' | 'IN_PROGRESS' | 'SUBMITTED' | 'COMPLETED';
export type Priority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

export interface CurrentUser {
  id: string;
  email: string;
  fullName: string;
  byline?: string | null;
  role: Role;
  roleLabel: string;
  section: { id: string; name: string } | null;
}

export interface Section {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  isActive: boolean;
  _count?: { stories: number; assignments: number };
}

export interface Assignment {
  id: string;
  title: string;
  brief?: string | null;
  status: AssignmentStatus;
  priority: Priority;
  deadline?: string | null;
  section: Section;
  reporter?: { id: string; fullName: string } | null;
  createdBy: { id: string; fullName: string };
  stories: { id: string; headline: string; status: StoryStatus }[];
}

export interface MediaAsset {
  id: string;
  filename: string;
  url: string;
  caption?: string | null;
  credit?: string | null;
  rightsExpired?: boolean;
  usageRight?: { licence: string; licensor?: string | null; territory?: string | null; expiresAt?: string | null } | null;
  uploadedBy?: { fullName: string };
}

export interface Story {
  id: string;
  headline: string;
  standfirst?: string | null;
  body: string;
  slug: string;
  publishedUrl?: string | null;
  status: StoryStatus;
  priority: Priority;
  isBreaking: boolean;
  legallySensitive: boolean;
  version: number;
  embargoUntil?: string | null;
  publishedAt?: string | null;
  updatedAt: string;
  author: { id: string; fullName: string; byline?: string | null };
  section: Section;
  sectionId: string;
  assignment?: { id: string; title: string; deadline?: string | null } | null;
  featuredImage?: MediaAsset | null;
  featuredImageId?: string | null;
  imageCaption?: string | null;
  imageCredit?: string | null;
  tags?: { id: string; name: string }[];
  lock?: { heldById: string; heldBy: { fullName: string }; expiresAt: string } | null;
  legalReviews?: { decision: 'PENDING' | 'CLEARED' | 'REJECTED'; note?: string | null }[];
  comments?: Comment[];
  workflowStates?: { toStatus: StoryStatus; note?: string | null; createdAt: string; actor: { fullName: string } }[];
  corrections?: Correction[];
  _count?: { comments: number; versions: number; corrections: number };
}

export interface Comment {
  id: string;
  body: string;
  stage?: string | null;
  resolved: boolean;
  createdAt: string;
  author: { id: string; fullName: string };
}

export interface Correction {
  id: string;
  severity: 'TYPO' | 'CLARIFICATION' | 'MATERIAL';
  publicNote?: string | null;
  internalNote?: string | null;
  versionNumber?: number | null;
  createdAt: string;
  createdBy?: { fullName: string };
  story?: { id: string; headline: string; publishedUrl?: string | null; status: StoryStatus };
}

export interface StoryVersion {
  id: string;
  versionNumber: number;
  headline: string;
  standfirst?: string | null;
  body: string;
  changeSummary?: string | null;
  isPublished: boolean;
  createdAt: string;
  modifiedBy: { fullName: string };
}

export interface DashboardData {
  cards: Record<string, number>;
  tasks: Story[];
  recent: { id: string; toStatus: StoryStatus; note?: string | null; createdAt: string; actor: { fullName: string }; story: { id: string; headline: string; isBreaking: boolean } }[];
  deadlines: Assignment[];
  notifications: { id: string; title: string; createdAt: string; link?: string | null }[];
  reviewTasks: { id: string; description: string; story: { id: string; headline: string } }[];
}

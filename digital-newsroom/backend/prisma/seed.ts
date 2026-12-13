import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, RoleName, StoryStatus } from '@prisma/client';

const prisma = new PrismaClient();

const ROLES: { name: RoleName; label: string; description: string }[] = [
  { name: 'REPORTER', label: 'Reporter', description: 'Writes and files copy against assignments' },
  { name: 'SUB_EDITOR', label: 'Sub-editor', description: 'Polishes copy and headlines before section review' },
  { name: 'SECTION_EDITOR', label: 'Section editor', description: 'Commissions, reviews and runs a desk' },
  { name: 'LEGAL_REVIEWER', label: 'Legal reviewer', description: 'Clears legally sensitive copy' },
  { name: 'EDITOR_IN_CHIEF', label: 'Editor-in-chief', description: 'Final sign-off and corrections policy' },
  { name: 'ADMINISTRATOR', label: 'Administrator', description: 'Users, sections and workflow settings' },
];

const SECTIONS = [
  { name: 'National', slug: 'national', description: 'Politics, policy and the capital' },
  { name: 'Business', slug: 'business', description: 'Markets, companies and the economy' },
  { name: 'City', slug: 'city', description: 'Civic affairs, transport and local government' },
  { name: 'Sport', slug: 'sport', description: 'Match reports, transfers and governance' },
  { name: 'Culture', slug: 'culture', description: 'Film, books, music and the arts' },
];

async function main() {
  console.log('Seeding newsroom…');

  await prisma.$transaction([
    prisma.pageViewStat.deleteMany(),
    prisma.reviewTask.deleteMany(),
    prisma.correction.deleteMany(),
    prisma.publishSchedule.deleteMany(),
    prisma.approval.deleteMany(),
    prisma.legalReview.deleteMany(),
    prisma.comment.deleteMany(),
    prisma.workflowState.deleteMany(),
    prisma.storyLock.deleteMany(),
    prisma.storyVersion.deleteMany(),
    prisma.story.deleteMany(),
    prisma.assignment.deleteMany(),
    prisma.notification.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.usageRight.deleteMany(),
    prisma.mediaAsset.deleteMany(),
    prisma.tag.deleteMany(),
    prisma.user.deleteMany(),
    prisma.section.deleteMany(),
    prisma.role.deleteMany(),
  ]);

  const roles = new Map<RoleName, { id: string }>(
    await Promise.all(ROLES.map(async (r) => [r.name, await prisma.role.create({ data: r })] as const)),
  );

  const sections = Object.fromEntries(
    await Promise.all(SECTIONS.map(async (s) => [s.slug, await prisma.section.create({ data: s })] as const)),
  );

  const password = await bcrypt.hash('Newsroom@2026', 10);
  const mk = (email: string, fullName: string, role: RoleName, sectionSlug?: string) => {
    const roleRecord = roles.get(role);
    if (!roleRecord) throw new Error(`Missing seeded role: ${role}`);

    return prisma.user.create({
      data: {
        email,
        fullName,
        byline: fullName,
        passwordHash: password,
        roleId: roleRecord.id,
        sectionId: sectionSlug ? sections[sectionSlug].id : null,
      },
    });
  };

  const [reporter, reporter2, subEditor, sectionEditor, legal, eic, admin] = await Promise.all([
    mk('reporter@newsroom.test', 'Anita Raghavan', 'REPORTER', 'national'),
    mk('reporter2@newsroom.test', 'Marcus Diallo', 'REPORTER', 'business'),
    mk('subeditor@newsroom.test', 'Priya Menon', 'SUB_EDITOR', 'national'),
    mk('sectioneditor@newsroom.test', 'Tom Whitfield', 'SECTION_EDITOR', 'national'),
    mk('legal@newsroom.test', 'Rosa Bianchi', 'LEGAL_REVIEWER'),
    mk('eic@newsroom.test', 'Helen Okafor', 'EDITOR_IN_CHIEF'),
    mk('admin@newsroom.test', 'Sam Turner', 'ADMINISTRATOR'),
  ]);

  // ---- Media, with one licence deliberately expired (rule 9 demo) --------
  const stockPhoto = await prisma.mediaAsset.create({
    data: {
      filename: 'city-hall-protest.jpg',
      url: '/uploads/sample/city-hall-protest.jpg',
      mimeType: 'image/jpeg',
      caption: 'Demonstrators outside City Hall on Tuesday evening',
      credit: 'Jo Mensah / Staff',
      uploadedById: reporter.id,
      usageRight: { create: { licence: 'Staff photography', licensor: 'In-house', territory: 'Worldwide' } },
    },
  });

  await prisma.mediaAsset.create({
    data: {
      filename: 'agency-budget-podium.jpg',
      url: '/uploads/sample/agency-budget-podium.jpg',
      mimeType: 'image/jpeg',
      caption: 'The finance minister at the budget podium',
      credit: 'Wire Agency',
      uploadedById: reporter2.id,
      usageRight: {
        create: {
          licence: 'Agency, 30-day window',
          licensor: 'Wire Agency',
          territory: 'Domestic only',
          expiresAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
          notes: 'Window closed. Re-licence before reuse.',
        },
      },
    },
  });

  // ---- Assignments ------------------------------------------------------
  const assignment = await prisma.assignment.create({
    data: {
      title: 'Council transport levy vote',
      brief: 'Cover Thursday’s vote on the transport levy. Need reaction from two councillors and a commuter voice.',
      sectionId: sections.city.id,
      reporterId: reporter.id,
      createdById: sectionEditor.id,
      deadline: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
      priority: 'HIGH',
      status: 'IN_PROGRESS',
    },
  });

  await prisma.assignment.createMany({
    data: [
      {
        title: 'Quarterly results: three mid-cap banks',
        brief: 'Numbers land at 07:00. Lead on margins and the provisioning line.',
        sectionId: sections.business.id,
        reporterId: reporter2.id,
        createdById: sectionEditor.id,
        deadline: new Date(Date.now() + 5 * 60 * 60 * 1000),
        priority: 'URGENT',
        status: 'ASSIGNED',
      },
      {
        title: 'Season preview: the promoted clubs',
        sectionId: sections.sport.id,
        createdById: sectionEditor.id,
        deadline: new Date(Date.now() + 9 * 24 * 60 * 60 * 1000),
        priority: 'LOW',
        status: 'PLANNED',
      },
    ],
  });

  // ---- Stories, one per stage so every queue has something in it --------
  const mkStory = async (opts: {
    headline: string;
    slug: string;
    standfirst: string;
    body: string;
    status: StoryStatus;
    sectionSlug: string;
    authorId: string;
    breaking?: boolean;
    sensitive?: boolean;
    assignmentId?: string;
    publishedDaysAgo?: number;
    embargoHours?: number;
  }) => {
    const story = await prisma.story.create({
      data: {
        headline: opts.headline,
        slug: opts.slug,
        standfirst: opts.standfirst,
        body: opts.body,
        status: opts.status,
        sectionId: sections[opts.sectionSlug].id,
        authorId: opts.authorId,
        assignmentId: opts.assignmentId,
        isBreaking: opts.breaking ?? false,
        legallySensitive: opts.sensitive ?? false,
        priority: opts.breaking ? 'URGENT' : 'NORMAL',
        featuredImageId: stockPhoto.id,
        imageCaption: stockPhoto.caption,
        imageCredit: stockPhoto.credit,
        embargoUntil: opts.embargoHours ? new Date(Date.now() + opts.embargoHours * 3600_000) : null,
        publishedAt: opts.publishedDaysAgo ? new Date(Date.now() - opts.publishedDaysAgo * 86400_000) : null,
        publishedUrl:
          opts.status === 'PUBLISHED'
            ? `${process.env.PUBLIC_SITE_URL || 'https://example-news.test'}/${opts.sectionSlug}/${opts.slug}`
            : null,
      },
    });

    await prisma.storyVersion.create({
      data: {
        storyId: story.id,
        versionNumber: 1,
        headline: story.headline,
        standfirst: story.standfirst,
        body: story.body,
        changeSummary: 'First filing',
        isPublished: opts.status === 'PUBLISHED',
        modifiedById: opts.authorId,
      },
    });

    await prisma.workflowState.create({
      data: { storyId: story.id, toStatus: opts.status, actorId: opts.authorId, note: 'Seeded' },
    });

    if (opts.sensitive) {
      await prisma.legalReview.create({
        data: { storyId: story.id, note: 'Named individual not yet charged. Check wording in paragraphs 4-6.' },
      });
    }
    return story;
  };

  const draft = await mkStory({
    headline: 'Councillors split as transport levy heads to a vote',
    slug: 'councillors-split-transport-levy',
    standfirst: 'A levy on car parks would fund night buses. Two wards say they were never consulted.',
    body: '<p>The council will vote on Thursday on a levy that would raise an estimated £4.2m a year from private car parks, with the proceeds earmarked for night bus routes.</p><p>Two ward councillors said consultation had been "cursory at best".</p>',
    status: 'DRAFT',
    sectionSlug: 'city',
    authorId: reporter.id,
    assignmentId: assignment.id,
  });

  await mkStory({
    headline: 'Mid-cap banks report thinner margins',
    slug: 'mid-cap-banks-thinner-margins',
    standfirst: 'Three lenders reported compressed net interest margins and higher provisioning.',
    body: '<p>Margins narrowed across all three lenders, with provisioning up sharply on the same quarter last year.</p>',
    status: 'IN_SUB_EDIT',
    sectionSlug: 'business',
    authorId: reporter2.id,
  });

  await mkStory({
    headline: 'Housing regulator opens inquiry into landlord group',
    slug: 'housing-regulator-inquiry-landlord-group',
    standfirst: 'The regulator confirmed it is examining maintenance records across 1,400 units.',
    body: '<p>The regulator has written to the landlord group requesting maintenance records going back three years.</p>',
    status: 'IN_SECTION_REVIEW',
    sectionSlug: 'national',
    authorId: reporter.id,
  });

  const sensitive = await mkStory({
    headline: 'Former contractor named in procurement review',
    slug: 'contractor-named-procurement-review',
    standfirst: 'An internal review lists a contractor whose work was not competitively tendered.',
    body: '<p>The review, seen by this paper, names a contractor awarded three successive contracts without open tender. No findings of wrongdoing have been made.</p>',
    status: 'IN_LEGAL_REVIEW',
    sectionSlug: 'national',
    authorId: reporter.id,
    sensitive: true,
  });

  await mkStory({
    headline: 'Night bus pilot to run through winter',
    slug: 'night-bus-pilot-winter',
    standfirst: 'The pilot will cover four routes until March.',
    body: '<p>Four routes will run hourly between midnight and 5am until the end of March.</p>',
    status: 'AWAITING_FINAL_APPROVAL',
    sectionSlug: 'city',
    authorId: reporter.id,
  });

  await mkStory({
    headline: 'Rail operator confirms fare freeze',
    slug: 'rail-operator-fare-freeze',
    standfirst: 'Fares will be held at current levels for twelve months.',
    body: '<p>The operator said fares would be held flat for a year under the revised franchise agreement.</p>',
    status: 'APPROVED',
    sectionSlug: 'business',
    authorId: reporter2.id,
    embargoHours: 6,
  });

  await mkStory({
    headline: 'Evacuation under way after chemical leak at port',
    slug: 'evacuation-chemical-leak-port',
    standfirst: 'Emergency services have cordoned off the eastern dock.',
    body: '<p>Emergency services evacuated the eastern dock shortly after 4pm. No casualties have been reported.</p>',
    status: 'DRAFT',
    sectionSlug: 'city',
    authorId: reporter.id,
    breaking: true,
  });

  const published = await mkStory({
    headline: 'City budget passes after late amendment',
    slug: 'city-budget-passes-late-amendment',
    standfirst: 'An amendment protecting library hours carried the vote.',
    body: '<p>The budget passed 31-18 after an amendment protecting library opening hours was accepted.</p>',
    status: 'PUBLISHED',
    sectionSlug: 'city',
    authorId: reporter.id,
    publishedDaysAgo: 4,
  });

  const published2 = await mkStory({
    headline: 'Stadium redevelopment clears final planning hurdle',
    slug: 'stadium-redevelopment-planning',
    standfirst: 'Work is expected to begin in the spring.',
    body: '<p>Planning committee members approved the scheme with conditions on match-day transport.</p>',
    status: 'PUBLISHED',
    sectionSlug: 'sport',
    authorId: reporter2.id,
    publishedDaysAgo: 9,
  });

  // ---- Comments, corrections, review tasks, page views -------------------
  await prisma.comment.createMany({
    data: [
      { storyId: draft.id, authorId: sectionEditor.id, body: 'Needs a commuter voice before it goes to subs.', stage: 'DRAFT' },
      { storyId: sensitive.id, authorId: legal.id, body: 'Paragraph 4 implies a finding that has not been made. Reword.', stage: 'LEGAL' },
    ],
  });

  await prisma.correction.create({
    data: {
      storyId: published.id,
      severity: 'MATERIAL',
      publicNote: 'An earlier version said the budget passed 31-19. The vote was 31-18.',
      internalNote: 'Transposed from the clerk’s sheet.',
      versionNumber: 1,
      createdById: subEditor.id,
    },
  });

  await prisma.reviewTask.create({
    data: {
      storyId: published.id,
      kind: 'POST_PUBLICATION_REVIEW',
      description: 'Check sourcing on the amendment vote count and confirm with the clerk.',
      completed: false,
    },
  });

  for (const story of [published, published2]) {
    for (let d = 0; d < 21; d++) {
      const day = new Date();
      day.setUTCHours(0, 0, 0, 0);
      day.setUTCDate(day.getUTCDate() - d);
      await prisma.pageViewStat.create({
        data: {
          storyId: story.id,
          day,
          views: Math.max(40, Math.round(2400 * Math.exp(-d / 4) + Math.random() * 300)),
        },
      });
    }
  }

  await prisma.auditLog.create({
    data: { actorId: admin.id, action: 'system.seed', entityType: 'System', metadata: { note: 'Demo data loaded' } },
  });

  console.log(`
Seed complete. Sign in with any of these (password: Newsroom@2026):

  reporter@newsroom.test        Reporter
  reporter2@newsroom.test       Reporter (Business)
  subeditor@newsroom.test       Sub-editor
  sectioneditor@newsroom.test   Section editor
  legal@newsroom.test           Legal reviewer
  eic@newsroom.test             Editor-in-chief
  admin@newsroom.test           Administrator
`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

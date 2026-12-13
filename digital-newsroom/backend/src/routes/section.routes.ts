import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { recordAudit } from '../lib/audit';
import { slugify } from '../lib/slug';
import { invalidatePublicCache } from '../lib/public-cache';

export const sectionRouter = Router();
sectionRouter.use(authenticate);

sectionRouter.get('/', async (_req, res, next) => {
  try {
    const sections = await prisma.section.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { stories: true, assignments: true } } },
    });
    res.json(sections);
  } catch (err) {
    next(err);
  }
});

const sectionInput = z.object({
  name: z.string().min(2),
  description: z.string().optional(),
  isActive: z.boolean().optional(),
});

sectionRouter.post('/', requireRole('ADMINISTRATOR', 'SECTION_EDITOR', 'EDITOR_IN_CHIEF'), async (req, res, next) => {
  try {
    const input = sectionInput.parse(req.body);
    const section = await prisma.section.create({
      data: { name: input.name, slug: slugify(input.name), description: input.description },
    });
    invalidatePublicCache();
    await recordAudit({ actorId: req.user!.sub, action: 'section.create', entityType: 'Section', entityId: section.id });
    res.status(201).json(section);
  } catch (err) {
    next(err);
  }
});

sectionRouter.patch('/:id', requireRole('ADMINISTRATOR', 'SECTION_EDITOR', 'EDITOR_IN_CHIEF'), async (req, res, next) => {
  try {
    const input = sectionInput.partial().parse(req.body);
    const section = await prisma.section.update({ where: { id: req.params.id }, data: input });
    invalidatePublicCache();
    await recordAudit({ actorId: req.user!.sub, action: 'section.update', entityType: 'Section', entityId: section.id });
    res.json(section);
  } catch (err) {
    next(err);
  }
});

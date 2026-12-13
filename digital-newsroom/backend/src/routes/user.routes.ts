import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { recordAudit } from '../lib/audit';

export const userRouter = Router();
userRouter.use(authenticate);

userRouter.get('/', async (req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      include: { role: true, section: true },
      orderBy: { fullName: 'asc' },
    });
    res.json(
      users.map((u) => ({
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        byline: u.byline,
        role: u.role.name,
        roleLabel: u.role.label,
        section: u.section?.name ?? null,
        sectionId: u.sectionId,
        isActive: u.isActive,
      })),
    );
  } catch (err) {
    next(err);
  }
});

const userInput = z.object({
  email: z.string().email(),
  fullName: z.string().min(2),
  byline: z.string().optional(),
  password: z.string().min(8, 'Use at least 8 characters'),
  role: z.enum(['REPORTER', 'SUB_EDITOR', 'SECTION_EDITOR', 'LEGAL_REVIEWER', 'EDITOR_IN_CHIEF', 'ADMINISTRATOR']),
  sectionId: z.string().uuid().nullable().optional(),
});

userRouter.post('/', requireRole('ADMINISTRATOR'), async (req, res, next) => {
  try {
    const input = userInput.parse(req.body);
    const role = await prisma.role.findUniqueOrThrow({ where: { name: input.role } });
    const user = await prisma.user.create({
      data: {
        email: input.email.toLowerCase(),
        fullName: input.fullName,
        byline: input.byline ?? input.fullName,
        passwordHash: await bcrypt.hash(input.password, 10),
        roleId: role.id,
        sectionId: input.sectionId ?? null,
      },
    });
    await recordAudit({ actorId: req.user!.sub, action: 'user.create', entityType: 'User', entityId: user.id });
    res.status(201).json({ id: user.id });
  } catch (err) {
    next(err);
  }
});

userRouter.patch('/:id', requireRole('ADMINISTRATOR'), async (req, res, next) => {
  try {
    const patch = userInput.partial().parse(req.body);
    const data: any = {
      fullName: patch.fullName,
      byline: patch.byline,
      sectionId: patch.sectionId,
    };
    if (patch.password) data.passwordHash = await bcrypt.hash(patch.password, 10);
    if (patch.role) {
      const role = await prisma.role.findUniqueOrThrow({ where: { name: patch.role } });
      data.roleId = role.id;
    }
    if (typeof req.body.isActive === 'boolean') data.isActive = req.body.isActive;

    await prisma.user.update({ where: { id: req.params.id }, data });
    await recordAudit({
      actorId: req.user!.sub,
      action: 'user.update',
      entityType: 'User',
      entityId: req.params.id,
      metadata: { fields: Object.keys(data) },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export const roleRouter = Router();
roleRouter.use(authenticate);
roleRouter.get('/', async (_req, res, next) => {
  try {
    res.json(await prisma.role.findMany({ orderBy: { name: 'asc' } }));
  } catch (err) {
    next(err);
  }
});

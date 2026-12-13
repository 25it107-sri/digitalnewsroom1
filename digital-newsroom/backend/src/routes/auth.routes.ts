import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { signToken } from '../lib/jwt';
import { unauthorized } from '../lib/errors';
import { recordAudit } from '../lib/audit';
import { authenticate } from '../middleware/auth';

export const authRouter = Router();

const credentials = z.object({
  email: z.string().email('Enter a valid work email'),
  password: z.string().min(1, 'Enter your password'),
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const { email, password } = credentials.parse(req.body);
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: { role: true, section: true },
    });

    if (!user || !user.isActive || !(await bcrypt.compare(password, user.passwordHash))) {
      await recordAudit({ action: 'auth.login_failed', entityType: 'User', metadata: { email } });
      throw unauthorized('That email and password do not match');
    }

    const token = signToken({
      sub: user.id,
      email: user.email,
      role: user.role.name,
      sectionId: user.sectionId,
    });

    await recordAudit({ actorId: user.id, action: 'auth.login', entityType: 'User', entityId: user.id, ip: req.ip });

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        byline: user.byline,
        role: user.role.name,
        roleLabel: user.role.label,
        section: user.section ? { id: user.section.id, name: user.section.name } : null,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', authenticate, async (req, res, next) => {
  try {
    await prisma.storyLock.deleteMany({ where: { heldById: req.user!.sub } });
    await recordAudit({ actorId: req.user!.sub, action: 'auth.logout', entityType: 'User', entityId: req.user!.sub });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', authenticate, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.sub },
      include: { role: true, section: true },
    });
    if (!user) throw unauthorized();
    res.json({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      byline: user.byline,
      role: user.role.name,
      roleLabel: user.role.label,
      section: user.section ? { id: user.section.id, name: user.section.name } : null,
    });
  } catch (err) {
    next(err);
  }
});

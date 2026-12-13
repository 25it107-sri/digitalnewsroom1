import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { recordAudit } from '../lib/audit';
import { assertMediaUsable } from '../services/workflow';
import { invalidatePublicCache } from '../lib/public-cache';

export const mediaRouter = Router();
mediaRouter.use(authenticate);

const uploadDir = process.env.UPLOAD_DIR || './uploads';
fs.mkdirSync(uploadDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (_req, file, cb) =>
      cb(null, `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, '_')}`),
  }),
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) =>
    cb(null, ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.mimetype)),
});

mediaRouter.get('/', async (req, res, next) => {
  try {
    const { search, usable } = req.query as Record<string, string>;
    const assets = await prisma.mediaAsset.findMany({
      where: search
        ? {
            OR: [
              { filename: { contains: search, mode: 'insensitive' } },
              { caption: { contains: search, mode: 'insensitive' } },
              { credit: { contains: search, mode: 'insensitive' } },
            ],
          }
        : undefined,
      include: { usageRight: true, uploadedBy: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' },
    });

    const now = new Date();
    const decorated = assets.map((a) => ({
      ...a,
      rightsExpired: !!a.usageRight?.expiresAt && a.usageRight.expiresAt < now,
    }));
    res.json(usable === 'true' ? decorated.filter((a) => !a.rightsExpired) : decorated);
  } catch (err) {
    next(err);
  }
});

const rightsInput = z.object({
  caption: z.string().optional(),
  credit: z.string().optional(),
  licence: z.string().default('Editorial use'),
  licensor: z.string().optional(),
  territory: z.string().optional(),
  expiresAt: z.coerce.date().nullable().optional(),
  notes: z.string().optional(),
});

mediaRouter.post('/', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Choose a JPEG, PNG, WebP or GIF to upload' });
    const meta = rightsInput.parse(req.body);

    const asset = await prisma.mediaAsset.create({
      data: {
        filename: req.file.originalname,
        url: `/uploads/${path.basename(req.file.path)}`,
        mimeType: req.file.mimetype,
        caption: meta.caption,
        credit: meta.credit,
        uploadedById: req.user!.sub,
        usageRight: {
          create: {
            licence: meta.licence,
            licensor: meta.licensor,
            territory: meta.territory,
            expiresAt: meta.expiresAt ?? null,
            notes: meta.notes,
          },
        },
      },
      include: { usageRight: true },
    });

    await recordAudit({ actorId: req.user!.sub, action: 'media.upload', entityType: 'MediaAsset', entityId: asset.id });
    res.status(201).json(asset);
  } catch (err) {
    next(err);
  }
});

mediaRouter.patch('/:id', async (req, res, next) => {
  try {
    const meta = rightsInput.partial().parse(req.body);
    const asset = await prisma.mediaAsset.update({
      where: { id: req.params.id },
      data: {
        caption: meta.caption,
        credit: meta.credit,
        usageRight: {
          upsert: {
            create: {
              licence: meta.licence ?? 'Editorial use',
              licensor: meta.licensor,
              territory: meta.territory,
              expiresAt: meta.expiresAt ?? null,
              notes: meta.notes,
            },
            update: {
              licence: meta.licence,
              licensor: meta.licensor,
              territory: meta.territory,
              expiresAt: meta.expiresAt,
              notes: meta.notes,
            },
          },
        },
      },
      include: { usageRight: true },
    });
    invalidatePublicCache();
    res.json(asset);
  } catch (err) {
    next(err);
  }
});

/** Attaching an asset runs the rights check first (rule 9). */
mediaRouter.post('/:id/attach/:storyId', async (req, res, next) => {
  try {
    await assertMediaUsable(req.params.id);
    const story = await prisma.story.update({
      where: { id: req.params.storyId },
      data: { media: { connect: { id: req.params.id } } },
      include: { media: true },
    });
    res.json(story);
  } catch (err) {
    next(err);
  }
});

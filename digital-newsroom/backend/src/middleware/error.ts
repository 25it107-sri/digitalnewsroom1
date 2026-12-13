import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../lib/errors';
import type { DbProblem } from '../lib/prisma';
import { ZodError } from 'zod';

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ error: 'No such endpoint' });
}

/**
 * Prisma failures that are really setup problems. Reported in plain language
 * with the command that fixes them, because these are what a developer meets
 * on a fresh checkout.
 */
const PRISMA_ERRORS: Record<string, { status: number; error: string }> = {
  P1000: { status: 503, error: 'The database rejected those credentials. Check DATABASE_URL in backend/.env.' },
  P1001: { status: 503, error: 'Cannot reach the database. Check that PostgreSQL is running and DATABASE_URL is correct.' },
  P1002: { status: 503, error: 'The database timed out. Check that PostgreSQL is running.' },
  P1003: { status: 503, error: 'That database does not exist. Create it, then run "npm run prisma:migrate".' },
  P2002: { status: 409, error: 'That value is already in use.' },
  P2003: { status: 409, error: 'A related record is missing, so that change was refused.' },
  P2021: { status: 503, error: 'The database tables are missing. Run "npm run prisma:migrate" in the backend folder.' },
  P2022: { status: 503, error: 'The database schema is out of date. Run "npm run prisma:migrate".' },
  P2025: { status: 404, error: 'That record no longer exists.' },
};

function prismaCode(err: unknown): string | null {
  const e = err as { name?: string; code?: unknown };
  if (typeof e?.code !== 'string') return null;
  const looksPrisma = typeof e.name === 'string' && e.name.startsWith('Prisma');
  return looksPrisma || /^P\d{4}$/.test(e.code) ? e.code : null;
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Some fields need attention',
      fields: err.flatten().fieldErrors,
    });
  }

  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, code: err.code });
  }

  // Raised by the stand-in client when Prisma could not be constructed.
  const problem = (err as { dbProblem?: DbProblem }).dbProblem;
  if (problem) {
    console.error(`[db] ${problem.message} ${problem.hint}`);
    return res.status(503).json({ error: `${problem.message} ${problem.hint}`, code: problem.code });
  }

  const code = prismaCode(err);
  if (code && PRISMA_ERRORS[code]) {
    const mapped = PRISMA_ERRORS[code];
    console.error(`[db] Prisma ${code}: ${mapped.error}`);
    return res.status(mapped.status).json({ error: mapped.error, code });
  }

  console.error(err);
  res.status(500).json({ error: 'Something went wrong on our side', code: 'INTERNAL' });
}

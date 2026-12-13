import type { NextFunction, Request, Response } from 'express';
import type { RoleName } from '@prisma/client';
import { verifyToken, type TokenPayload } from '../lib/jwt';
import { forbidden, unauthorized } from '../lib/errors';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: TokenPayload;
    }
  }
}

/** Rejects anything without a valid, unexpired bearer token. */
export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next(unauthorized());
  try {
    req.user = verifyToken(header.slice(7));
    next();
  } catch (err: any) {
    if (err?.name === 'TokenExpiredError') {
      return next(unauthorized('Your session has expired. Sign in again.'));
    }
    next(unauthorized('That session is not valid.'));
  }
}

/** Role gate. Authorisation is enforced here, never in the browser. */
export function requireRole(...roles: RoleName[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden());
    next();
  };
}

export const EDITORIAL_LEADS: RoleName[] = ['SECTION_EDITOR', 'EDITOR_IN_CHIEF'];

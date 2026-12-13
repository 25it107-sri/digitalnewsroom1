import jwt from 'jsonwebtoken';
import type { SignOptions } from 'jsonwebtoken';
import type { RoleName } from '@prisma/client';

export interface TokenPayload {
  sub: string;
  email: string;
  role: RoleName;
  sectionId: string | null;
}

const secret = () => process.env.JWT_SECRET || 'dev-secret-change-me';

export function signToken(payload: TokenPayload): string {
  const expiresIn = process.env.JWT_EXPIRES_IN || '8h';
  return jwt.sign(payload, secret(), { expiresIn: expiresIn as SignOptions['expiresIn'] });
}

export function verifyToken(token: string): TokenPayload {
  return jwt.verify(token, secret()) as TokenPayload;
}

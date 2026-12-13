import { PrismaClient } from '@prisma/client';

export interface DbProblem {
  code: string;
  message: string;
  hint: string;
}

let client: PrismaClient | null = null;
let problem: DbProblem | null = null;

/**
 * Constructing PrismaClient throws when the client has not been generated.
 * At module scope that kills the whole API process before it ever listens,
 * which leaves the dev proxy answering requests with a bare 500. Capture the
 * failure instead so the server can start and report it properly.
 */
function build(): PrismaClient | null {
  if (!process.env.DATABASE_URL) {
    problem = {
      code: 'DATABASE_URL_MISSING',
      message: 'DATABASE_URL is not set.',
      hint: 'Copy backend/.env.example to backend/.env and point DATABASE_URL at your PostgreSQL database.',
    };
    return null;
  }

  try {
    return new PrismaClient({
      log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
  } catch (err) {
    const first = (err instanceof Error ? err.message : String(err)).split('\n')[0];
    problem = /did not initialize/i.test(first)
      ? {
          code: 'PRISMA_CLIENT_NOT_GENERATED',
          message: 'The Prisma client has not been generated.',
          hint: 'Run "npm run prisma:generate" in the backend folder, then start the server again.',
        }
      : {
          code: 'PRISMA_INIT_FAILED',
          message: first,
          hint: 'Check DATABASE_URL in backend/.env, then run "npm run prisma:generate".',
        };
    return null;
  }
}

client = build();

export const dbProblem = (): DbProblem | null => problem;
export const setDbProblem = (next: DbProblem | null) => {
  problem = next;
};

/**
 * Stands in for the client when it could not be built. Touching it raises a
 * catchable error carrying the remediation, which the error middleware turns
 * into a readable 503 rather than an opaque crash.
 */
const unavailable = new Proxy(
  {},
  {
    get() {
      const p = problem ?? {
        code: 'DATABASE_UNAVAILABLE',
        message: 'The database is not available.',
        hint: 'Check that PostgreSQL is running and DATABASE_URL is correct.',
      };
      const err = new Error(`${p.message} ${p.hint}`) as Error & { dbProblem: DbProblem };
      err.dbProblem = p;
      throw err;
    },
  },
) as PrismaClient;

export const prisma: PrismaClient = client ?? unavailable;
export const prismaReady = () => client !== null;

import { dbProblem, prisma, prismaReady, setDbProblem, type DbProblem } from './prisma';

/**
 * Checks, in order, the things that actually go wrong on a fresh checkout:
 * the client being generated, the database being reachable, the migrations
 * having run, and the seed having been loaded. Returns the first blocking
 * problem, or null when the API is ready to serve.
 */
export async function preflight(): Promise<DbProblem | null> {
  if (!prismaReady()) return dbProblem();

  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (err) {
    const e = err as { code?: string; message?: string };
    const problem: DbProblem =
      e.code === 'P1003'
        ? {
            code: 'DATABASE_MISSING',
            message: 'The database named in DATABASE_URL does not exist.',
            hint: 'Run "createdb newsroom" (or "docker compose up -d db"), then "npm run prisma:migrate".',
          }
        : {
            code: 'DATABASE_UNREACHABLE',
            message: 'Cannot reach the database.',
            hint: 'Start PostgreSQL ("docker compose up -d db") and check DATABASE_URL in backend/.env.',
          };
    setDbProblem(problem);
    return problem;
  }

  try {
    const roles = await prisma.role.count();
    if (roles === 0) {
      console.warn('[preflight] No roles found. Run "npm run seed" to load the demo newsroom.');
    }
  } catch (err) {
    const e = err as { code?: string };
    const problem: DbProblem =
      e.code === 'P2021' || e.code === 'P2022'
        ? {
            code: 'MIGRATIONS_PENDING',
            message: 'The database tables are missing.',
            hint: 'Run "npm run prisma:migrate" in the backend folder, then "npm run seed".',
          }
        : {
            code: 'DATABASE_QUERY_FAILED',
            message: 'The database rejected the startup query.',
            hint: 'Run "npm run prisma:migrate" in the backend folder.',
          };
    setDbProblem(problem);
    return problem;
  }

  setDbProblem(null);
  return null;
}

export function reportPreflight(problem: DbProblem | null, port: number) {
  if (!problem) {
    console.log(`[api] newsroom backend listening on http://localhost:${port}`);
    console.log('[api] database ready');
    return;
  }

  console.error('');
  console.error('  The API started, but the database is not usable yet.');
  console.error('');
  console.error(`  ${problem.message}`);
  console.error(`  ${problem.hint}`);
  console.error('');
  console.error(`  Requests to /api will answer 503 with this message until it is fixed.`);
  console.error(`  Re-run the check at any time with: npm run doctor`);
  console.error('');
}

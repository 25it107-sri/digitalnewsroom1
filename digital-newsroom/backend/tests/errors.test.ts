import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { errorHandler } from '../src/middleware/error';
import { badRequest, conflict, forbidden } from '../src/lib/errors';

/** Minimal Express response double that records what was sent. */
function fakeRes() {
  const out: { status: number; body: any } = { status: 0, body: null };
  const res: any = {
    status(code: number) {
      out.status = code;
      return res;
    },
    json(body: any) {
      out.body = body;
      return res;
    },
  };
  return { res, out };
}

const run = (err: unknown) => {
  const { res, out } = fakeRes();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  errorHandler(err, {} as any, res, () => {});
  vi.restoreAllMocks();
  return out;
};

describe('error handler', () => {
  it('always answers with JSON, whatever the failure', () => {
    for (const err of [new Error('boom'), badRequest('nope'), { code: 'P2021', name: 'PrismaClientKnownRequestError' }]) {
      expect(run(err).body).toBeTypeOf('object');
      expect(run(err).body.error).toBeTypeOf('string');
    }
  });

  it('keeps the status and message of a deliberate HTTP error', () => {
    expect(run(forbidden('Your role cannot do that'))).toEqual({
      status: 403,
      body: { error: 'Your role cannot do that', code: undefined },
    });
    expect(run(conflict('Locked', 'STORY_LOCKED')).body.code).toBe('STORY_LOCKED');
  });

  it('reports validation failures field by field', () => {
    const schema = z.object({ email: z.string().email('Enter a valid work email') });
    let caught: unknown;
    try {
      schema.parse({ email: 'nope' });
    } catch (e) {
      caught = e;
    }
    const out = run(caught);
    expect(out.status).toBe(400);
    expect(out.body.fields.email).toContain('Enter a valid work email');
  });

  it('turns a missing-tables error into setup instructions, not a 500', () => {
    const out = run({ name: 'PrismaClientKnownRequestError', code: 'P2021' });
    expect(out.status).toBe(503);
    expect(out.body.error).toMatch(/prisma:migrate/);
  });

  it('turns an unreachable database into a 503 naming PostgreSQL', () => {
    const out = run({ name: 'PrismaClientInitializationError', code: 'P1001' });
    expect(out.status).toBe(503);
    expect(out.body.error).toMatch(/PostgreSQL/);
  });

  it('carries the remediation when the client was never generated', () => {
    const err = Object.assign(new Error('unused'), {
      dbProblem: {
        code: 'PRISMA_CLIENT_NOT_GENERATED',
        message: 'The Prisma client has not been generated.',
        hint: 'Run "npm run prisma:generate" in the backend folder, then start the server again.',
      },
    });
    const out = run(err);
    expect(out.status).toBe(503);
    expect(out.body.code).toBe('PRISMA_CLIENT_NOT_GENERATED');
    expect(out.body.error).toMatch(/prisma:generate/);
  });

  it('maps a unique-constraint clash to 409, not 500', () => {
    expect(run({ name: 'PrismaClientKnownRequestError', code: 'P2002' }).status).toBe(409);
  });

  it('does not leak internals on an unexpected failure', () => {
    const out = run(new Error('connection string contains a password'));
    expect(out.status).toBe(500);
    expect(out.body.error).toBe('Something went wrong on our side');
  });
});

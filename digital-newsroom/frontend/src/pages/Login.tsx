import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { HOME_FOR, useAuth } from '../lib/auth';
import { ErrorNote } from '../components/ui';

const DEMO = [
  ['reporter@newsroom.test', 'Reporter'],
  ['subeditor@newsroom.test', 'Sub-editor'],
  ['sectioneditor@newsroom.test', 'Section editor'],
  ['legal@newsroom.test', 'Legal reviewer'],
  ['eic@newsroom.test', 'Editor-in-chief'],
  ['admin@newsroom.test', 'Administrator'],
];

export default function Login() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('Newsroom@2026');
  const [error, setError] = useState(params.get('expired') ? 'Your session expired. Sign in again.' : '');
  const [setupCode, setSetupCode] = useState('');
  const [busy, setBusy] = useState(false);

  // Problems the developer has to fix outside the browser, not bad credentials.
  const SETUP_CODES = [
    'API_UNREACHABLE',
    'DATABASE_URL_MISSING',
    'PRISMA_CLIENT_NOT_GENERATED',
    'PRISMA_INIT_FAILED',
    'DATABASE_UNREACHABLE',
    'DATABASE_MISSING',
    'MIGRATIONS_PENDING',
    'DATABASE_QUERY_FAILED',
  ];

  async function submit() {
    setBusy(true);
    setError('');
    setSetupCode('');
    try {
      const user = await signIn(email, password);
      navigate(HOME_FOR[user.role] ?? '/dashboard');
    } catch (err: any) {
      setError(err.message ?? 'Sign-in failed');
      if (SETUP_CODES.includes(err.code)) setSetupCode(err.code);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen md:grid-cols-[1.1fr_1fr]">
      <div className="hidden flex-col justify-between bg-navy px-10 py-12 text-white md:flex">
        <p className="font-display text-xl font-bold">Newsroom</p>
        <div>
          <p className="max-w-md font-display text-4xl font-bold leading-tight">
            Every story, from the moment it is commissioned to the moment it is corrected.
          </p>
          <p className="mt-5 max-w-md text-sm text-slate-300">
            Assignments, sub-editing, legal clearance, scheduling and the audit trail behind all of it.
          </p>
        </div>
        <p className="text-xs text-navy-400">UC-11 Digital Newsroom Editorial Workflow &amp; Publishing Platform</p>
      </div>

      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <h1 className="font-display text-2xl font-bold">Sign in</h1>
          <p className="mt-1 text-sm text-slate-600">Use your newsroom account.</p>

          <div className="mt-6">
            {error && <ErrorNote message={error} onDismiss={() => setError('')} />}

            {setupCode && (
              <div className="mb-4 rounded-md border border-rule bg-slate-50 p-3">
                <p className="text-sm font-medium">Finish setting up the backend</p>
                <p className="mt-1 text-xs text-slate-600">Run this in the project's backend folder:</p>
                <pre className="mt-2 overflow-x-auto rounded bg-white p-2 text-xs text-ink">
                  npm run setup{'\n'}npm run dev
                </pre>
                <p className="mt-2 text-xs text-slate-600">
                  To see which step is failing, run <span className="font-medium">npm run doctor</span>.
                </p>
              </div>
            )}

            <label className="label" htmlFor="email">
              Work email
            </label>
            <input
              id="email"
              className="input"
              type="email"
              value={email}
              autoComplete="username"
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
            />

            <label className="label mt-4" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              className="input"
              type="password"
              value={password}
              autoComplete="current-password"
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
            />

            <button className="btn-primary mt-6 w-full justify-center" onClick={submit} disabled={busy || !email}>
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </div>

          <div className="mt-8 border-t border-rule pt-5">
            <p className="text-xs text-slate-500">Demo accounts, password Newsroom@2026</p>
            <ul className="mt-2 space-y-1">
              {DEMO.map(([addr, role]) => (
                <li key={addr}>
                  <button
                    className="text-left text-sm text-navy-600 hover:underline"
                    onClick={() => setEmail(addr)}
                  >
                    {role} — {addr}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

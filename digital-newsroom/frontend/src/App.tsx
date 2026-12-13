import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import Layout from './components/Layout';
import { Spinner } from './components/ui';
import type { Role } from './lib/types';

const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Planning = lazy(() => import('./pages/Planning'));
const Assignments = lazy(() => import('./pages/Assignments'));
const Queue = lazy(() => import('./pages/Queue'));
const StoryEditor = lazy(() => import('./pages/StoryEditor'));
const VersionHistory = lazy(() => import('./pages/VersionHistory'));
const BreakingNews = lazy(() => import('./pages/BreakingNews'));
const Scheduled = lazy(() => import('./pages/Scheduled'));
const MediaLibrary = lazy(() => import('./pages/MediaLibrary'));
const Corrections = lazy(() => import('./pages/Corrections'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Users = lazy(() => import('./pages/Users'));
const Sections = lazy(() => import('./pages/Sections'));
const Settings = lazy(() => import('./pages/Settings'));

/** Routes are gated here for navigation; the API refuses anything a role may not do. */
function Protected({ roles, children }: { roles?: Role[]; children: JSX.Element }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner label="Checking your session" />;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="py-20 text-center">
        <h1 className="font-display text-2xl font-bold">That page is not open to your role</h1>
        <p className="mt-2 text-sm text-slate-600">
          Ask an administrator if you need access to it.
        </p>
      </div>
    );
  }
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />

        <Route
          element={
            <Protected>
              <Layout />
            </Protected>
          }
        >
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route
            path="/planning"
            element={
              <Protected roles={['SECTION_EDITOR', 'EDITOR_IN_CHIEF', 'ADMINISTRATOR']}>
                <Planning />
              </Protected>
            }
          />
          <Route path="/assignments" element={<Assignments />} />
          <Route path="/my-stories" element={<Queue kind="mine" />} />
          <Route path="/stories/:id" element={<StoryEditor />} />
          <Route path="/stories/:id/versions" element={<VersionHistory />} />

          <Route
            path="/queue/sub-editing"
            element={
              <Protected roles={['SUB_EDITOR', 'SECTION_EDITOR', 'EDITOR_IN_CHIEF', 'ADMINISTRATOR']}>
                <Queue kind="subedit" />
              </Protected>
            }
          />
          <Route
            path="/queue/section-review"
            element={
              <Protected roles={['SECTION_EDITOR', 'EDITOR_IN_CHIEF', 'ADMINISTRATOR']}>
                <Queue kind="section" />
              </Protected>
            }
          />
          <Route
            path="/queue/legal"
            element={
              <Protected roles={['LEGAL_REVIEWER', 'SECTION_EDITOR', 'EDITOR_IN_CHIEF', 'ADMINISTRATOR']}>
                <Queue kind="legal" />
              </Protected>
            }
          />
          <Route
            path="/queue/final-approval"
            element={
              <Protected roles={['EDITOR_IN_CHIEF', 'SECTION_EDITOR', 'ADMINISTRATOR']}>
                <Queue kind="final" />
              </Protected>
            }
          />

          <Route path="/breaking" element={<BreakingNews />} />
          <Route path="/scheduled" element={<Scheduled />} />
          <Route path="/media" element={<MediaLibrary />} />
          <Route path="/corrections" element={<Corrections />} />
          <Route path="/analytics" element={<Analytics />} />

          <Route
            path="/users"
            element={
              <Protected roles={['ADMINISTRATOR', 'EDITOR_IN_CHIEF']}>
                <Users />
              </Protected>
            }
          />
          <Route
            path="/sections"
            element={
              <Protected roles={['ADMINISTRATOR', 'SECTION_EDITOR', 'EDITOR_IN_CHIEF']}>
                <Sections />
              </Protected>
            }
          />
          <Route path="/settings" element={<Settings />} />
        </Route>

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AuthProvider>
  );
}

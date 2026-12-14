import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarClock,
  ClipboardList,
  FileEdit,
  Gavel,
  Images,
  LayoutDashboard,
  LogOut,
  Newspaper,
  PencilRuler,
  Radio,
  ScrollText,
  Settings,
  ShieldCheck,
  SquareStack,
  Users,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import type { Role } from '../lib/types';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles?: Role[];
}

const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: 'Newsroom',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/planning', label: 'Story planning', icon: SquareStack, roles: ['SECTION_EDITOR', 'EDITOR_IN_CHIEF', 'ADMINISTRATOR'] },
      { to: '/assignments', label: 'Assignments', icon: ClipboardList },
      { to: '/my-stories', label: 'My stories', icon: FileEdit },
      { to: '/breaking', label: 'Breaking news', icon: Radio },
    ],
  },
  {
    group: 'Queues',
    items: [
      { to: '/queue/sub-editing', label: 'Sub-editing', icon: PencilRuler, roles: ['SUB_EDITOR', 'SECTION_EDITOR', 'EDITOR_IN_CHIEF', 'ADMINISTRATOR'] },
      { to: '/queue/section-review', label: 'Section review', icon: Newspaper, roles: ['SECTION_EDITOR', 'EDITOR_IN_CHIEF', 'ADMINISTRATOR'] },
      { to: '/queue/legal', label: 'Legal review', icon: Gavel, roles: ['LEGAL_REVIEWER', 'SECTION_EDITOR', 'EDITOR_IN_CHIEF', 'ADMINISTRATOR'] },
      { to: '/queue/final-approval', label: 'Final approval', icon: ShieldCheck, roles: ['EDITOR_IN_CHIEF', 'SECTION_EDITOR', 'ADMINISTRATOR'] },
    ],
  },
  {
    group: 'Publishing',
    items: [
      { to: '/scheduled', label: 'Scheduled', icon: CalendarClock },
      { to: '/media', label: 'Media library', icon: Images },
      { to: '/corrections', label: 'Corrections', icon: ScrollText },
      { to: '/analytics', label: 'Analytics', icon: LayoutDashboard },
    ],
  },
  {
    group: 'Administration',
    items: [
      { to: '/users', label: 'Users', icon: Users, roles: ['ADMINISTRATOR', 'EDITOR_IN_CHIEF'] },
      { to: '/sections', label: 'Sections', icon: Newspaper, roles: ['ADMINISTRATOR', 'SECTION_EDITOR', 'EDITOR_IN_CHIEF'] },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export default function Layout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);

  // Light polling stands in for a socket; the payload is tiny.
  useEffect(() => {
    const load = () =>
      api
        .get<{ read: boolean }[]>('/notifications')
        .then((n) => setUnread(n.filter((x) => !x.read).length))
        .catch(() => undefined);
    load();
    const id = setInterval(load, 20000);
    return () => clearInterval(id);
  }, []);

  if (!user) return null;

  const visible = NAV.map((g) => ({
    ...g,
    items: g.items.filter((i) => !i.roles || i.roles.includes(user.role)),
  })).filter((g) => g.items.length);

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-60 shrink-0 flex-col bg-navy text-slate-300 md:flex">
        <div className="border-b border-navy-700 px-5 py-5">
          <p className="font-display text-lg font-bold leading-tight text-white">Newsroom</p>
          <p className="mt-0.5 text-xs text-navy-400">Editorial workflow</p>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          {visible.map((group) => (
            <div key={group.group} className="mb-5">
              <p className="px-2 pb-2 text-xs font-medium text-navy-400">{group.group}</p>
              <ul className="space-y-0.5">
                {group.items.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors ${
                          isActive ? 'bg-navy-700 text-white' : 'hover:bg-navy-800 hover:text-white'
                        }`
                      }
                    >
                      <item.icon className="h-4 w-4 shrink-0" aria-hidden />
                      {item.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-navy-700 px-4 py-4">
          <p className="text-sm font-medium text-white">{user.fullName}</p>
          <p className="text-xs text-navy-400">
            {user.roleLabel}
            {user.section ? ` · ${user.section.name}` : ''}
          </p>
          <button
            onClick={async () => {
              await signOut();
              navigate('/login');
            }}
            className="mt-3 flex items-center gap-2 text-xs text-navy-400 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-rule px-6 py-3 md:justify-end">
          <p className="font-display text-base font-bold md:hidden">Newsroom</p>
          <div className="flex items-center gap-5">
            <a href="https://digitalnewsroom1-reader.vercel.app" className="text-sm font-medium text-slate-600 hover:text-navy">
              Public site
            </a>
            <NavLink to="/dashboard" className="relative inline-flex items-center gap-2 text-sm text-slate-600">
              <Bell className="h-4 w-4" aria-hidden />
              {unread > 0 && (
                <span className="rounded-full bg-breaking px-1.5 py-0.5 text-[11px] font-semibold text-white">
                  {unread}
                </span>
              )}
              <span className="sr-only">{unread} unread notifications</span>
            </NavLink>
          </div>
        </header>
        <main className="flex-1 px-6 py-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

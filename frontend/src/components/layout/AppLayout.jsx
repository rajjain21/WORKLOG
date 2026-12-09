import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Briefcase,
  CalendarCheck,
  CalendarOff,
  CheckSquare,
  ChevronDown,
  ClipboardCheck,
  Command,
  FileBarChart2,
  FileText,
  FolderKanban,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Search,
  Settings,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import NotificationDropdown from '../common/NotificationDropdown';
import StatusBadge from '../common/StatusBadge';
import { WorklogEmblem } from '../common/WorklogMark';
import { labelize } from '../../utils/format';

const NAV_BY_ROLE = {
  admin: [
    { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard, desc: 'Company-wide analytics & overview' },
    { to: '/admin/users', label: 'Users', icon: Users, desc: 'Manage interns & supervisors' },
    { to: '/admin/internships', label: 'Internships', icon: GraduationCap, desc: 'Cohort records & pairings' },
    { to: '/admin/projects', label: 'Projects', icon: FolderKanban, desc: 'Active projects & team members' },
    { to: '/admin/tasks', label: 'Tasks', icon: CheckSquare, desc: 'All assigned deliverables' },
    { to: '/admin/attendance', label: 'Attendance', icon: CalendarCheck, desc: 'Company attendance records' },
    { to: '/admin/leave', label: 'Leave Requests', icon: CalendarOff, desc: 'Company leave approvals' },
    { to: '/admin/reports', label: 'Reports', icon: FileBarChart2, desc: 'Export verified PDF reports' },
  ],
  supervisor: [
    { to: '/supervisor/dashboard', label: 'Dashboard', icon: LayoutDashboard, desc: 'Team velocity & pending reviews' },
    { to: '/supervisor/interns', label: 'My Interns', icon: Users, desc: 'Assigned internship cohort' },
    { to: '/supervisor/projects', label: 'Projects', icon: FolderKanban, desc: 'Assigned projects & progress' },
    { to: '/supervisor/tasks', label: 'Tasks', icon: CheckSquare, desc: 'Create & track intern tasks' },
    { to: '/supervisor/reviews', label: 'Worklog Reviews', icon: ClipboardCheck, desc: 'Approve or request revisions' },
    { to: '/supervisor/attendance', label: 'Attendance', icon: CalendarCheck, desc: 'Monitor intern check-ins' },
    { to: '/supervisor/leave', label: 'Leave Requests', icon: CalendarOff, desc: 'Approve or reject leave' },
    { to: '/supervisor/reports', label: 'Reports', icon: FileBarChart2, desc: 'Intern-wise PDF reports' },
  ],
  intern: [
    { to: '/intern/dashboard', label: 'Dashboard', icon: LayoutDashboard, desc: 'Personal metrics & deadlines' },
    { to: '/intern/projects', label: 'My Projects', icon: FolderKanban, desc: 'Projects you belong to' },
    { to: '/intern/tasks', label: 'My Tasks', icon: CheckSquare, desc: 'Update status & post comments' },
    { to: '/intern/worklogs', label: 'Daily Worklogs', icon: FileText, desc: 'Draft, attach & submit logs' },
    { to: '/intern/feedback', label: 'Feedback', icon: MessageSquareText, desc: 'Supervisor reviews & revisions' },
    { to: '/intern/attendance', label: 'Attendance', icon: CalendarCheck, desc: 'Mark daily check-in & calendar' },
    { to: '/intern/leave', label: 'Leave Requests', icon: CalendarOff, desc: 'Submit & track leave' },
    { to: '/intern/reports', label: 'Reports & Diary', icon: FileBarChart2, desc: 'Download weekly & diary PDFs' },
  ],
};

export default function AppLayout() {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const userMenuRef = useRef(null);
  const paletteInputRef = useRef(null);

  const location = useLocation();
  const navigate = useNavigate();

  const navItems = NAV_BY_ROLE[user?.role] || [];
  const pathSegments = location.pathname.split('/').filter(Boolean);

  const quickItems = useMemo(
    () => [
      ...navItems,
      ...(user?.role === 'admin'
        ? [{ to: '/admin/settings', label: 'Workspace Settings', icon: Settings, desc: 'Admin account & security' }]
        : []),
      { to: '/notifications', label: 'Notifications', icon: Bell, desc: 'View all alerts & updates' },
      { to: '/profile', label: 'Profile & Security', icon: UserCircle, desc: 'Edit profile & password' },
    ],
    [navItems, user?.role]
  );

  const filteredQuickItems = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    if (!q) return quickItems;
    return quickItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q)
    );
  }, [quickItems, paletteQuery]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setUserMenuOpen(false);
        setPaletteOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (paletteOpen) {
      setPaletteQuery('');
      setTimeout(() => paletteInputRef.current?.focus(), 20);
    }
  }, [paletteOpen]);

  useEffect(() => {
    const onOutside = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const handleLogout = async () => {
    setUserMenuOpen(false);
    setMobileOpen(false);
    await logout();
    navigate('/login');
  };

  const initials = (user?.full_name || 'WL')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  return (
    <div className="min-h-screen bg-[#101110] text-[#F4F7F4] flex flex-col">
      {/* Spacious Two-Tier Top Bar */}
      <header className="sticky top-0 z-30 bg-[#191C19]/95 backdrop-blur-xs border-b border-[#252A24]">
        {/* Tier 1: Brand + Quick Jump Search + User Controls */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex h-14 items-center justify-between gap-4">
            {/* Left: Brand */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-xl border border-[#252A24] bg-[#101110] p-2 text-[#9BA39A] hover:border-[#B5E853]/50 hover:text-[#F4F7F4] lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>

              <Link
                to={`/${user?.role || 'intern'}/dashboard`}
                className="flex items-center gap-3 group"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#B5E853] text-[#101110] shadow-xs transition-transform duration-200 group-hover:scale-105">
                  <WorklogEmblem className="h-5 w-5" color="#101110" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-extrabold tracking-tight text-[#F4F7F4]">
                      worklog
                    </span>
                    <span className="hidden sm:inline-block rounded-full bg-[#252A24] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#D9F99D]">
                      {user?.role}
                    </span>
                  </div>
                  <p className="hidden sm:block text-[11px] text-[#8F998E] leading-none mt-0.5">
                    Internship Operations Platform
                  </p>
                </div>
              </Link>
            </div>

            {/* Center: Interactive Quick-Jump Trigger */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden md:flex items-center justify-between gap-6 w-80 lg:w-96 rounded-xl border border-[#252A24] bg-[#101110] px-3.5 py-2 text-xs text-[#8F998E] hover:border-[#B5E853]/50 hover:text-[#D2D8D1] transition-colors"
            >
              <span className="flex items-center gap-2">
                <Search className="h-3.5 w-3.5 text-[#B5E853]" />
                <span>Quick jump to any module...</span>
              </span>
              <kbd className="inline-flex items-center gap-0.5 rounded-md border border-[#2F362E] bg-[#191C19] px-1.5 py-0.5 text-[10px] font-semibold text-[#9BA39A]">
                <Command className="h-2.5 w-2.5" />K
              </kbd>
            </button>

            {/* Right: Notification Bell + Interactive User Dropdown */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="md:hidden rounded-xl border border-[#252A24] bg-[#101110] p-2 text-[#9BA39A] hover:text-[#B5E853]"
                aria-label="Quick jump search"
              >
                <Search className="h-4 w-4" />
              </button>

              <NotificationDropdown />

              <div className="relative" ref={userMenuRef}>
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((v) => !v)}
                  aria-expanded={userMenuOpen}
                  aria-haspopup="menu"
                  className="flex items-center gap-2.5 rounded-xl border border-[#252A24] bg-[#101110] pl-2 pr-3 py-1.5 hover:border-[#B5E853]/50 transition-colors"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#B5E853] text-xs font-extrabold text-[#101110]">
                    {initials}
                  </span>
                  <div className="hidden sm:block text-left">
                    <p className="text-xs font-semibold text-[#F4F7F4] leading-tight max-w-[130px] truncate">
                      {user?.full_name}
                    </p>
                    <p className="text-[10px] text-[#8F998E] leading-tight truncate max-w-[130px]">
                      {user?.department || user?.email}
                    </p>
                  </div>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-[#9BA39A] transition-transform duration-200 ${
                      userMenuOpen ? 'rotate-180 text-[#B5E853]' : ''
                    }`}
                  />
                </button>

                {userMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-60 rounded-2xl border border-[#2F362E] bg-[#191C19] shadow-2xl overflow-hidden z-40"
                  >
                    <div className="border-b border-[#252A24] px-4 py-3 bg-[#141714]">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[#F4F7F4] truncate">
                          {user?.full_name}
                        </p>
                        <StatusBadge value={user?.role} />
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#8F998E] truncate">{user?.email}</p>
                    </div>

                    <div className="p-1.5 space-y-0.5">
                      <Link
                        to="/profile"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#D2D8D1] hover:bg-[#252A24] hover:text-[#B5E853]"
                      >
                        <UserCircle className="h-4 w-4" />
                        <span>Profile &amp; Security</span>
                      </Link>
                      {user?.role === 'admin' && (
                        <Link
                          to="/admin/settings"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#D2D8D1] hover:bg-[#252A24] hover:text-[#B5E853]"
                        >
                          <Settings className="h-4 w-4" />
                          <span>Workspace Settings</span>
                        </Link>
                      )}
                      <Link
                        to="/notifications"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#D2D8D1] hover:bg-[#252A24] hover:text-[#B5E853]"
                      >
                        <Bell className="h-4 w-4" />
                        <span>Notification Center</span>
                      </Link>
                    </div>

                    <div className="border-t border-[#252A24] p-1.5">
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-950/40"
                      >
                        <LogOut className="h-4 w-4" />
                        <span>Sign out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Tier 2: Full-Width Airy Horizontal Module Menu */}
        <div className="hidden lg:block border-t border-[#252A24] bg-[#141714]/90">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <nav
              aria-label="Primary navigation"
              className="flex items-center gap-1.5 py-2 overflow-x-auto"
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `group inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs whitespace-nowrap transition-all duration-150 ${
                        isActive
                          ? 'bg-[#B5E853] text-[#101110] font-bold shadow-xs'
                          : 'font-medium text-[#9BA39A] hover:bg-[#252A24] hover:text-[#F4F7F4]'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          className={`h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-110 ${
                            isActive ? 'text-[#101110]' : 'text-[#8F998E] group-hover:text-[#B5E853]'
                          }`}
                        />
                        <span>{item.label}</span>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </div>
        </div>
      </header>

      {/* Interactive Quick-Jump Command Palette Modal */}
      {paletteOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 pt-20 p-4 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Quick navigation"
            className="w-full max-w-lg rounded-2xl border border-[#2F362E] bg-[#191C19] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-3 border-b border-[#252A24] px-4 py-3">
              <Search className="h-4 w-4 text-[#B5E853] shrink-0" />
              <input
                ref={paletteInputRef}
                type="text"
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filteredQuickItems.length > 0) {
                    navigate(filteredQuickItems[0].to);
                    setPaletteOpen(false);
                  }
                }}
                placeholder="Type a page or workflow (e.g. Worklogs, Reports, Tasks)..."
                className="w-full bg-transparent text-sm text-[#F4F7F4] placeholder-[#6E776D] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setPaletteOpen(false)}
                className="rounded-lg p-1 text-[#8F998E] hover:bg-[#252A24] hover:text-[#F4F7F4]"
                aria-label="Close quick jump"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {filteredQuickItems.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#8F998E]">
                  No matching pages found.
                </p>
              ) : (
                filteredQuickItems.map((item) => {
                  const Icon = item.icon;
                  const isCurrent = location.pathname === item.to;
                  return (
                    <button
                      key={item.to}
                      type="button"
                      onClick={() => {
                        navigate(item.to);
                        setPaletteOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                        isCurrent
                          ? 'bg-[#B5E853]/15 text-[#D9F99D]'
                          : 'hover:bg-[#252A24] text-[#F4F7F4]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#101110] text-[#B5E853]">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{item.label}</p>
                          <p className="text-[11px] text-[#8F998E] truncate">{item.desc}</p>
                        </div>
                      </div>
                      {isCurrent && (
                        <span className="rounded-full bg-[#B5E853] px-2 py-0.5 text-[10px] font-bold text-[#101110]">
                          Active
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-72 max-w-xs flex-1 bg-[#191C19] border-r border-[#252A24] flex flex-col">
            <div className="flex h-16 items-center justify-between border-b border-[#252A24] px-5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#B5E853] text-[#101110]">
                  <Briefcase className="h-4 w-4 stroke-[2.5]" />
                </div>
                <span className="text-base font-bold text-[#F4F7F4]">Worklog</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1 text-[#9BA39A] hover:text-[#F4F7F4]"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all ${
                        isActive
                          ? 'bg-[#B5E853] text-[#101110] font-semibold'
                          : 'font-medium text-[#9BA39A] hover:bg-[#252A24] hover:text-[#F4F7F4]'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
              <div className="pt-4 mt-4 border-t border-[#252A24] space-y-1">
                <NavLink
                  to="/notifications"
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all ${
                      isActive
                        ? 'bg-[#B5E853] text-[#101110] font-semibold'
                        : 'font-medium text-[#9BA39A] hover:bg-[#252A24] hover:text-[#F4F7F4]'
                    }`
                  }
                >
                  <Bell className="h-4 w-4 shrink-0" />
                  <span>Notifications</span>
                </NavLink>
                <NavLink
                  to="/profile"
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all ${
                      isActive
                        ? 'bg-[#B5E853] text-[#101110] font-semibold'
                        : 'font-medium text-[#9BA39A] hover:bg-[#252A24] hover:text-[#F4F7F4]'
                    }`
                  }
                >
                  <UserCircle className="h-4 w-4 shrink-0" />
                  <span>Profile &amp; Security</span>
                </NavLink>
              </div>
            </nav>

            <div className="border-t border-[#252A24] p-4 bg-[#141714] flex items-center justify-between">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#F4F7F4]">{user?.full_name}</p>
                <p className="truncate text-xs text-[#9BA39A]">{user?.email}</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-xl p-2 text-[#9BA39A] hover:bg-[#252A24] hover:text-[#B5E853]"
                aria-label="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area directly below top navigation */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="mb-5 flex items-center gap-1.5 text-xs text-[#8F998E]">
          {pathSegments.map((seg, idx) => (
            <span key={seg + idx} className="flex items-center gap-1.5">
              {idx > 0 && <span className="text-[#3A4139]">/</span>}
              <span
                className={
                  idx === pathSegments.length - 1
                    ? 'font-semibold text-[#D9F99D]'
                    : 'capitalize'
                }
              >
                {labelize(seg)}
              </span>
            </span>
          ))}
        </div>
        <Outlet />
      </main>
    </div>
  );
}

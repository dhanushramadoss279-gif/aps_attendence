import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, ShieldCheck, HardHat, Users, Building2, ClipboardCheck, FileBarChart2, CalendarRange,
  Settings, Activity, History, UserRound, LogOut, Menu, X, CalendarDays, Clock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Logo from '../components/Logo';
import { ROLE_LABEL, TZ } from '../utils/format';
import dayjs from 'dayjs';

const NAV = {
  owner: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/admins', label: 'Admin Management', icon: ShieldCheck },
    { to: '/engineers', label: 'Site Engineer Management', icon: HardHat },
    { to: '/workers', label: 'Worker Management', icon: Users },
    { to: '/projects', label: 'Projects', icon: Building2 },
    { to: '/attendance', label: 'Attendance', icon: ClipboardCheck },
    { to: '/monitoring', label: 'Engineer Monitoring', icon: Activity },
    { to: '/reports', label: 'Reports', icon: FileBarChart2 },
    { to: '/monthly', label: 'Monthly History', icon: CalendarRange },
    { to: '/settings', label: 'Settings', icon: Settings },
  ],
  admin: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/engineers', label: 'Site Engineers', icon: HardHat },
    { to: '/workers', label: 'Workers', icon: Users },
    { to: '/projects', label: 'Projects', icon: Building2 },
    { to: '/attendance', label: 'Attendance', icon: ClipboardCheck },
    { to: '/monitoring', label: 'Engineer Monitoring', icon: Activity },
    { to: '/reports', label: 'Reports', icon: FileBarChart2 },
    { to: '/monthly', label: 'Monthly History', icon: CalendarRange },
    { to: '/settings', label: 'Settings', icon: Settings },
  ],
  engineer: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/my-workers', label: 'My Workers', icon: Users },
    { to: '/mark', label: 'Mark Attendance', icon: ClipboardCheck },
    { to: '/history', label: 'Attendance History', icon: History },
    { to: '/monthly', label: 'Monthly Reports', icon: CalendarRange },
    { to: '/reports', label: 'Export Reports', icon: FileBarChart2 },
    { to: '/profile', label: 'My Profile', icon: UserRound },
  ],
  worker: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/my-attendance', label: 'My Attendance', icon: CalendarDays },
    { to: '/monthly', label: 'Monthly History', icon: CalendarRange },
    { to: '/profile', label: 'My Profile', icon: UserRound },
  ],
};

function Clockline() {
  const [now, setNow] = useState(dayjs().tz(TZ));
  useEffect(() => {
    const t = setInterval(() => setNow(dayjs().tz(TZ)), 30000);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="flex items-center gap-1.5">
      <Clock className="h-3.5 w-3.5" /> {now.format('ddd, DD MMM YYYY · hh:mm A')} IST
    </span>
  );
}

export default function AppLayout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  const items = NAV[user.role] || [];
  const initials = user.name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();

  const sidebar = (
    <div className="flex h-full flex-col bg-navy-900 bg-blueprint bg-[size:28px_28px] text-white">
      <div className="flex items-center justify-between px-5 py-5">
        <Logo light />
        <button className="text-white/70 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
          <X className="h-5 w-5" />
        </button>
      </div>
      <p className="px-6 pb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-brand-300">Menu</p>
      <nav className="scrollbar-thin flex-1 space-y-1 overflow-y-auto px-3">
        {items.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                isActive ? 'bg-brand text-white shadow-[0_8px_20px_-8px_rgba(30,136,229,.9)]' : 'text-blue-100/80 hover:bg-white/10 hover:text-white'
              }`
            }
          >
            <Icon className="h-[18px] w-[18px]" />
            <span className="truncate">{label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="m-3 rounded-2xl bg-white/[0.07] p-3 ring-1 ring-white/10">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-sm font-bold text-navy-900">{initials}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate text-[11px] text-brand-300">
              {ROLE_LABEL[user.role]} · {user.employeeId}
            </p>
          </div>
          <button onClick={logout} className="rounded-full p-2 text-blue-100/80 hover:bg-white/10 hover:text-white" aria-label="Log out" title="Log out">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[280px] lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[280px] max-w-[85%]">{sidebar}</aside>
        </div>
      )}
      <div className="lg:pl-[280px]">
        {/* Thin info bar like the reference header strip */}
        <div className="hidden bg-navy-900 px-6 py-1.5 text-[11px] text-blue-100/80 sm:flex sm:items-center sm:justify-between lg:bg-white lg:text-ink-mute lg:border-b lg:border-line">
          <Clockline />
          <span className="font-medium">Precision in every record · Asia/Kolkata timezone</span>
        </div>
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line bg-white/90 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button className="rounded-full p-2 text-navy-900 hover:bg-brand-50 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </button>
            <div className="lg:hidden">
              <Logo compact />
            </div>
            <p className="hidden text-sm font-semibold text-navy-900 lg:block">
              Welcome back, <span className="text-brand">{user.name.split(' ')[0]}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand ring-1 ring-brand-100 sm:inline">{ROLE_LABEL[user.role]}</span>
            <NavLink to="/profile" className="grid h-9 w-9 place-items-center rounded-full bg-navy-900 text-xs font-bold text-white" title="My profile">
              {initials}
            </NavLink>
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

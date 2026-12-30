import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  SearchCheck,
  Moon,
  Shield,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import { Avatar } from '../common/ui';

const navClass = ({ isActive }) =>
  `rounded-full px-3 py-2 text-sm font-medium ${isActive ? 'bg-brand-50 text-brand-700' : 'text-stone-700 hover:bg-stone-100'}`;
export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [dark, setDark] = useState(() => localStorage.getItem('findit-theme') === 'dark');
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('findit-theme', dark ? 'dark' : 'light');
  }, [dark]);
  useEffect(() => {
    if (!user) {
      setUnread(0);
      return undefined;
    }
    let active = true;
    const loadUnread = () =>
      api
        .get('/notifications', { params: { page: 1, limit: 1 } })
        .then(({ data }) => {
          if (active) setUnread(data.data.unreadCount);
        })
        .catch(() => {});
    loadUnread();
    const timer = setInterval(loadUnread, 30000);
    window.addEventListener('findit:notifications-changed', loadUnread);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('findit:notifications-changed', loadUnread);
    };
  }, [user]);
  async function handleLogout() {
    setOpen(false);
    setUnread(0);
    await logout();
    navigate('/');
  }
  const links = (
    <>
      <NavLink className={navClass} to="/items" onClick={() => setOpen(false)}>
        Browse items
      </NavLink>
      <NavLink className={navClass} to="/how-it-works" onClick={() => setOpen(false)}>
        How it works
      </NavLink>
      <NavLink className={navClass} to="/about" onClick={() => setOpen(false)}>
        About
      </NavLink>
      {user && (
        <NavLink className={navClass} to="/dashboard" onClick={() => setOpen(false)}>
          <span className="inline-flex items-center gap-1">
            <LayoutDashboard size={16} />
            Dashboard
          </span>
        </NavLink>
      )}
      {user && (
        <NavLink className={navClass} to="/messages" onClick={() => setOpen(false)}>
          <span className="inline-flex items-center gap-1">
            <MessageCircle size={16} />
            Messages
          </span>
        </NavLink>
      )}
      {user && (
        <NavLink className={navClass} to="/notifications" onClick={() => setOpen(false)}>
          <span className="relative inline-flex items-center gap-1">
            <Bell size={16} />
            Notifications
            {unread > 0 && (
              <span className="rounded-full bg-red-600 px-1.5 text-xs text-white">{unread}</span>
            )}
          </span>
        </NavLink>
      )}
      {['admin', 'moderator'].includes(user?.role) && (
        <NavLink className={navClass} to="/admin" onClick={() => setOpen(false)}>
          <span className="inline-flex items-center gap-1">
            <Shield size={16} />
            Admin
          </span>
        </NavLink>
      )}
    </>
  );
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-stone-200 bg-cream/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to="/" className="flex items-center gap-2 text-xl font-bold">
            <span className="rounded-xl bg-brand-600 p-2 text-white">
              <SearchCheck size={22} />
            </span>
            FindIt
          </Link>
          <nav className="hidden items-center gap-1 lg:flex">{links}</nav>
          <div className="hidden items-center gap-3 lg:flex">
            {user ? (
              <>
                <Link className="btn-primary" to="/report?type=lost">
                  Report item
                </Link>
                <Link className="flex items-center gap-2 font-medium text-stone-700" to="/profile">
                  <Avatar user={user} size="h-9 w-9 text-xs" />
                  {user.name}
                </Link>
                <button className="btn-secondary" onClick={handleLogout}>
                  <LogOut size={16} />
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link className="btn-secondary" to="/login">
                  Login
                </Link>
                <Link className="btn-primary" to="/register">
                  Create account
                </Link>
              </>
            )}
          </div>
          <button
            className="rounded-xl border p-2"
            aria-label="Toggle dark mode"
            title={dark ? 'Light mode' : 'Dark mode'}
            onClick={() => setDark((v) => !v)}
          >
            {dark ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          <button
            className="rounded-xl border p-2 lg:hidden"
            aria-label="Toggle menu"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
        {open && (
          <div className="border-t px-4 py-4 lg:hidden">
            <nav className="flex flex-col items-start gap-1">{links}</nav>
            <div className="mt-4 flex flex-wrap gap-3">
              {user ? (
                <>
                  <Link
                    className="btn-primary"
                    to="/report?type=lost"
                    onClick={() => setOpen(false)}
                  >
                    Report item
                  </Link>
                  <Link className="btn-secondary" to="/profile" onClick={() => setOpen(false)}>
                    Profile
                  </Link>
                  <button className="btn-secondary" onClick={handleLogout}>
                    Logout
                  </button>
                </>
              ) : (
                <>
                  <Link className="btn-secondary" to="/login" onClick={() => setOpen(false)}>
                    Login
                  </Link>
                  <Link className="btn-primary" to="/register" onClick={() => setOpen(false)}>
                    Create account
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <Outlet />
      </main>
      <footer className="border-t bg-cream">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-3 px-4 py-6 text-sm text-stone-600 sm:px-6">
          <span>FindIt — report, match and recover belongings safely.</span>
          <span>Never share OTPs or pay a fee to recover an item.</span>
          <span>© {new Date().getFullYear()} FindIt. All rights reserved.</span>
        </div>
      </footer>
    </div>
  );
}

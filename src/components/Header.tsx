import { useState } from 'react';
import {
  BarChart3,
  Globe2,
  Layers,
  LogOut,
  Menu,
  Newspaper,
  Scale,
  Search,
  Send,
  Shield,
  Sliders,
  X,
} from 'lucide-react';
import type { AuthUser, ThemeType } from '../../shared/types';
import { GoogleSignInButton } from './GoogleSignInButton';

export type ViewId = 'feed' | 'silos' | 'sources' | 'swipe' | 'feeds' | 'pulse' | 'tips' | 'admin';

const NAV_ITEMS: { id: ViewId; label: string; icon: typeof Newspaper }[] = [
  { id: 'feed', label: 'Feed', icon: Newspaper },
  { id: 'silos', label: 'Silos', icon: Globe2 },
  { id: 'sources', label: 'Sources', icon: Scale },
  { id: 'swipe', label: 'Swipe', icon: Layers },
  { id: 'feeds', label: 'Custom', icon: Sliders },
  { id: 'pulse', label: 'Pulse', icon: BarChart3 },
  { id: 'tips', label: 'Submit Tip', icon: Send },
];

const THEME_LABELS: { id: ThemeType; label: string; hint: string }[] = [
  { id: 'millennial', label: 'Millennial', hint: 'Clean editorial' },
  { id: 'zoomer', label: 'Zoomer', hint: 'Dark high-contrast' },
  { id: 'boomer', label: 'Boomer', hint: 'Classic broadsheet' },
];

export function Header({
  activeView,
  onNavigate,
  theme,
  onThemeChange,
  searchQuery,
  onSearchChange,
  user,
  googleClientId,
  onGoogleCredential,
  onLogout,
}: {
  activeView: ViewId;
  onNavigate: (view: ViewId) => void;
  theme: ThemeType;
  onThemeChange: (t: ThemeType) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  user: AuthUser | null;
  googleClientId: string;
  onGoogleCredential: (credential: string) => void;
  onLogout: () => void;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header
      className="sticky top-0 z-40 border-b backdrop-blur-md"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--surface) 88%, transparent)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
        {/* Brand */}
        <button
          onClick={() => onNavigate('feed')}
          className="flex items-center gap-2.5 text-left group cursor-pointer"
        >
          <span
            className="flex h-8 w-8 items-center justify-center rounded-lg font-bold text-sm"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            GN
          </span>
          <div className="leading-tight">
            <div className="font-brand text-xs sm:text-sm font-bold tracking-wider">
              GLOBALNEWS
            </div>
            <div className="text-[10px] uppercase tracking-[0.16em]" style={{ color: 'var(--text-muted)' }}>
              Now &amp; Next
            </div>
          </div>
        </button>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                onClick={() => onNavigate(id)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                style={
                  active
                    ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }
                    : { color: 'var(--text-muted)' }
                }
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </nav>

        {/* Search + Theme Switcher */}
        <div className="flex items-center gap-2">
          <div
            className="hidden sm:flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}
          >
            <Search className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                onSearchChange(e.target.value);
                if (activeView !== 'feed' && e.target.value.trim()) {
                  onNavigate('feed');
                }
              }}
              placeholder="Search stories..."
              className="w-32 md:w-44 bg-transparent text-xs outline-none"
              style={{ color: 'var(--text)' }}
            />
          </div>

          {/* Generational Theme Pill */}
          <div
            className="hidden md:flex items-center rounded-lg border p-0.5 text-[11px] font-medium"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-muted)' }}
            title="Switch Generational Theme"
          >
            {THEME_LABELS.map((t) => (
              <button
                key={t.id}
                onClick={() => onThemeChange(t.id)}
                title={t.hint}
                className="px-2 py-1 rounded-md transition-colors cursor-pointer"
                style={
                  theme === t.id
                    ? { backgroundColor: 'var(--surface)', color: 'var(--text)', boxShadow: '0 1px 2px rgba(0,0,0,0.08)' }
                    : { color: 'var(--text-muted)' }
                }
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* User Auth */}
          <div className="hidden sm:flex items-center gap-1.5">
            {user ? (
              <>
                {user.isAdmin && (
                  <button
                    onClick={() => onNavigate('admin')}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                    style={
                      activeView === 'admin'
                        ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }
                        : { backgroundColor: 'var(--surface-muted)', color: 'var(--text)' }
                    }
                    title="Open Newsroom Admin"
                  >
                    <Shield className="h-3.5 w-3.5" /> Newsroom
                  </button>
                )}
                <div
                  className="inline-flex items-center gap-1.5 rounded-full border pl-1 pr-2.5 py-0.5 text-xs"
                  style={{ borderColor: 'var(--border)' }}
                  title={user.email}
                >
                  {user.picture ? (
                    <img src={user.picture} alt="" className="h-5 w-5 rounded-full" referrerPolicy="no-referrer" />
                  ) : (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full gn-muted text-[10px] font-bold">
                      {user.name.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="max-w-[90px] truncate font-medium">{user.name.split(' ')[0]}</span>
                </div>
                <button
                  onClick={onLogout}
                  className="p-1.5 rounded-lg border hover:opacity-75 cursor-pointer"
                  style={{ borderColor: 'var(--border)' }}
                  title="Sign out"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <GoogleSignInButton
                clientId={googleClientId}
                onCredential={onGoogleCredential}
                size="small"
                text="signin"
              />
            )}
          </div>

          <button
            onClick={() => setMobileOpen((v) => !v)}
            className="lg:hidden p-2 rounded-lg border cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="lg:hidden border-t px-4 py-3 space-y-3"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <div
            className="flex sm:hidden items-center gap-1.5 rounded-lg border px-2.5 py-2"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}
          >
            <Search className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                onSearchChange(e.target.value);
                if (activeView !== 'feed' && e.target.value.trim()) onNavigate('feed');
              }}
              placeholder="Search global news..."
              className="w-full bg-transparent text-sm outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeView === id;
              return (
                <button
                  key={id}
                  onClick={() => {
                    onNavigate(id);
                    setMobileOpen(false);
                  }}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-lg border"
                  style={
                    active
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)', borderColor: 'transparent' }
                      : { borderColor: 'var(--border)', color: 'var(--text)' }
                  }
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              Theme
            </span>
            <div className="flex gap-1">
              {THEME_LABELS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => onThemeChange(t.id)}
                  className="px-2.5 py-1 text-xs rounded-md border"
                  style={
                    theme === t.id
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)', borderColor: 'transparent' }
                      : { borderColor: 'var(--border)', color: 'var(--text-muted)' }
                  }
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
            {user ? (
              <div className="flex items-center justify-between w-full gap-2">
                <div className="flex items-center gap-2 min-w-0 text-xs">
                  {user.picture && (
                    <img src={user.picture} alt="" className="h-6 w-6 rounded-full" referrerPolicy="no-referrer" />
                  )}
                  <span className="truncate font-medium">{user.email}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {user.isAdmin && (
                    <button
                      onClick={() => {
                        onNavigate('admin');
                        setMobileOpen(false);
                      }}
                      className="gn-accent-btn px-2.5 py-1 text-xs font-semibold"
                    >
                      Newsroom
                    </button>
                  )}
                  <button
                    onClick={() => {
                      onLogout();
                      setMobileOpen(false);
                    }}
                    className="rounded-md border px-2.5 py-1 text-xs"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    Sign out
                  </button>
                </div>
              </div>
            ) : (
              <GoogleSignInButton
                clientId={googleClientId}
                onCredential={onGoogleCredential}
                size="medium"
                text="signin_with"
              />
            )}
          </div>
        </div>
      )}
    </header>
  );
}

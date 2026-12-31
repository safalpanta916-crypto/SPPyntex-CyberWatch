import React, { useState } from 'react';
import {
  Archive,
  BarChart3,
  BookOpen,
  Database,
  Globe2,
  Info,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Newspaper,
  Search,
  X,
} from 'lucide-react';
import { OFFICIAL_LINKS } from '../shared/constants.ts';
import type { AuthUserProfile } from '../types/api.ts';
import { SafeImage } from './SafeImage.tsx';

interface NavItem {
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PUBLIC_NAV: NavItem[] = [
  { label: 'Overview', path: '/', icon: LayoutDashboard },
  { label: 'Global Case Archive', path: '/archive', icon: Archive },
  { label: 'Nepal', path: '/nepal', icon: MapPin },
  { label: 'Awareness Feed', path: '/feed', icon: Newspaper },
  { label: 'Global Fraud Map', path: '/map', icon: Globe2 },
  { label: 'Statistics & Trends', path: '/statistics', icon: BarChart3 },
  { label: 'Safety Guides', path: '/guides', icon: BookOpen },
  { label: 'Sources & Methodology', path: '/sources', icon: Database },
  { label: 'About CyberWatch', path: '/about', icon: Info },
];

interface LayoutProps {
  pathname: string;
  pageTitle: string;
  navigate: (to: string) => void;
  user: AuthUserProfile | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

export function Layout({
  pathname,
  pageTitle,
  navigate,
  user,
  authLoading,
  onSignIn,
  onSignOut,
  children,
}: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');

  const isActive = (path: string) => {
    if (path === '/') return pathname === '/';
    if (path === '/archive') return pathname === '/archive' || pathname.startsWith('/cases/');
    return pathname === path;
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    navigate(q ? `/archive?q=${encodeURIComponent(q)}` : '/archive');
    setMobileMenuOpen(false);
  };

  const handleNav = (path: string) => {
    navigate(path);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#080d18] text-[#e6edf5] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-[#0a1120] border-r border-slate-800/80 z-30">
        <div className="px-5 py-5 border-b border-slate-800/70">
          <button
            type="button"
            onClick={() => handleNav('/')}
            className="flex items-center gap-3 text-left group w-full"
          >
            <SafeImage
              src="/assets/sppyntex-logo.png"
              alt="SPPyntex official logo"
              fallbackLabel="SPPyntex"
              className="h-11 w-auto object-contain shrink-0"
              fallbackClassName="h-11 w-11 rounded-md shrink-0"
            />
            <div className="min-w-0">
              <div className="font-display text-sm font-semibold tracking-tight text-slate-100 leading-tight truncate">
                SPPyntex CyberWatch
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                Discover. Understand. Prevent.
              </div>
            </div>
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5" aria-label="Primary navigation">
          {PUBLIC_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.path);
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => handleNav(item.path)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-md text-[13px] font-medium transition-colors text-left whitespace-nowrap ${
                  active
                    ? 'bg-cyan-500/12 text-cyan-200 border border-cyan-500/25'
                    : 'text-slate-300 border border-transparent hover:bg-slate-800/50 hover:text-slate-100'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-cyan-300' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}

          <div className="pt-4 mt-4 border-t border-slate-800/70">
            <button
              type="button"
              onClick={() => handleNav('/admin')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-md text-[13px] font-medium transition-colors text-left whitespace-nowrap ${
                pathname === '/admin'
                  ? 'bg-cyan-500/12 text-cyan-200 border border-cyan-500/25'
                  : 'text-slate-400 border border-transparent hover:bg-slate-800/50 hover:text-slate-200'
              }`}
            >
              <Lock className="h-4 w-4 shrink-0" />
              <span className="truncate">Admin Workspace</span>
            </button>
          </div>
        </nav>

        <div className="px-5 py-4 border-t border-slate-800/70 text-[11px] text-slate-400 leading-relaxed">
          <div className="font-medium text-slate-300">Built by SPPyntex</div>
          <div>Developed by Safal Panta</div>
          <div className="mt-1 text-slate-500">Independent public research archive</div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-[#0a1120] border-r border-slate-800 h-full flex flex-col">
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <SafeImage
                  src="/assets/sppyntex-logo.png"
                  alt="SPPyntex official logo"
                  fallbackLabel="SP"
                  className="h-9 w-auto object-contain"
                  fallbackClassName="h-9 w-9 rounded"
                />
                <span className="font-display text-sm font-semibold text-slate-100">
                  CyberWatch
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-3 border-b border-slate-800/70">
              <form onSubmit={handleSearch} className="relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={quickQuery}
                  onChange={(e) => setQuickQuery(e.target.value)}
                  placeholder="Search archive..."
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-md bg-[#0d1526] border border-slate-700/70 text-slate-100 placeholder:text-slate-500"
                />
              </form>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {PUBLIC_NAV.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.path);
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => handleNav(item.path)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-md text-sm font-medium text-left ${
                      active
                        ? 'bg-cyan-500/12 text-cyan-200 border border-cyan-500/25'
                        : 'text-slate-300 border border-transparent hover:bg-slate-800/50'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <div className="pt-3 mt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => handleNav('/admin')}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-md text-sm font-medium text-slate-300 hover:bg-slate-800/50"
                >
                  <Lock className="h-4 w-4 shrink-0" />
                  <span>Admin Workspace</span>
                </button>
              </div>
            </nav>
            <div className="p-4 border-t border-slate-800 text-xs text-slate-400">
              Built by SPPyntex · Developed by Safal Panta
            </div>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Single-row Top Header (<= 56px height on mobile) */}
        <header className="sticky top-0 z-20 h-14 bg-[#080d18]/95 backdrop-blur border-b border-slate-800/80 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-md text-slate-300 hover:bg-slate-800/70 shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <SafeImage
              src="/assets/sppyntex-logo.png"
              alt="SPPyntex logo"
              fallbackLabel="SP"
              className="h-7 w-auto object-contain lg:hidden shrink-0"
              fallbackClassName="h-7 w-7 rounded lg:hidden shrink-0"
            />
            <span className="font-display text-sm sm:text-base font-semibold text-slate-100 truncate">
              {pageTitle}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <form onSubmit={handleSearch} className="hidden md:block relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Search archive..."
                aria-label="Search fraud archive"
                className="w-56 lg:w-64 pl-8 pr-3 py-1.5 text-xs rounded-md bg-[#0d1526] border border-slate-800 text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/60"
              />
            </form>

            {authLoading ? (
              <div className="h-8 w-20 rounded-md bg-slate-800/50 animate-pulse" />
            ) : user ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleNav(user.role === 'admin' ? '/admin' : '/about')}
                  className="hidden sm:inline-flex items-center px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:text-cyan-200 transition-colors whitespace-nowrap"
                >
                  {user.role === 'admin' ? 'Admin' : user.displayName || user.email}
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-700/80 text-slate-200 hover:bg-slate-800/70 transition-colors whitespace-nowrap shrink-0"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-700/80 text-slate-200 hover:border-cyan-500/50 hover:text-cyan-200 transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {children}
        </main>

        {/* Footer */}
        <footer className="border-t border-slate-800/80 bg-[#0a1120] mt-12">
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
              <div className="md:col-span-2 space-y-3">
                <div className="flex items-center gap-3">
                  <SafeImage
                    src="/assets/sppyntex-logo.png"
                    alt="SPPyntex official logo"
                    fallbackLabel="SPPyntex"
                    className="h-10 w-auto object-contain"
                    fallbackClassName="h-10 w-10 rounded"
                  />
                  <div>
                    <div className="font-display text-sm font-semibold text-slate-100">
                      SPPyntex CyberWatch
                    </div>
                    <div className="text-xs text-slate-400">
                      Discover. Understand. Prevent.
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed max-w-md">
                  An independent SPPyntex public awareness and research archive. It is not a
                  government agency, law enforcement service, or official partner of any cited
                  organization unless explicitly verified.
                </p>
                <div className="text-xs text-slate-300 font-medium">
                  Built by SPPyntex · Developed by Safal Panta
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-200 mb-3">Founder &amp; Profiles</h3>
                <ul className="space-y-2 text-xs text-slate-400">
                  <li className="text-slate-300">{OFFICIAL_LINKS.founderName}</li>
                  <li>
                    <a
                      href={OFFICIAL_LINKS.linkedin}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-cyan-300 transition-colors"
                    >
                      LinkedIn Profile
                    </a>
                  </li>
                  <li>
                    <a
                      href={OFFICIAL_LINKS.github}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-cyan-300 transition-colors"
                    >
                      GitHub Profile
                    </a>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => handleNav('/sources')}
                      className="hover:text-cyan-300 transition-colors"
                    >
                      Sources &amp; Corrections
                    </button>
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-200 mb-3">SPPyntex Network</h3>
                <ul className="space-y-2 text-xs text-slate-400">
                  {OFFICIAL_LINKS.sppyntexLinks.map((link) => (
                    <li key={link.url}>
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-cyan-300 transition-colors"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-8 pt-5 border-t border-slate-800/70 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>© {new Date().getFullYear()} SPPyntex CyberWatch. Built by SPPyntex · Developed by Safal Panta.</span>
              <span>Public browsing requires no account.</span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

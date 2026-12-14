import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  BookMarked,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  FolderKanban,
  Globe,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MousePointerClick,
  Package,
  Search,
  Settings,
  Shield,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { PUBLIC_SITE_URL } from '../../api/client';

interface NavGroup {
  label: string;
  items: Array<{
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    cap: string;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, cap: 'dashboard.view' },
    ],
  },
  {
    label: 'Website Content',
    items: [
      { to: '/pages', label: 'Pages', icon: FileText, cap: 'cms.view' },
      { to: '/products', label: 'Products', icon: Package, cap: 'cms.view' },
      { to: '/tools', label: 'Tools', icon: Wrench, cap: 'cms.view' },
      { to: '/services', label: 'Services', icon: FolderKanban, cap: 'cms.view' },
      { to: '/navigation', label: 'Navigation', icon: Menu, cap: 'cms.view' },
    ],
  },
  {
    label: 'Growth & Assets',
    items: [
      { to: '/media', label: 'Media Library', icon: ImageIcon, cap: 'media.view' },
      { to: '/seo', label: 'SEO Management', icon: Globe, cap: 'seo.view' },
      { to: '/leads', label: 'Enquiries & Leads', icon: Activity, cap: 'leads.view' },
      { to: '/conversion', label: 'Popups & CTAs', icon: MousePointerClick, cap: 'marketing.view' },
      { to: '/campaigns', label: 'Email Campaigns', icon: Megaphone, cap: 'mail.campaigns.view' },
    ],
  },
  {
    label: 'Operations & Foundation',
    items: [
      { to: '/mail', label: 'KDR Mail', icon: Mail, cap: 'mail.view' },
      { to: '/km', label: 'Knowledge Hub (KM)', icon: BookMarked, cap: 'km.view' },
    ],
  },
  {
    label: 'System & Security',
    items: [
      { to: '/settings', label: 'Settings', icon: Settings, cap: 'dashboard.view' },
      { to: '/users', label: 'User Management', icon: Users, cap: 'users.manage' },
      { to: '/audit-logs', label: 'Audit Logs', icon: Shield, cap: 'audit.view' },
    ],
  },
];

const ROUTE_TITLES: Record<string, { group: string; title: string }> = {
  '/': { group: 'Overview', title: 'Dashboard' },
  '/analytics': { group: 'Overview', title: 'Analytics & Attribution' },
  '/homepage': { group: 'Website Content', title: 'Pages — Homepage Sections' },
  '/pages': { group: 'Website Content', title: 'Pages' },
  '/products': { group: 'Website Content', title: 'Products' },
  '/tools': { group: 'Website Content', title: 'Tools' },
  '/services': { group: 'Website Content', title: 'Services' },
  '/pricing': { group: 'Website Content', title: 'Pricing' },
  '/navigation': { group: 'Website Content', title: 'Navigation' },
  '/blog': { group: 'Website Content', title: 'Pages — Blog & Articles' },
  '/media': { group: 'Growth & Assets', title: 'Media Library' },
  '/seo': { group: 'Growth & Assets', title: 'SEO Management' },
  '/leads': { group: 'Growth & Assets', title: 'Enquiries & Leads' },
  '/conversion': { group: 'Growth & Assets', title: 'Popups & CTAs' },
  '/campaigns': { group: 'Growth & Assets', title: 'Email Campaigns' },
  '/mail': { group: 'Operations', title: 'KDR Mail' },
  '/km': { group: 'Operations', title: 'Knowledge Hub (KM)' },
  '/settings': { group: 'System & Security', title: 'Settings & Security' },
  '/users': { group: 'System & Security', title: 'User Management' },
  '/audit-logs': { group: 'System & Security', title: 'Audit Logs' },
};

export const AdminShell: React.FC = () => {
  const { user, can, logout, mfaSetupRecommended } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [tabletMenuOpen, setTabletMenuOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const [jumpOpen, setJumpOpen] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const location = useLocation();
  const navigate = useNavigate();

  const routeMeta = ROUTE_TITLES[location.pathname] || { group: 'Panel', title: 'Workspace' };

  const visibleGroups = useMemo(
    () =>
      NAV_GROUPS.map((g) => ({
        ...g,
        items: g.items.filter((i) => can(i.cap)),
      })).filter((g) => g.items.length > 0),
    [can]
  );

  const flatMatches = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    if (!q) return [];
    return visibleGroups
      .flatMap((g) => g.items.map((item) => ({ ...item, group: g.label })))
      .filter((i) => i.label.toLowerCase().includes(q) || i.group.toLowerCase().includes(q));
  }, [quickQuery, visibleGroups]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setJumpOpen(true);
      } else if (e.key === 'Escape') {
        setJumpOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setJumpOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  const sidebarContent = (isDrawer: boolean) => {
    const isNarrow = collapsed && !isDrawer;
    return (
      <div className="flex flex-col justify-between h-full select-none">
        <div className="min-h-0 flex-1 flex flex-col">
          {/* Sidebar Brand Bar */}
          <div
            className={`h-14 border-b border-white/[0.08] flex items-center shrink-0 ${
              isNarrow ? 'justify-center px-2' : 'justify-between px-3.5 gap-2'
            }`}
          >
            <div className={`flex items-center gap-2.5 min-w-0 ${isNarrow ? 'justify-center' : ''}`}>
              <div className="w-7 h-7 rounded-md bg-white p-1 flex items-center justify-center shrink-0 shadow-2xs">
                <img src="/logo-sm.webp" alt="KDR" className="w-full h-full object-contain" />
              </div>
              {!isNarrow && (
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-white block truncate tracking-tight leading-tight">
                    KDR Softwares
                  </span>
                  <span className="text-[10px] font-mono text-slate-400 block truncate leading-tight mt-0.5">
                    {import.meta.env.VITE_ADMIN_DOMAIN || 'admin.kdrsoftwares.in'}
                  </span>
                </div>
              )}
            </div>

            {isDrawer ? (
              <button
                type="button"
                onClick={() => setTabletMenuOpen(false)}
                aria-label="Close sidebar drawer"
                className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            ) : !isNarrow ? (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            ) : null}
          </div>

          {isNarrow && !isDrawer && (
            <div className="pt-2 px-2 flex justify-center">
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                aria-label="Expand sidebar"
                title="Expand sidebar"
                className="w-full py-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors flex items-center justify-center"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Navigation Groups */}
          <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4" aria-label="Panel Navigation">
            {visibleGroups.map((group) => (
              <div key={group.label}>
                {!isNarrow && (
                  <span className="px-2.5 mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    {group.label}
                  </span>
                )}
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.to === '/'}
                        onClick={() => isDrawer && setTabletMenuOpen(false)}
                        title={isNarrow ? item.label : undefined}
                        className={({ isActive }) =>
                          `flex items-center rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                            isNarrow ? 'justify-center px-2 py-2' : 'gap-2.5 px-2.5 py-1.5'
                          } ${
                            isActive
                              ? 'bg-[#0062E3] text-white shadow-xs'
                              : 'text-slate-300/85 hover:text-white hover:bg-white/[0.07]'
                          }`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                isActive ? 'text-white' : 'text-slate-400'
                              }`}
                            />
                            {!isNarrow && <span className="truncate">{item.label}</span>}
                          </>
                        )}
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Bottom User Profile Bar */}
        <div className="p-2.5 border-t border-white/[0.08] bg-black/30 shrink-0">
          <div className={`flex items-center gap-2 ${isNarrow ? 'justify-center' : 'justify-between'}`}>
            {!isNarrow && (
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-md bg-white/10 text-white text-[11px] font-semibold flex items-center justify-center shrink-0 uppercase">
                  {(user?.username || 'A').slice(0, 2)}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white truncate leading-tight">{user?.username}</p>
                  <p className="text-[10px] font-mono text-slate-400 uppercase truncate leading-tight mt-0.5">
                    {user?.role.replace(/_/g, ' ')}
                  </p>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={logout}
              title="Sign Out"
              className="p-1.5 rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 transition-colors shrink-0"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-[#F4F6F9] text-slate-900">
      {/* Slide-over Sidebar on Tablet (< lg) */}
      {tabletMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setTabletMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[252px] h-full bg-[#0B0F19] border-r border-slate-800 shadow-2xl">
            {sidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Persistent Sidebar on Desktop (>= lg) */}
      <aside
        className={`hidden lg:flex shrink-0 bg-[#0B0F19] border-r border-slate-800/90 flex-col transition-all duration-150 sticky top-0 h-screen print:hidden ${
          collapsed ? 'w-[64px]' : 'w-[240px]'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Main Fluid Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Top Header Bar */}
        <header className="h-14 bg-white border-b border-slate-200/90 px-4 sm:px-6 lg:px-7 flex items-center justify-between gap-3 sticky top-0 z-30 print:hidden">
          <div className="flex items-center gap-2 text-xs min-w-0">
            <button
              type="button"
              onClick={() => setTabletMenuOpen(true)}
              aria-label="Open panel navigation"
              className="p-1.5 -ml-1 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="hidden sm:inline text-slate-400 font-medium shrink-0">{routeMeta.group}</span>
            <span className="hidden sm:inline text-slate-300 shrink-0">/</span>
            <span className="font-semibold text-slate-900 truncate">{routeMeta.title}</span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Global Module Quick Jump */}
            <div ref={searchWrapRef} className="relative w-44 sm:w-64 lg:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                value={quickQuery}
                onFocus={() => setJumpOpen(true)}
                onChange={(e) => {
                  setQuickQuery(e.target.value);
                  setJumpOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && flatMatches.length > 0) {
                    e.preventDefault();
                    navigate(flatMatches[0].to);
                    setQuickQuery('');
                    setJumpOpen(false);
                  } else if (e.key === 'Escape') {
                    setJumpOpen(false);
                  }
                }}
                placeholder="Jump to module... (Ctrl+K)"
                aria-label="Quick module search"
                className="w-full h-8 pl-8 pr-3 rounded-md border border-slate-200 bg-slate-50/80 text-xs focus:bg-white focus:border-[#0062E3] focus:outline-none"
              />
              {jumpOpen && flatMatches.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-lg shadow-lg py-1 z-40 max-h-72 overflow-y-auto">
                  {flatMatches.map((m) => (
                    <button
                      key={m.to}
                      type="button"
                      onClick={() => {
                        navigate(m.to);
                        setQuickQuery('');
                        setJumpOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 flex items-center justify-between gap-2"
                    >
                      <span className="font-medium text-slate-800">{m.label}</span>
                      <span className="text-[10px] font-mono text-slate-400">{m.group}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {mfaSetupRecommended && (
              <button
                type="button"
                onClick={() => navigate('/settings')}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium hover:bg-amber-100/70 transition-colors"
                title="Policy recommends enabling 2FA MFA"
              >
                <Bell className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Enable MFA</span>
              </button>
            )}

            <a
              href={PUBLIC_SITE_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors"
            >
              <span className="hidden sm:inline">Live Site</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            </a>
          </div>
        </header>

        {/* Full-Width Responsive Main Workspace */}
        <main className="flex-1 w-full px-4 py-4 sm:px-6 sm:py-5 lg:px-7 lg:py-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

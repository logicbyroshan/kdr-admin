import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  ChevronUp,
  ExternalLink,
  FileText,
  FolderKanban,
  Globe,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MousePointerClick,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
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
    end?: boolean;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, cap: 'dashboard.view', end: true },
      { to: '/analytics', label: 'Analytics', icon: BarChart3, cap: 'dashboard.view' },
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
    label: 'Growth & Leads',
    items: [
      { to: '/seo', label: 'SEO Management', icon: Globe, cap: 'seo.view' },
      { to: '/leads', label: 'Enquiries & Leads', icon: Activity, cap: 'leads.view' },
      { to: '/conversion', label: 'Popups & CTAs', icon: MousePointerClick, cap: 'marketing.view' },
    ],
  },
  {
    label: 'System',
    items: [
      { to: '/settings', label: 'Settings', icon: Settings, cap: 'dashboard.view' },
      { to: '/users', label: 'Users & Roles', icon: Users, cap: 'users.manage' },
      { to: '/audit-logs', label: 'Audit Logs', icon: Shield, cap: 'audit.view' },
    ],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/analytics': 'Analytics',
  '/homepage': 'Pages',
  '/pages': 'Pages',
  '/products': 'Products',
  '/tools': 'Tools',
  '/services': 'Services',
  '/pricing': 'Products',
  '/navigation': 'Navigation',
  '/blog': 'Pages',
  '/seo': 'SEO Management',
  '/leads': 'Enquiries & Leads',
  '/conversion': 'Popups & CTAs',
  '/settings': 'Settings',
  '/users': 'Users & Roles',
  '/audit-logs': 'Audit Logs',
};

export const AdminShell: React.FC = () => {
  const { user, can, logout, mfaSetupRecommended } = useAuth();
  const [collapsed, setCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1280 : false
  );
  const [tabletMenuOpen, setTabletMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const [jumpOpen, setJumpOpen] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const location = useLocation();
  const navigate = useNavigate();

  const pageTitle = ROUTE_TITLES[location.pathname] || 'KDR Base';

  useEffect(() => {
    document.title = `${pageTitle} — KDR Base`;
  }, [pageTitle]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(max-width: 1279px)');
    const syncCollapse = (matches: boolean) => setCollapsed(matches);
    syncCollapse(mql.matches);
    const onChange = (e: MediaQueryListEvent) => syncCollapse(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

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
        setProfileMenuOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (searchWrapRef.current && target && !searchWrapRef.current.contains(target)) {
        setJumpOpen(false);
      }
      if (!target?.closest('[data-profile-menu]')) {
        setProfileMenuOpen(false);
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
    const isNarrow = isDrawer ? false : collapsed;
    return (
      <div className="flex flex-col h-full bg-[#F1F5F9] text-slate-900 select-none">
        {/* Sidebar Top Brand Bar (Matches KDR Mail & KDR Crust) */}
        <div className="h-14 shrink-0 px-[13px] border-b border-slate-300 flex items-center justify-between overflow-hidden">
          <button
            type="button"
            onClick={() => {
              if (isDrawer) setTabletMenuOpen(false);
              navigate('/');
            }}
            className="flex items-center min-w-0 text-left kdr-btn-press"
          >
            <div className="w-[34px] h-[34px] rounded-md bg-white border border-slate-300 p-1 flex items-center justify-center shrink-0">
              <img src="/logo-sm.webp" alt="KDR" className="w-full h-full object-contain" />
            </div>
            <div
              className={`min-w-0 transition-all duration-200 ease-out overflow-hidden whitespace-nowrap ${
                isNarrow ? 'max-w-0 opacity-0 ml-0' : 'max-w-[140px] opacity-100 ml-2.5'
              }`}
            >
              <span className="text-sm font-bold text-slate-950 tracking-tight block truncate leading-tight">
                KDR Base
              </span>
              <span className="text-xs text-slate-500 block truncate leading-tight">
                CMS &amp; Growth Admin
              </span>
            </div>
          </button>

          {isDrawer && (
            <button
              type="button"
              onClick={() => setTabletMenuOpen(false)}
              aria-label="Close navigation"
              className="w-8 h-8 inline-flex items-center justify-center rounded-md text-slate-600 hover:bg-slate-200 shrink-0 kdr-btn-press"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 min-h-0 overflow-y-auto px-2.5 py-3 space-y-3.5" aria-label="Panel Navigation">
          {visibleGroups.map((group) => (
            <div key={group.label} className="space-y-0.5">
              {!isNarrow && (
                <div className="px-2.5 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={() => isDrawer && setTabletMenuOpen(false)}
                      title={isNarrow ? item.label : undefined}
                      className={({ isActive }) =>
                        `h-9 px-2.5 rounded-md flex items-center text-sm font-medium transition-colors kdr-btn-press ${
                          isActive
                            ? 'bg-[#DCE8FB] text-[#004EB3] font-semibold'
                            : 'text-slate-700 hover:bg-slate-200/70 hover:text-slate-950'
                        }`
                      }
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span
                        className={`truncate transition-all duration-200 overflow-hidden whitespace-nowrap ${
                          isNarrow ? 'max-w-0 opacity-0 ml-0' : 'max-w-[148px] opacity-100 ml-2.5'
                        }`}
                      >
                        {item.label}
                      </span>
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom Profile Trigger + Upward Popover */}
        <div data-profile-menu className="relative border-t border-slate-300 bg-white/80 shrink-0">
          <button
            type="button"
            onClick={() => setProfileMenuOpen((v) => !v)}
            aria-label="Account menu"
            aria-expanded={profileMenuOpen}
            title={isNarrow ? user?.username || 'Account' : undefined}
            className="w-full h-14 px-[14px] flex items-center justify-between hover:bg-slate-200/70 transition-colors overflow-hidden kdr-btn-press"
          >
            <span className="flex items-center min-w-0">
              <span className="relative w-8 h-8 rounded-md bg-[#0062E3] text-white text-xs font-bold flex items-center justify-center uppercase shrink-0">
                {(user?.username || 'K').slice(0, 2)}
                {mfaSetupRecommended && (
                  <span
                    className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 border-2 border-white"
                    title="2FA MFA recommended"
                  />
                )}
              </span>
              <span
                className={`min-w-0 text-left transition-all duration-200 overflow-hidden whitespace-nowrap ${
                  isNarrow ? 'max-w-0 opacity-0 ml-0' : 'max-w-[122px] opacity-100 ml-2.5'
                }`}
              >
                <span className="text-sm font-semibold text-slate-900 block truncate leading-tight">
                  {user?.username}
                </span>
                <span className="text-xs text-slate-500 block truncate leading-tight capitalize">
                  {user?.role?.replace(/_/g, ' ') || 'Member'}
                </span>
              </span>
            </span>

            <ChevronUp
              className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-150 ${
                isNarrow ? 'hidden' : ''
              } ${profileMenuOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {profileMenuOpen && (
            <div className="absolute bottom-full mb-2 left-2.5 w-60 bg-white border border-slate-300 rounded-lg shadow-xl py-1.5 z-50 kdr-pop-up">
              <div className="px-4 py-2.5 border-b border-slate-200">
                <p className="text-sm font-semibold text-slate-900 truncate">{user?.username}</p>
                <p className="text-xs text-slate-600 truncate">
                  {user?.email || user?.role.replace(/_/g, ' ')}
                </p>
              </div>
              <div className="py-1">
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    if (isDrawer) setTabletMenuOpen(false);
                    navigate('/settings');
                  }}
                  className="w-full text-left px-4 py-2 text-sm text-slate-800 hover:bg-slate-100 flex items-center gap-2.5 transition-colors"
                >
                  <Lock className="w-4 h-4 text-slate-500" />
                  <span>Account &amp; Security</span>
                </button>
                <a
                  href={PUBLIC_SITE_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full text-left px-4 py-2 text-sm text-slate-800 hover:bg-slate-100 flex items-center justify-between transition-colors"
                >
                  <span>Open Website</span>
                  <ExternalLink className="w-4 h-4 text-slate-500" />
                </a>
              </div>
              <div className="pt-1 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    if (isDrawer) setTabletMenuOpen(false);
                    logout();
                  }}
                  className="w-full text-left px-4 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen lg:flex-1 lg:h-full lg:min-h-0 lg:overflow-hidden flex bg-[#E9EEF5] text-slate-900">
      {/* Slide-over Sidebar on Tablet (< lg) */}
      {tabletMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setTabletMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[236px] h-full bg-[#F1F5F9] border-r border-slate-300 shadow-2xl flex flex-col">
            <div className="flex-1 min-h-0">{sidebarContent(true)}</div>
          </aside>
        </div>
      )}

      {/* Persistent Light Sidebar on Desktop (>= lg) */}
      <aside
        className={`hidden lg:flex shrink-0 bg-[#F1F5F9] border-r border-slate-300 flex-col transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] h-full relative print:hidden ${
          collapsed ? 'w-[60px]' : 'w-[216px]'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Main Fluid Content Column */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
        {/* Unified Top Header Bar */}
        <header className="h-14 shrink-0 bg-white border-b border-slate-300 px-3 sm:px-4 flex items-center justify-between gap-3 z-30 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 kdr-btn-press"
            >
              {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setTabletMenuOpen(true)}
              aria-label="Open panel navigation"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 lg:hidden kdr-btn-press"
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Left-Aligned Module Quick Jump (Consistent with Mail & Crust) */}
            <div ref={searchWrapRef} className="relative flex-1 max-w-md">
              <div className="flex items-center h-9 w-full rounded-md bg-[#F1F5F9] border border-slate-300 px-3 focus-within:bg-white focus-within:border-[#0062E3] transition-colors">
                <Search className="w-4 h-4 text-slate-400 shrink-0 mr-2" />
                <input
                  ref={searchInputRef}
                  type="text"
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
                  className="w-full h-full bg-transparent text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:shadow-none"
                />
              </div>

              {jumpOpen && flatMatches.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-300 rounded-lg shadow-xl py-1 z-40 max-h-72 overflow-y-auto kdr-pop-in">
                  {flatMatches.map((m) => {
                    const MatchIcon = m.icon;
                    return (
                      <button
                        key={m.to}
                        type="button"
                        onClick={() => {
                          navigate(m.to);
                          setQuickQuery('');
                          setJumpOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 text-sm hover:bg-blue-50 flex items-center justify-between gap-2 transition-colors"
                      >
                        <span className="flex items-center gap-2 font-medium text-slate-800">
                          <MatchIcon className="w-4 h-4 text-slate-500 shrink-0" />
                          <span>{m.label}</span>
                        </span>
                        <span className="text-xs font-mono text-slate-500">{m.group}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {mfaSetupRecommended && (
              <button
                type="button"
                onClick={() => navigate('/settings')}
                className="kdr-btn-press inline-flex items-center gap-1.5 h-9 px-3 rounded-md bg-amber-50 border border-amber-300 text-amber-800 text-sm font-medium hover:bg-amber-100/70"
                title="Policy recommends enabling 2FA MFA"
              >
                <Bell className="w-4 h-4" />
                <span className="hidden sm:inline">Enable MFA</span>
              </button>
            )}

            <a
              href={PUBLIC_SITE_URL}
              target="_blank"
              rel="noreferrer"
              className="kdr-btn-press inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-slate-300 bg-white text-sm font-medium text-slate-800 hover:bg-slate-100"
            >
              <span className="hidden sm:inline">Live Site</span>
              <ExternalLink className="w-4 h-4 text-slate-500" />
            </a>
          </div>
        </header>

        {/* Full-Width Responsive Main Workspace */}
        <main className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#E9EEF5] p-3 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

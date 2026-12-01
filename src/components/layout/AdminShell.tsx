import React, { useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BookMarked,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  FolderKanban,
  Globe,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  Package,
  Search,
  Settings,
  Shield,
  Tag,
  Users,
  Bell,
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
      { to: '/analytics', label: 'Analytics', icon: BarChart3, cap: 'dashboard.view' },
    ],
  },
  {
    label: 'Website Content',
    items: [
      { to: '/homepage', label: 'Homepage Sections', icon: Layers, cap: 'cms.view' },
      { to: '/pages', label: 'Pages', icon: FileText, cap: 'cms.view' },
      { to: '/products', label: 'Products', icon: Package, cap: 'cms.view' },
      { to: '/services', label: 'Services', icon: FolderKanban, cap: 'cms.view' },
      { to: '/pricing', label: 'Pricing & FAQs', icon: Tag, cap: 'cms.view' },
      { to: '/navigation', label: 'Navigation', icon: Menu, cap: 'cms.view' },
      { to: '/blog', label: 'Blog & Articles', icon: BookOpen, cap: 'cms.view' },
    ],
  },
  {
    label: 'Growth & Assets',
    items: [
      { to: '/media', label: 'Media Library', icon: ImageIcon, cap: 'media.view' },
      { to: '/seo', label: 'SEO Management', icon: Globe, cap: 'seo.view' },
      { to: '/leads', label: 'Enquiries & Leads', icon: Activity, cap: 'leads.view' },
      { to: '/conversion', label: 'Popups & CTAs', icon: Megaphone, cap: 'marketing.view' },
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

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/analytics': 'Analytics & Lead Attribution',
  '/homepage': 'Homepage Sections Editor',
  '/pages': 'Pages & Landing Modules',
  '/products': 'Software Products',
  '/services': 'Engineering Services',
  '/pricing': 'Pricing Plans, FAQs & Portfolio',
  '/navigation': 'Header & Footer Navigation',
  '/blog': 'Blog & Implementation Guides',
  '/media': 'Media Library',
  '/seo': 'Central SEO & Social Previews',
  '/leads': 'Enquiries & Leads CRM',
  '/conversion': 'Popups, CTAs & Conversion Rules',
  '/campaigns': 'Email Campaigns & Compliance Broadcasts',
  '/mail': 'KDR Mail — Business Email Client & Mailboxes',
  '/km': 'Knowledge Base & Technical Architecture',
  '/settings': 'Site Settings & Security Policy',
  '/users': 'User & Role Management',
  '/audit-logs': 'Immutable Audit Logs',
};

export const AdminShell: React.FC = () => {
  const { user, can, logout, mfaSetupRecommended } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [tabletMenuOpen, setTabletMenuOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const location = useLocation();
  const navigate = useNavigate();

  const currentTitle = ROUTE_TITLES[location.pathname] || 'Workspace';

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
      .flatMap((g) => g.items)
      .filter((i) => i.label.toLowerCase().includes(q));
  }, [quickQuery, visibleGroups]);

  const sidebarContent = (isDrawer: boolean) => {
    const isNarrow = collapsed && !isDrawer;
    return (
      <div className="flex flex-col justify-between h-full">
        <div>
          <div className="h-14 px-3.5 border-b border-neutral-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded bg-white p-0.5 flex items-center justify-center shrink-0">
                <img src="/logo-sm.webp" alt="KDR" className="w-full h-full object-contain" />
              </div>
              {!isNarrow && (
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-white block truncate tracking-tight">KDR Softwares</span>
                  <span className="text-[10px] font-mono text-[#38BDF8] block truncate">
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
                className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setCollapsed((c) => !c)}
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10"
              >
                {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </button>
            )}
          </div>

          <nav className="p-2.5 space-y-5 overflow-y-auto max-h-[calc(100vh-8rem)]" aria-label="Panel Navigation">
            {visibleGroups.map((group) => (
              <div key={group.label}>
                {!isNarrow && (
                  <span className="px-2.5 mb-1.5 block text-[10px] font-mono uppercase tracking-wider text-slate-500">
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
                          `flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors border ${
                            isActive
                              ? 'bg-[#0062E3]/25 text-white border-[#0062E3]/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                              : 'text-slate-400 hover:text-white hover:bg-white/[0.06] border-transparent'
                          }`
                        }
                      >
                        <Icon className="w-4 h-4 shrink-0 text-[#38BDF8]" />
                        {!isNarrow && <span className="truncate">{item.label}</span>}
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Bottom User Profile Bar */}
        <div className="p-2.5 border-t border-neutral-800 bg-[#0A0A0A]">
          <div className="flex items-center justify-between gap-2">
            {!isNarrow && (
              <div className="min-w-0">
                <p className="text-xs font-medium text-white truncate">{user?.username}</p>
                <p className="text-[10px] font-mono text-slate-400 uppercase truncate">
                  {user?.role.replace(/_/g, ' ')}
                </p>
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
    <div className="min-h-screen flex bg-[#F8FAFC] text-slate-900">
      {/* Slide-over Sidebar on Tablet (< lg) */}
      {tabletMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setTabletMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[256px] h-full bg-black border-r border-neutral-800 shadow-2xl">
            {sidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Persistent Executive Pure Black Sidebar on Desktop (>= lg) */}
      <aside
        className={`hidden lg:flex shrink-0 bg-black border-r border-neutral-800 flex-col transition-all duration-150 sticky top-0 h-screen print:hidden ${
          collapsed ? 'w-[68px]' : 'w-[244px]'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-3 sticky top-0 z-30 print:hidden">
          <div className="flex items-center gap-2.5 text-xs min-w-0">
            <button
              type="button"
              onClick={() => setTabletMenuOpen(true)}
              aria-label="Open panel navigation"
              className="p-1.5 -ml-1 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="hidden sm:inline font-mono text-[11px] px-2 py-0.5 rounded bg-black text-white shrink-0">
              KDR Panel
            </span>
            <span className="hidden sm:inline text-slate-300">/</span>
            <h1 className="font-semibold text-slate-900 truncate">{currentTitle}</h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Quick Jump Search */}
            <div className="relative w-40 sm:w-56 lg:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Jump to module..."
                aria-label="Quick module search"
                className="w-full pl-8 pr-2.5 py-1.5 rounded-md border border-slate-200 bg-slate-50/80 text-xs focus:bg-white focus:border-[#0062E3] focus:outline-none"
              />
              {flatMatches.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-md shadow-lg py-1 z-40">
                  {flatMatches.map((m) => (
                    <button
                      key={m.to}
                      type="button"
                      onClick={() => {
                        navigate(m.to);
                        setQuickQuery('');
                      }}
                      className="w-full text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-[#0062E3]"
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {mfaSetupRecommended && (
              <button
                type="button"
                onClick={() => navigate('/settings')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium"
                title="Policy recommends enabling 2FA MFA"
              >
                <Bell className="w-3 h-3" />
                <span className="hidden sm:inline">Enable MFA</span>
              </button>
            )}

            <a
              href={PUBLIC_SITE_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <span className="hidden sm:inline">Live Site</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            </a>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-5 lg:p-6 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};


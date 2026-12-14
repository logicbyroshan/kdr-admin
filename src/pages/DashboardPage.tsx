import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  FileText,
  Globe,
  Image as ImageIcon,
  Layers,
  Package,
  Shield,
} from 'lucide-react';
import { panelApi } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PanelCard, StatusBadge } from '../components/ui/Primitives';

interface DashboardData {
  counts: {
    products_published: number;
    products_total: number;
    services_active: number;
    pages_published: number;
    pages_draft: number;
    articles_published: number;
    articles_draft: number;
    homepage_published: number;
    media_assets: number;
    seo_configs: number;
    conversion_widgets: number;
    enquiries_new: number;
    enquiries_total: number | null;
  };
  lead_status_breakdown: Record<string, number>;
  analytics?: {
    total_enquiries?: number;
    top_source_pages?: Array<{ source_page: string; total: number; avg_score: number | null }>;
    by_interest?: Array<{ enquiry_type: string; total: number }>;
  };
  recent_leads: Array<{
    id: number;
    full_name: string;
    company_name: string;
    enquiry_type_display: string;
    source_page: string;
    status: string;
    created_at: string;
  }>;
  recent_audit_logs: Array<{
    id: number;
    actor_username: string;
    action: string;
    resource_type: string;
    summary: string;
    created_at: string;
  }>;
}

export const DashboardPage: React.FC = () => {
  const { user, can } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: ['panel-dashboard'],
    queryFn: async () => (await panelApi.get<DashboardData>('/dashboard/')).data,
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-3">
        <div className="h-7 w-52 bg-white border border-slate-200 rounded-md animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-20 bg-white border border-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const c = data.counts;
  const interests = data.analytics?.by_interest || [];
  const sources = data.analytics?.top_source_pages || [];
  const statuses = Object.entries(data.lead_status_breakdown || {});
  const maxInterest = Math.max(1, ...interests.map((i) => i.total));
  const maxSource = Math.max(1, ...sources.map((s) => s.total));

  const statTiles = [
    {
      label: 'Homepage Sections',
      value: c.homepage_published,
      sub: 'Live blocks',
      to: '/pages?tab=homepage',
      icon: Layers,
      show: can('cms.view'),
    },
    {
      label: 'Products & Services',
      value: `${c.products_published}/${c.products_total} · ${c.services_active}`,
      sub: 'Live offerings',
      to: '/products',
      icon: Package,
      show: can('cms.view'),
    },
    {
      label: 'Articles & Pages',
      value: `${c.articles_published} / ${c.pages_published}`,
      sub: `${c.articles_draft + c.pages_draft} staged`,
      to: '/pages',
      icon: BookOpen,
      show: can('cms.view'),
    },
    {
      label: 'Enquiries & Leads',
      value: c.enquiries_total ?? '—',
      sub: `${c.enquiries_new} awaiting`,
      to: '/leads',
      icon: Activity,
      show: can('leads.view'),
    },
    {
      label: 'Media Library',
      value: c.media_assets,
      sub: 'Assets indexed',
      to: '/media',
      icon: ImageIcon,
      show: can('media.view'),
    },
    {
      label: 'SEO & Conversion',
      value: c.seo_configs,
      sub: `${c.conversion_widgets} active CTAs`,
      to: '/seo',
      icon: Globe,
      show: can('seo.view'),
    },
  ].filter((t) => t.show);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-medium text-slate-600">
          Welcome back, <strong className="text-slate-900">{user?.first_name || user?.username}</strong>
        </span>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {can('cms.edit') && (
            <Link
              to="/pages?tab=homepage"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-[#0062E3] text-white text-xs font-medium hover:bg-[#0050BA] transition-colors"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Edit Homepage</span>
            </Link>
          )}
          {can('blog.edit') && (
            <Link
              to="/pages?tab=blog"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-white border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5 text-slate-500" />
              <span>New Article</span>
            </Link>
          )}
          {can('leads.view') && (
            <Link
              to="/leads"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-white border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors"
            >
              <Activity className="w-3.5 h-3.5 text-slate-500" />
              <span>Manage Leads</span>
            </Link>
          )}
        </div>
      </div>

      {/* Compact Balanced KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-6 gap-3">
        {statTiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <Link key={tile.label} to={tile.to} className="group block">
              <PanelCard className="p-3 h-full hover:border-[#0062E3]/50 hover:shadow-xs transition-all">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[11px] font-medium text-slate-600 truncate">{tile.label}</span>
                  <Icon className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0062E3] shrink-0 transition-colors" />
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xl font-semibold text-slate-900 tabular-nums leading-tight">
                    {tile.value}
                  </span>
                  <span className="text-[11px] text-slate-400 truncate">{tile.sub}</span>
                </div>
              </PanelCard>
            </Link>
          );
        })}
      </div>

      {/* Inline Analytics Overview with Exclusive Link to Dedicated Analytics Page */}
      <PanelCard className="overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/50">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#0062E3]" />
            <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
              Analytics &amp; Attribution Snapshot
            </h3>
            <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 tabular-nums">
              {data.analytics?.total_enquiries ?? 0} total enquiries
            </span>
          </div>
          <Link
            to="/analytics"
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-white border border-slate-200 text-xs font-medium text-[#0062E3] hover:bg-blue-50 hover:border-blue-200 transition-colors"
          >
            <span>Open Full Analytics</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-100">
          <div className="p-3.5 space-y-2 text-xs">
            <span className="text-[11px] font-semibold text-slate-600 block">Enquiries by Interest</span>
            {interests.length === 0 ? (
              <p className="text-[11px] text-slate-400 py-1">No interest metrics yet.</p>
            ) : (
              interests.slice(0, 3).map((item) => (
                <div key={item.enquiry_type} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-700 capitalize">{item.enquiry_type.replace(/_/g, ' ')}</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">{item.total}</span>
                  </div>
                  <div className="h-1 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0062E3]"
                      style={{ width: `${Math.round((item.total / maxInterest) * 100)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-3.5 space-y-2 text-xs">
            <span className="text-[11px] font-semibold text-slate-600 block">Top Converting Pages</span>
            {sources.length === 0 ? (
              <p className="text-[11px] text-slate-400 py-1">No page attribution data yet.</p>
            ) : (
              sources.slice(0, 3).map((src) => (
                <div key={src.source_page} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono text-slate-700 truncate">{src.source_page || '/'}</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                      {src.total}
                    </span>
                  </div>
                  <div className="h-1 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${Math.round((src.total / maxSource) * 100)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-3.5 space-y-2 text-xs">
            <span className="text-[11px] font-semibold text-slate-600 block">Lead Pipeline Breakdown</span>
            {statuses.length === 0 ? (
              <p className="text-[11px] text-slate-400 py-1">Pipeline stages will appear here.</p>
            ) : (
              <div className="flex flex-wrap gap-2 pt-0.5">
                {statuses.map(([st, total]) => (
                  <div
                    key={st}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-slate-200 bg-slate-50/70"
                  >
                    <StatusBadge status={st} />
                    <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">{total}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </PanelCard>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {can('leads.view') && (
          <PanelCard className="lg:col-span-6 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">Recent Enquiries</h3>
              <Link to="/leads" className="text-xs font-medium text-[#0062E3] hover:underline">
                View All
              </Link>
            </div>
            {data.recent_leads.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-slate-400">
                No enquiries submitted yet. Incoming contact forms appear here automatically.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.recent_leads.slice(0, 5).map((lead) => (
                  <div
                    key={lead.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-slate-50/70"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">
                        {lead.full_name} {lead.company_name ? `· ${lead.company_name}` : ''}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {lead.enquiry_type_display} · {lead.source_page || '/'}
                      </p>
                    </div>
                    <StatusBadge status={lead.status} />
                  </div>
                ))}
              </div>
            )}
          </PanelCard>
        )}

        <PanelCard className={can('leads.view') ? 'lg:col-span-6 overflow-hidden' : 'lg:col-span-12 overflow-hidden'}>
          <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
              {can('audit.view') ? 'Recent Security & CMS Activity' : 'Workspace Shortcuts'}
            </h3>
            {can('audit.view') && (
              <Link to="/audit-logs" className="text-xs font-medium text-[#0062E3] hover:underline">
                Audit Ledger
              </Link>
            )}
          </div>
          {can('audit.view') ? (
            data.recent_audit_logs.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-slate-400">No activity recorded yet.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.recent_audit_logs.slice(0, 5).map((log) => (
                  <div
                    key={log.id}
                    className="px-4 py-2 text-xs flex items-center justify-between gap-3 hover:bg-slate-50/70"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Shield className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-slate-800 truncate">{log.summary}</p>
                        <p className="text-[11px] text-slate-400">
                          {log.actor_username} · {new Date(log.created_at).toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <StatusBadge status={log.action} />
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="p-3.5 grid grid-cols-2 gap-2 text-xs">
              {can('cms.view') && (
                <>
                  <Link
                    to="/products"
                    className="p-2.5 rounded-md border border-slate-200 hover:border-[#0062E3]/40 hover:bg-blue-50/30 flex items-center gap-2 transition-colors"
                  >
                    <Package className="w-3.5 h-3.5 text-[#0062E3]" /> Products
                  </Link>
                  <Link
                    to="/pages"
                    className="p-2.5 rounded-md border border-slate-200 hover:border-[#0062E3]/40 hover:bg-blue-50/30 flex items-center gap-2 transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#0062E3]" /> Pages
                  </Link>
                </>
              )}
            </div>
          )}
        </PanelCard>
      </div>
    </div>
  );
};

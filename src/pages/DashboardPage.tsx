import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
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
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const c = data.counts;

  const statTiles = [
    { label: 'Published Homepage Sections', value: c.homepage_published, sub: '11 total blocks', to: '/homepage', show: can('cms.view') },
    { label: 'Products & Services', value: `${c.products_published}/${c.products_total} • ${c.services_active}`, sub: 'Live offerings', to: '/products', show: can('cms.view') },
    { label: 'Articles & Pages', value: `${c.articles_published} / ${c.pages_published}`, sub: `${c.articles_draft + c.pages_draft} drafts staged`, to: '/blog', show: can('cms.view') },
    { label: 'Enquiries & Leads', value: c.enquiries_total ?? '—', sub: `${c.enquiries_new} new awaiting review`, to: '/leads', show: can('leads.view') },
    { label: 'Media Library', value: c.media_assets, sub: 'Validated assets', to: '/media', show: can('media.view') },
    { label: 'SEO Routes Configured', value: c.seo_configs, sub: `${c.conversion_widgets} active CTAs`, to: '/seo', show: can('seo.view') },
  ].filter((t) => t.show);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
            Welcome back, {user?.first_name || user?.username}
          </h2>
          <p className="text-xs text-slate-500">
            Control published content, SEO metadata, media, conversion prompts, and incoming enquiries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {can('cms.edit') && (
            <Link
              to="/homepage"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0062E3] text-white text-xs font-medium hover:bg-[#0050BA]"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Edit Homepage</span>
            </Link>
          )}
          {can('blog.edit') && (
            <Link
              to="/blog"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>New Article</span>
            </Link>
          )}
          {can('leads.view') && (
            <Link
              to="/leads"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Manage Leads</span>
            </Link>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {statTiles.map((tile) => (
          <Link key={tile.label} to={tile.to} className="group block">
            <PanelCard className="p-4 border-t-2 border-t-[#0062E3]/20 hover:border-[#0062E3]/50 hover:border-t-[#0062E3] transition-all">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-xs font-medium text-slate-600">{tile.label}</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#0062E3] group-hover:translate-x-0.5 transition-all" />
              </div>
              <div className="text-2xl font-semibold text-slate-900 tabular-nums">{tile.value}</div>
              <span className="text-[11px] font-mono text-slate-500 mt-1 block">{tile.sub}</span>
            </PanelCard>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Recent Leads */}
        {can('leads.view') && (
          <PanelCard className="lg:col-span-7 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">Recent Enquiries</h3>
              <Link to="/leads" className="text-xs text-[#0062E3] hover:underline">
                View All →
              </Link>
            </div>
            {data.recent_leads.length === 0 ? (
              <p className="p-6 text-xs text-slate-500">No leads submitted yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.recent_leads.map((lead) => (
                  <div key={lead.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">
                        {lead.full_name} {lead.company_name ? `• ${lead.company_name}` : ''}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {lead.enquiry_type_display} • Source: {lead.source_page || '/'}
                      </p>
                    </div>
                    <StatusBadge status={lead.status} />
                  </div>
                ))}
              </div>
            )}
          </PanelCard>
        )}

        {/* Quick Workspace Shortcuts OR Recent Audit Events */}
        <PanelCard className={can('leads.view') ? 'lg:col-span-5 overflow-hidden' : 'lg:col-span-12 overflow-hidden'}>
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
              {can('audit.view') ? 'Recent Security & CMS Activity' : 'Workspace Shortcuts'}
            </h3>
            {can('audit.view') && (
              <Link to="/audit-logs" className="text-xs text-[#0062E3] hover:underline">
                Audit Ledger →
              </Link>
            )}
          </div>
          {can('audit.view') ? (
            <div className="divide-y divide-slate-100">
              {data.recent_audit_logs.map((log) => (
                <div key={log.id} className="px-4 py-2.5 text-xs flex items-start gap-2.5">
                  <Shield className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="text-slate-800 truncate">{log.summary}</p>
                    <p className="text-[11px] text-slate-400">
                      {log.actor_username} • {new Date(log.created_at).toLocaleString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 grid grid-cols-2 gap-2.5 text-xs">
              {can('cms.view') && (
                <>
                  <Link to="/products" className="p-3 rounded border border-slate-200 hover:border-blue-300 flex items-center gap-2">
                    <Package className="w-4 h-4 text-[#0062E3]" /> Products
                  </Link>
                  <Link to="/pages" className="p-3 rounded border border-slate-200 hover:border-blue-300 flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#0062E3]" /> Pages
                  </Link>
                </>
              )}
              {can('media.view') && (
                <Link to="/media" className="p-3 rounded border border-slate-200 hover:border-blue-300 flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-[#0062E3]" /> Media Library
                </Link>
              )}
              {can('seo.view') && (
                <Link to="/seo" className="p-3 rounded border border-slate-200 hover:border-blue-300 flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#0062E3]" /> SEO Config
                </Link>
              )}
            </div>
          )}
        </PanelCard>
      </div>
    </div>
  );
};


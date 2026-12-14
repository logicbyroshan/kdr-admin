import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowLeft, BarChart3, Globe, Layers } from 'lucide-react';
import { panelApi } from '../api/client';
import { EmptyState, PageHeader, PanelCard, StatusBadge } from '../components/ui/Primitives';

interface AnalyticsDashboard {
  lead_status_breakdown: Record<string, number>;
  analytics: {
    total_enquiries?: number;
    top_source_pages?: Array<{ source_page: string; total: number; avg_score: number | null }>;
    by_interest?: Array<{ enquiry_type: string; total: number }>;
  };
}

export const AnalyticsPage: React.FC = () => {
  const { data, isLoading } = useQuery({
    queryKey: ['panel-dashboard'],
    queryFn: async () => (await panelApi.get<AnalyticsDashboard>('/dashboard/')).data,
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-56 bg-white border border-slate-200 rounded-md animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-56 bg-white border border-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const sources = data.analytics?.top_source_pages || [];
  const interests = data.analytics?.by_interest || [];
  const statuses = Object.entries(data.lead_status_breakdown || {});
  const maxInterest = Math.max(1, ...interests.map((i) => i.total));
  const maxSource = Math.max(1, ...sources.map((s) => s.total));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Lead & Content Attribution"
        badge={
          <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 tabular-nums">
            {data.analytics?.total_enquiries ?? 0} total enquiries
          </span>
        }
        actions={
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-slate-500" />
            <span>Back to Dashboard</span>
          </Link>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <PanelCard className="p-5 space-y-4">
          <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#0062E3]" />
            Enquiries by Interest
          </h3>
          {interests.length === 0 ? (
            <EmptyState
              icon={<BarChart3 className="w-4 h-4" />}
              title="No interest records yet"
              description="Interest distribution appears once enquiries arrive."
            />
          ) : (
            <div className="space-y-3">
              {interests.map((item) => (
                <div key={item.enquiry_type} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-700 capitalize">
                      {item.enquiry_type.replace(/_/g, ' ')}
                    </span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">{item.total}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0062E3]"
                      style={{ width: `${Math.round((item.total / maxInterest) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </PanelCard>

        <PanelCard className="p-5 space-y-4">
          <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#0062E3]" />
            Top Converting Pages
          </h3>
          {sources.length === 0 ? (
            <EmptyState
              icon={<Globe className="w-4 h-4" />}
              title="No page attribution yet"
              description="Source URLs from submitted forms are tracked here."
            />
          ) : (
            <div className="space-y-3">
              {sources.map((src) => (
                <div key={src.source_page} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-slate-700 truncate">{src.source_page || '/'}</span>
                    <span className="text-slate-600 tabular-nums shrink-0">
                      <strong>{src.total}</strong> · score {Math.round(src.avg_score || 0)}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${Math.round((src.total / maxSource) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </PanelCard>

        <PanelCard className="p-5 space-y-4">
          <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#0062E3]" />
            Pipeline Breakdown
          </h3>
          {statuses.length === 0 ? (
            <EmptyState
              icon={<Layers className="w-4 h-4" />}
              title="No pipeline statuses yet"
              description="Lead stages will summarize here automatically."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {statuses.map(([st, total]) => (
                <div key={st} className="flex items-center justify-between text-xs py-2.5 first:pt-0 last:pb-0">
                  <StatusBadge status={st} />
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">{total}</span>
                </div>
              ))}
            </div>
          )}
        </PanelCard>
      </div>
    </div>
  );
};

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3 } from 'lucide-react';
import { panelApi } from '../api/client';
import { PanelCard, StatusBadge } from '../components/ui/Primitives';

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
    return <div className="h-48 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  const sources = data.analytics?.top_source_pages || [];
  const interests = data.analytics?.by_interest || [];
  const statuses = Object.entries(data.lead_status_breakdown || {});

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Lead & Content Analytics</h2>
        <p className="text-xs text-slate-500">
          Verified first-party enquiry attribution across KDR Softwares public routes and products.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <PanelCard className="p-5 space-y-3">
          <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#0062E3]" />
            Enquiries by Interest
          </h3>
          {interests.length === 0 ? (
            <p className="text-xs text-slate-500">No attribution records yet.</p>
          ) : (
            <div className="space-y-2">
              {interests.map((item) => (
                <div key={item.enquiry_type} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0">
                  <span className="font-medium text-slate-700 capitalize">{item.enquiry_type.replace(/_/g, ' ')}</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">{item.total}</span>
                </div>
              ))}
            </div>
          )}
        </PanelCard>

        <PanelCard className="p-5 space-y-3">
          <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">Top Converting Pages</h3>
          {sources.length === 0 ? (
            <p className="text-xs text-slate-500">No page attribution records yet.</p>
          ) : (
            <div className="space-y-2">
              {sources.map((src) => (
                <div key={src.source_page} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0">
                  <span className="font-mono text-[11px] text-slate-700 truncate max-w-[200px]">{src.source_page || '/'}</span>
                  <span className="text-slate-600 tabular-nums">
                    <strong>{src.total}</strong> • score {Math.round(src.avg_score || 0)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </PanelCard>

        <PanelCard className="p-5 space-y-3">
          <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">Pipeline Breakdown</h3>
          {statuses.length === 0 ? (
            <p className="text-xs text-slate-500">No status distribution data yet.</p>
          ) : (
            <div className="space-y-2">
              {statuses.map(([st, total]) => (
                <div key={st} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0">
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


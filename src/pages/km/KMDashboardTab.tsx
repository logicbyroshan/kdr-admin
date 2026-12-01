import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  GitBranch,
  Layers,
  Package,
  Server,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { KMDashboardData } from './types';
import { PanelCard, StatusBadge } from '../../components/ui/Primitives';

interface KMDashboardTabProps {
  data: KMDashboardData | null;
  loading: boolean;
  onOpenArticle: (slug: string) => void;
  onNavigateTab: (tab: string) => void;
  onNewArticle: () => void;
}

export const KMDashboardTab: React.FC<KMDashboardTabProps> = ({
  data,
  loading,
  onOpenArticle,
  onNavigateTab,
}) => {
  if (loading || !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-24 bg-slate-100 rounded-lg" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="h-64 bg-slate-100 rounded-lg lg:col-span-2" />
          <div className="h-64 bg-slate-100 rounded-lg" />
        </div>
      </div>
    );
  }

  const statCards = [
    { label: 'Total Records', value: data.total_articles, icon: BookOpen, color: 'text-slate-900', bg: 'bg-slate-50' },
    { label: 'Published', value: data.published_count, icon: CheckCircle2, color: 'text-emerald-700', bg: 'bg-emerald-50' },
    { label: 'Active Drafts', value: data.draft_count, icon: FileText, color: 'text-amber-700', bg: 'bg-amber-50' },
    { label: 'In Review', value: data.in_review_count, icon: Clock, color: 'text-blue-700', bg: 'bg-blue-50' },
    { label: 'Verified Tech', value: data.verified_count, icon: ShieldCheck, color: 'text-indigo-700', bg: 'bg-indigo-50' },
    { label: 'Needs Attention', value: data.needs_attention_count, icon: AlertTriangle, color: 'text-rose-700', bg: 'bg-rose-50' },
  ];

  return (
    <div className="space-y-6">
      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {statCards.map((card, i) => {
          const Icon = card.icon;
          return (
            <PanelCard key={i} className="p-4 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">{card.label}</span>
                <div className={`p-1.5 rounded ${card.bg}`}>
                  <Icon className={`w-3.5 h-3.5 ${card.color}`} />
                </div>
              </div>
              <div className={`text-xl font-bold tracking-tight ${card.color}`}>{card.value}</div>
            </PanelCard>
          );
        })}
      </div>

      {/* Quick Access Strip */}
      <PanelCard className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Quick Operational Shortcuts
          </h3>
          <span className="text-xs text-slate-400">Direct architecture &amp; platform entry points</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <button
            type="button"
            onClick={() => onOpenArticle('cardflow-system-specification')}
            className="p-3.5 rounded-lg border border-slate-200 bg-white hover:border-[#0062E3] hover:shadow-xs text-left transition-all group"
          >
            <div className="flex items-center justify-between text-[#0062E3] mb-2">
              <Package className="w-4 h-4" />
              <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <div className="text-xs font-semibold text-slate-900 leading-tight">CardFlow Spec</div>
            <div className="text-[10px] text-slate-400">100k+ Cards Milestone</div>
          </button>

          <button
            type="button"
            onClick={() => onOpenArticle('vidyaflow-system-specification')}
            className="p-3.5 rounded-lg border border-slate-200 bg-white hover:border-[#0062E3] hover:shadow-xs text-left transition-all group"
          >
            <div className="flex items-center justify-between text-indigo-600 mb-2">
              <BookOpen className="w-4 h-4" />
              <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <div className="text-xs font-semibold text-slate-900 leading-tight">VidyaFlow Spec</div>
            <div className="text-[10px] text-slate-400">School ERP &amp; Fees</div>
          </button>

          <button
            type="button"
            onClick={() => onOpenArticle('system-architecture-overview')}
            className="p-3.5 rounded-lg border border-slate-200 bg-white hover:border-[#0062E3] hover:shadow-xs text-left transition-all group"
          >
            <div className="flex items-center justify-between text-emerald-600 mb-2">
              <Layers className="w-4 h-4" />
              <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <div className="text-xs font-semibold text-slate-900 leading-tight">Architecture</div>
            <div className="text-[10px] text-slate-400">Decoupled Monorepo</div>
          </button>

          <button
            type="button"
            onClick={() => onOpenArticle('infrastructure-vps-topology')}
            className="p-3.5 rounded-lg border border-slate-200 bg-white hover:border-[#0062E3] hover:shadow-xs text-left transition-all group"
          >
            <div className="flex items-center justify-between text-slate-700 mb-2">
              <Server className="w-4 h-4" />
              <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <div className="text-xs font-semibold text-slate-900 leading-tight">VPS Topology</div>
            <div className="text-[10px] text-slate-400">Ubuntu &amp; Nginx</div>
          </button>

          <button
            type="button"
            onClick={() => onOpenArticle('deployment-and-release-sop')}
            className="p-3.5 rounded-lg border border-slate-200 bg-white hover:border-[#0062E3] hover:shadow-xs text-left transition-all group"
          >
            <div className="flex items-center justify-between text-blue-600 mb-2">
              <GitBranch className="w-4 h-4" />
              <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <div className="text-xs font-semibold text-slate-900 leading-tight">Deployment SOP</div>
            <div className="text-[10px] text-slate-400">Zero-Downtime Release</div>
          </button>

          <button
            type="button"
            onClick={() => onOpenArticle('configuration-registry-blueprint')}
            className="p-3.5 rounded-lg border border-slate-200 bg-white hover:border-[#0062E3] hover:shadow-xs text-left transition-all group"
          >
            <div className="flex items-center justify-between text-amber-600 mb-2">
              <Sliders className="w-4 h-4" />
              <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <div className="text-xs font-semibold text-slate-900 leading-tight">Config Registry</div>
            <div className="text-[10px] text-slate-400">Zero-Secret Placeholders</div>
          </button>
        </div>
      </PanelCard>

      {/* Continue Reading & Distribution Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Continue Reading (Personal User History) */}
        <PanelCard className="p-5 lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Continue Reading
            </h3>
            <span className="text-[11px] text-slate-400">Recently accessed on this account</span>
          </div>

          {data.continue_reading && data.continue_reading.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {data.continue_reading.map((art) => (
                <div
                  key={art.id}
                  onClick={() => onOpenArticle(art.slug)}
                  className="py-3 px-2 -mx-2 hover:bg-slate-50/70 rounded-md cursor-pointer transition-colors flex items-center justify-between gap-4"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-blue-50 text-[#0062E3]">
                        {art.record_type_display}
                      </span>
                      <h4 className="text-xs font-semibold text-slate-900 hover:text-[#0062E3] transition-colors">
                        {art.title}
                      </h4>
                    </div>
                    <p className="text-[11px] text-slate-500 line-clamp-1">{art.summary}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <StatusBadge status={art.status} />
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-slate-400 italic border border-dashed rounded-lg bg-slate-50/50">
              No recent reading history. Click any document in the explorer to read.
            </div>
          )}
        </PanelCard>

        {/* Coverage Distribution */}
        <PanelCard className="p-5 space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Knowledge Coverage
          </h3>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">Product Specifications</span>
                <span className="font-semibold text-slate-900">
                  {data.by_record_type.find((t) => t.record_type === 'tech_doc')?.count || 2}
                </span>
              </div>
              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                <div className="bg-[#0062E3] h-full rounded-full" style={{ width: '85%' }} />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">Architecture &amp; Diagrams</span>
                <span className="font-semibold text-slate-900">
                  {data.by_record_type.find((t) => t.record_type === 'architecture')?.count || 1}
                </span>
              </div>
              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                <div className="bg-emerald-600 h-full rounded-full" style={{ width: '90%' }} />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">Infrastructure &amp; Runbooks</span>
                <span className="font-semibold text-slate-900">
                  {data.by_record_type.find((t) => t.record_type === 'infrastructure')?.count || 1}
                </span>
              </div>
              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                <div className="bg-indigo-600 h-full rounded-full" style={{ width: '75%' }} />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">ADRs &amp; Decision Logs</span>
                <span className="font-semibold text-slate-900">
                  {data.by_record_type.find((t) => t.record_type === 'decision')?.count || 1}
                </span>
              </div>
              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                <div className="bg-amber-600 h-full rounded-full" style={{ width: '80%' }} />
              </div>
            </div>
          </div>
        </PanelCard>
      </div>

      {/* Needs Attention & Recently Updated Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Needs Attention */}
        <PanelCard className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-rose-700 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              Needs Technical Verification
            </h3>
            <span className="text-xs text-slate-400">Overdue or unverified items</span>
          </div>

          {data.needs_attention && data.needs_attention.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {data.needs_attention.map((art) => (
                <div
                  key={art.id}
                  onClick={() => onOpenArticle(art.slug)}
                  className="py-2.5 px-2 -mx-2 hover:bg-slate-50/70 rounded cursor-pointer transition-colors flex items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold text-slate-900 hover:text-[#0062E3] transition-colors truncate max-w-xs">
                      {art.title}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {art.is_verified ? `Next review: ${art.next_review_at?.slice(0, 10)}` : 'Never verified against code'}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                    Review Required
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 text-center text-xs text-slate-500">
              All technical documentation is currently verified and within scheduled review periods.
            </div>
          )}
        </PanelCard>

        {/* Recently Updated */}
        <PanelCard className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Recently Modified Records
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('explorer')}
              className="text-xs font-medium text-[#0062E3] hover:underline"
            >
              View all in Explorer →
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {(data.recently_updated || []).map((art) => (
              <div
                key={art.id}
                onClick={() => onOpenArticle(art.slug)}
                className="py-2.5 px-2 -mx-2 hover:bg-slate-50/70 rounded cursor-pointer transition-colors flex items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-slate-900 hover:text-[#0062E3] transition-colors truncate max-w-xs">
                    {art.title}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Updated {art.updated_at ? art.updated_at.slice(0, 10) : 'Recent'} by {art.author_username || 'Admin'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                    v{art.version}
                  </span>
                  <StatusBadge status={art.status} />
                </div>
              </div>
            ))}
          </div>
        </PanelCard>
      </div>
    </div>
  );
};

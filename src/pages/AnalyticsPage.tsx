import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Compass,
  Filter,
  Flame,
  LineChart as LineChartIcon,
  MessageCircle,
  PhoneCall,
  Mail,
  Sparkles,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import { panelApi } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import {
  AttributionDatum,
  ColumnBarDatum,
  ColumnDistributionChart,
  ConversionFunnelViz,
  DonutSlice,
  DualMetricAttributionChart,
  FunnelStep,
  MiniSparkline,
  PipelineDonutChart,
  RadialRingGauge,
  TrendAreaBarChart,
  TrendPoint,
} from '../components/analytics/ModernCharts';
import { PanelCard } from '../components/ui/Primitives';

interface DashboardAnalyticsResponse {
  counts: {
    products_published: number;
    products_total?: number;
    tools_published?: number;
    tools_total?: number;
    services_active: number;
    pages_published: number;
    pages_draft?: number;
    articles_published: number;
    media_assets: number;
    pricing_plans: number;
    enquiries_new: number;
    enquiries_total: number;
  };
  lead_status_breakdown: Record<string, number>;
  analytics: {
    total_enquiries: number;
    avg_engagement_score: number;
    converted_count: number;
    qualified_count: number;
    conversion_rate: number;
    top_source_pages: Array<{ source_page: string; total: number; avg_score: number }>;
    by_interest: Array<{ enquiry_type: string; total: number }>;
    by_utm_source: Array<{ utm_source: string; total: number; avg_score: number }>;
    by_contact_method: Array<{ preferred_contact_method: string; total: number }>;
    daily_trend: Array<{ date: string; label: string; total: number }>;
  };
}

interface LeadSummaryRow {
  id: number;
  full_name: string;
  company_name: string;
  enquiry_type: string;
  enquiry_type_display: string;
  source_page: string;
  utm_source: string;
  engagement_score: number;
  status: string;
  created_at: string;
}

const STATUS_META: Record<string, { label: string; color: string }> = {
  converted: { label: 'Converted', color: '#10B981' },
  proposal_sent: { label: 'Proposal Sent', color: '#8B5CF6' },
  qualified: { label: 'Qualified', color: '#0062E3' },
  contacted: { label: 'Contacted', color: '#0EA5E9' },
  in_review: { label: 'In Review', color: '#6366F1' },
  new: { label: 'New Inbound', color: '#F59E0B' },
  lost: { label: 'Lost', color: '#F43F5E' },
  closed: { label: 'Closed', color: '#94A3B8' },
};

const INTEREST_COLORS = ['#0062E3', '#0EA5E9', '#6366F1', '#10B981', '#F59E0B', '#EC4899'];

const formatInterestLabel = (key: string) =>
  (key || 'general')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

export const AnalyticsPage: React.FC = () => {
  const { can } = useAuth();
  const [windowDays, setWindowDays] = useState<7 | 14>(14);
  const [trendChartMode, setTrendChartMode] = useState<'area' | 'bar'>('area');

  const { data: dashData, isLoading } = useQuery<DashboardAnalyticsResponse>({
    queryKey: ['panel-dashboard'],
    queryFn: async () => (await panelApi.get<DashboardAnalyticsResponse>('/dashboard/')).data,
  });

  const { data: leads = [] } = useQuery<LeadSummaryRow[]>({
    queryKey: ['panel-leads-analytics'],
    enabled: can('leads.view'),
    queryFn: async () => {
      const res = await panelApi.get<LeadSummaryRow[]>('/leads/');
      return Array.isArray(res.data) ? res.data : [];
    },
  });

  const analytics = dashData?.analytics;
  const counts = dashData?.counts;
  const statusMap = dashData?.lead_status_breakdown || {};

  // Enrich daily trend with high-intent (qualified / proposal / converted) overlay counts from leads
  const fullTrendPoints = useMemo<TrendPoint[]>(() => {
    const rawDaily = analytics?.daily_trend || [];
    const highIntentByDate: Record<string, number> = {};
    for (const l of leads) {
      const dayKey = (l.created_at || '').slice(0, 10);
      if (!dayKey) continue;
      if (['qualified', 'proposal_sent', 'converted'].includes(l.status)) {
        highIntentByDate[dayKey] = (highIntentByDate[dayKey] || 0) + 1;
      }
    }
    const enriched = rawDaily.map((pt) => ({
      date: pt.date,
      label: pt.label,
      total: pt.total,
      secondary: leads.length > 0 ? highIntentByDate[pt.date] || 0 : undefined,
    }));
    return windowDays === 7 ? enriched.slice(-7) : enriched;
  }, [analytics?.daily_trend, leads, windowDays]);

  const trendValues = useMemo(
    () => fullTrendPoints.map((d) => d.total),
    [fullTrendPoints]
  );

  const highIntentTrendValues = useMemo(
    () => fullTrendPoints.map((d) => d.secondary ?? Math.round(d.total * 0.5)),
    [fullTrendPoints]
  );

  const donutSlices = useMemo<DonutSlice[]>(() => {
    const orderedKeys = ['converted', 'proposal_sent', 'qualified', 'contacted', 'new', 'in_review', 'lost', 'closed'];
    const slices: DonutSlice[] = [];
    for (const key of orderedKeys) {
      const val = statusMap[key] || 0;
      if (val > 0) {
        const meta = STATUS_META[key] || { label: formatInterestLabel(key), color: '#64748B' };
        slices.push({ key, label: meta.label, value: val, color: meta.color });
      }
    }
    return slices;
  }, [statusMap]);

  const funnelSteps = useMemo<FunnelStep[]>(() => {
    const total = analytics?.total_enquiries || 0;
    const converted = statusMap.converted || analytics?.converted_count || 0;
    const proposalPlus = converted + (statusMap.proposal_sent || 0);
    const qualifiedPlus = proposalPlus + (statusMap.qualified || 0);
    const contactedPlus = qualifiedPlus + (statusMap.contacted || 0);

    return [
      { key: 'inbound', label: 'All Inbound', count: total, colorFrom: '#0F172A', colorTo: '#334155' },
      { key: 'contacted', label: 'Contacted+', count: contactedPlus, colorFrom: '#0284C7', colorTo: '#0EA5E9' },
      { key: 'qualified', label: 'Qualified+', count: qualifiedPlus, colorFrom: '#0062E3', colorTo: '#3B82F6' },
      { key: 'proposal', label: 'Proposal+', count: proposalPlus, colorFrom: '#6366F1', colorTo: '#8B5CF6' },
      { key: 'converted', label: 'Converted', count: converted, colorFrom: '#059669', colorTo: '#10B981' },
    ];
  }, [analytics, statusMap]);

  const interestColumns = useMemo<ColumnBarDatum[]>(() => {
    return (analytics?.by_interest || []).slice(0, 6).map((item, idx) => ({
      key: item.enquiry_type,
      label: formatInterestLabel(item.enquiry_type),
      value: item.total,
      color: INTEREST_COLORS[idx % INTEREST_COLORS.length],
    }));
  }, [analytics?.by_interest]);

  const scoreDistributionColumns = useMemo<ColumnBarDatum[]>(() => {
    let hot = 0;
    let high = 0;
    let warm = 0;
    let early = 0;
    for (const l of leads) {
      const s = l.engagement_score || 0;
      if (s >= 85) hot += 1;
      else if (s >= 70) high += 1;
      else if (s >= 50) warm += 1;
      else early += 1;
    }
    return [
      { key: 'early', label: 'Early (<50)', sublabel: 'Cold', value: early, color: '#94A3B8' },
      { key: 'warm', label: 'Warm (50–69)', sublabel: 'Nurture', value: warm, color: '#F59E0B' },
      { key: 'high', label: 'High (70–84)', sublabel: 'Ready', value: high, color: '#0062E3' },
      { key: 'hot', label: 'Hot (85+)', sublabel: 'Priority', value: hot, color: '#10B981' },
    ];
  }, [leads]);

  const attributionData = useMemo<AttributionDatum[]>(() => {
    return (analytics?.by_utm_source || []).slice(0, 6).map((u) => ({
      source: u.utm_source || 'direct',
      total: u.total,
      avgScore: Number(u.avg_score || 0),
    }));
  }, [analytics?.by_utm_source]);

  const totalChannels = useMemo(
    () => (analytics?.by_contact_method || []).reduce((acc, m) => acc + m.total, 0),
    [analytics?.by_contact_method]
  );

  if (isLoading || !dashData || !analytics) {
    return (
      <div className="p-8 text-center text-xs text-slate-500">
        Loading modern telemetry &amp; pipeline charts...
      </div>
    );
  }

  return (
    <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden flex flex-col gap-3">
      {/* Pinned Top Analytics Filter & Action Bar */}
      <PanelCard className="shrink-0 px-4 py-2.5 bg-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <Activity className="w-4 h-4 text-[#0062E3]" />
            <span>Conversion &amp; Growth Analytics</span>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1.5 h-6 px-2.5 rounded bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-700">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Live + Demo Telemetry ({analytics.total_enquiries} Leads)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-md bg-slate-100 border border-slate-200 p-0.5 text-xs font-medium">
            {([7, 14] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setWindowDays(days)}
                className={`kdr-btn-press h-7 px-2.5 rounded transition-colors ${
                  windowDays === days
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {days}D Window
              </button>
            ))}
          </div>

          <Link
            to="/leads"
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-[#0062E3] hover:bg-[#0052BF] text-white text-[11px] font-medium transition-colors"
          >
            <span>Open CRM Queue</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </PanelCard>

      {/* Scrollable Bento Analytics Canvas */}
      <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-4 pb-2">
        {/* ROW 1: KPI TELEMETRY CARDS WITH EMBEDDED SPARKLINES */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <PanelCard className="p-4 bg-white flex flex-col justify-between gap-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#0062E3]" /> Inbound Enquiries
                </span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl font-bold text-slate-900 tabular-nums">
                    {analytics.total_enquiries}
                  </span>
                  <span className="text-[11px] font-mono text-[#0062E3] bg-blue-50 px-1.5 py-0.5 rounded">
                    {counts?.enquiries_new ?? 0} new
                  </span>
                </div>
              </div>
            </div>
            <div className="pt-1">
              <MiniSparkline values={trendValues} color="#0062E3" />
            </div>
          </PanelCard>

          <PanelCard className="p-4 bg-white flex flex-col justify-between gap-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Conversion Rate
                </span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl font-bold text-slate-900 tabular-nums">
                    {analytics.conversion_rate}%
                  </span>
                  <span className="text-[11px] font-mono text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                    {analytics.converted_count} won
                  </span>
                </div>
              </div>
            </div>
            <div className="pt-1">
              <MiniSparkline values={highIntentTrendValues} color="#10B981" />
            </div>
          </PanelCard>

          <PanelCard className="p-4 bg-white flex flex-col justify-between gap-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-indigo-600" /> Avg Intent Score
                </span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl font-bold text-slate-900 tabular-nums">
                    {analytics.avg_engagement_score}
                  </span>
                  <span className="text-[11px] font-mono text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                    / 100 pts
                  </span>
                </div>
              </div>
            </div>
            <div className="pt-1">
              <MiniSparkline values={[68, 72, 76, 80, 79, 85, analytics.avg_engagement_score]} color="#6366F1" />
            </div>
          </PanelCard>

          <PanelCard className="p-4 bg-white flex flex-col justify-between gap-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-amber-600" /> Active Pipeline
                </span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl font-bold text-slate-900 tabular-nums">
                    {analytics.qualified_count}
                  </span>
                  <span className="text-[11px] font-mono text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                    qualified+
                  </span>
                </div>
              </div>
            </div>
            <div className="pt-1">
              <MiniSparkline
                values={funnelSteps.map((s) => s.count)}
                color="#F59E0B"
              />
            </div>
          </PanelCard>
        </div>

        {/* ROW 2: MULTI-SERIES AREA/BAR TREND CHART + PIPELINE DONUT RING */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          <PanelCard className="xl:col-span-7 p-5 bg-white flex flex-col justify-between gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-[#0062E3]" />
                  <span>{windowDays}-Day Enquiry Velocity &amp; High-Intent Overlay</span>
                </h3>
                <div className="flex flex-wrap items-center gap-3 mt-1 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#0062E3]" /> Total Enquiries
                  </span>
                  {leads.length > 0 && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Qualified / Proposal / Won
                    </span>
                  )}
                </div>
              </div>

              <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 text-[11px] font-medium">
                <button
                  type="button"
                  onClick={() => setTrendChartMode('area')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                    trendChartMode === 'area'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LineChartIcon className="w-3 h-3" /> Area
                </button>
                <button
                  type="button"
                  onClick={() => setTrendChartMode('bar')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                    trendChartMode === 'bar'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BarChart3 className="w-3 h-3" /> Bars
                </button>
              </div>
            </div>

            <TrendAreaBarChart data={fullTrendPoints} mode={trendChartMode} />
          </PanelCard>

          <PanelCard className="xl:col-span-5 p-5 bg-white flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-emerald-600" />
                <span>Lead Pipeline Stage Mix</span>
              </h3>
              <span className="font-mono text-[11px] text-slate-400">
                Hover slice to inspect
              </span>
            </div>

            <PipelineDonutChart
              slices={donutSlices}
              centerHeadline={`${analytics.conversion_rate}%`}
              centerSublabel="Win Rate"
            />
          </PanelCard>
        </div>

        {/* ROW 3: CONVERSION FUNNEL + PRODUCT & SERVICE DEMAND COLUMN CHART */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <PanelCard className="lg:col-span-6 p-5 bg-white space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                <span>Pipeline Conversion Funnel</span>
              </h3>
              <span className="font-mono text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                {analytics.converted_count} / {analytics.total_enquiries} Converted
              </span>
            </div>

            <ConversionFunnelViz steps={funnelSteps} />
          </PanelCard>

          <PanelCard className="lg:col-span-6 p-5 bg-white flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5 text-[#0062E3]" />
                <span>Demand by Product, Tool &amp; Service</span>
              </h3>
              <span className="font-mono text-[11px] text-slate-400">
                Top {interestColumns.length} categories
              </span>
            </div>

            <ColumnDistributionChart data={interestColumns} height={225} />
          </PanelCard>
        </div>

        {/* ROW 4: ENGAGEMENT SCORE HISTOGRAM + DUAL-AXIS UTM ATTRIBUTION CHART */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <PanelCard className="lg:col-span-5 p-5 bg-white flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-amber-500" />
                <span>Lead Engagement Score Tiers</span>
              </h3>
              <span className="font-mono text-[11px] text-slate-500">
                Avg {analytics.avg_engagement_score} pts
              </span>
            </div>

            {leads.length > 0 ? (
              <ColumnDistributionChart data={scoreDistributionColumns} height={210} />
            ) : (
              <div className="h-[200px] flex items-center justify-center text-xs text-slate-400">
                Lead-level permission required to inspect score tier histogram.
              </div>
            )}
          </PanelCard>

          <PanelCard className="lg:col-span-7 p-5 bg-white flex flex-col justify-between gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-[#0062E3]" />
                <span>UTM Source Volume vs Avg Intent Score</span>
              </h3>
              <div className="flex items-center gap-3 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#93C5FD]" /> Volume (Left)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Avg Score (Right)
                </span>
              </div>
            </div>

            <DualMetricAttributionChart data={attributionData} />
          </PanelCard>
        </div>

        {/* ROW 5: TOP LANDING PAGES + CHANNEL PREFERENCES & CMS SNAPSHOT */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <PanelCard className="lg:col-span-7 p-5 bg-white space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Top Converting Landing Routes
              </h3>
              <span className="font-mono text-[11px] text-slate-400">Leads &bull; Intent Quality</span>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
              {analytics.top_source_pages.map((row, idx) => (
                <div
                  key={`${row.source_page}-${idx}`}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-5 h-5 rounded-md bg-slate-100 text-slate-600 font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="font-mono text-xs text-slate-800 truncate">{row.source_page || '/'}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="flex items-center gap-1.5" title="Average Lead Intent Score">
                      <RadialRingGauge
                        percent={Number(row.avg_score || 0)}
                        displayText={Number(row.avg_score || 0).toFixed(0)}
                        color={Number(row.avg_score || 0) >= 85 ? '#10B981' : '#0062E3'}
                        size={30}
                        strokeWidth={3.5}
                      />
                    </div>
                    <span className="font-mono text-xs font-bold text-slate-900 tabular-nums w-14 text-right">
                      {row.total} {row.total === 1 ? 'lead' : 'leads'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </PanelCard>

          <PanelCard className="lg:col-span-5 p-5 bg-white flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Preferred Contact Channels
                </h3>
                <span className="font-mono text-[11px] text-slate-400">{totalChannels} total</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(analytics.by_contact_method || []).map((c) => {
                  const method = (c.preferred_contact_method || 'email').toLowerCase();
                  const pct = totalChannels > 0 ? Math.round((c.total / totalChannels) * 100) : 0;
                  const Icon =
                    method === 'whatsapp'
                      ? MessageCircle
                      : method === 'phone'
                      ? PhoneCall
                      : Mail;
                  const ringColor =
                    method === 'whatsapp'
                      ? '#10B981'
                      : method === 'phone'
                      ? '#0062E3'
                      : '#8B5CF6';
                  const badgeStyle =
                    method === 'whatsapp'
                      ? 'text-emerald-600 bg-emerald-50 border-emerald-200'
                      : method === 'phone'
                      ? 'text-[#0062E3] bg-blue-50 border-blue-200'
                      : 'text-violet-600 bg-violet-50 border-violet-200';

                  return (
                    <div
                      key={c.preferred_contact_method}
                      className="p-3 rounded-xl border border-slate-200/80 bg-slate-50/50 flex flex-col items-center text-center gap-2"
                    >
                      <RadialRingGauge
                        percent={pct}
                        displayText={`${pct}%`}
                        color={ringColor}
                        size={52}
                        strokeWidth={5}
                      />
                      <div className="space-y-0.5">
                        <div className="inline-flex items-center gap-1 text-xs font-semibold text-slate-900 capitalize">
                          <span
                            className={`inline-flex items-center justify-center w-4 h-4 rounded border ${badgeStyle}`}
                          >
                            <Icon className="w-2.5 h-2.5" />
                          </span>
                          <span>{method}</span>
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {c.total} {c.total === 1 ? 'lead' : 'leads'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 grid grid-cols-4 gap-2 text-center">
              {[
                { label: 'Products', val: counts?.products_published ?? 0 },
                { label: 'Tools', val: counts?.tools_published ?? 0 },
                { label: 'Services', val: counts?.services_active ?? 0 },
                { label: 'Articles', val: counts?.articles_published ?? 0 },
              ].map((item) => (
                <div key={item.label} className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                  <div className="text-sm font-bold text-slate-900 tabular-nums">{item.val}</div>
                  <div className="text-[10px] font-mono text-slate-500">{item.label}</div>
                </div>
              ))}
            </div>
          </PanelCard>
        </div>
      </div>
    </div>
  );
};

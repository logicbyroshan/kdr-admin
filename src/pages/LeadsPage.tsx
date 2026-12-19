import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Globe,
  Inbox,
  Mail,
  MessageSquare,
  Phone,
  Save,
  Search,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { API_BASE_URL, panelApi } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { KDRSelect, KDRTextarea } from '../components/ui/FormControls';
import { AlertBanner, EmptyState, PanelButton, PanelCard, StatusBadge } from '../components/ui/Primitives';

interface LeadRecord {
  id: number;
  full_name: string;
  company_name: string;
  email: string;
  phone: string;
  enquiry_type: string;
  enquiry_type_display: string;
  subject: string;
  message: string;
  preferred_contact_method: string;
  requirement_context: string;
  source_page: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  engagement_score: number;
  status: string;
  status_display: string;
  admin_notes: string;
  created_at: string;
  updated_at: string;
}

const LEAD_STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'proposal_sent', label: 'Proposal Sent' },
  { value: 'converted', label: 'Converted' },
  { value: 'in_review', label: 'In Review' },
  { value: 'lost', label: 'Lost' },
  { value: 'closed', label: 'Closed' },
];

const PIPELINE_FILTER_PILLS: Array<{ value: string; label: string }> = [
  { value: '', label: 'All Leads' },
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'proposal_sent', label: 'Proposal' },
  { value: 'converted', label: 'Converted' },
  { value: 'lost', label: 'Lost' },
];

const scoreBadgeClass = (score: number) => {
  if (score >= 85) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (score >= 65) return 'bg-blue-50 text-[#0062E3] border-blue-200';
  if (score >= 45) return 'bg-amber-50 text-amber-700 border-amber-200';
  return 'bg-slate-100 text-slate-600 border-slate-200';
};

const STATUS_PILL_TONE: Record<string, { pill: string; dot: string }> = {
  new: { pill: 'bg-blue-50 text-[#0062E3] border-blue-200 hover:bg-blue-100/70', dot: 'bg-[#0062E3]' },
  contacted: { pill: 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200/70', dot: 'bg-slate-500' },
  qualified: { pill: 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100/70', dot: 'bg-indigo-600' },
  proposal_sent: { pill: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100/70', dot: 'bg-amber-500' },
  converted: { pill: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100/70', dot: 'bg-emerald-600' },
  in_review: { pill: 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100/70', dot: 'bg-amber-500' },
  lost: { pill: 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100/70', dot: 'bg-rose-600' },
  closed: { pill: 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200/70', dot: 'bg-slate-400' },
};

export const LeadsPage: React.FC = () => {
  const { can } = useAuth();
  const qc = useQueryClient();

  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'score'>('newest');
  const [selected, setSelected] = useState<LeadRecord | null>(null);
  const [leadStatus, setLeadStatus] = useState('new');
  const [notes, setNotes] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data: allLeads = [], isLoading } = useQuery<LeadRecord[]>({
    queryKey: ['panel-leads', q],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (q.trim()) params.q = q.trim();
      const res = await panelApi.get<LeadRecord[]>('/leads/', { params });
      return Array.isArray(res.data) ? res.data : [];
    },
  });

  const statusCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of allLeads) {
      map[item.status] = (map[item.status] || 0) + 1;
    }
    return map;
  }, [allLeads]);

  const leads = useMemo(() => {
    const filtered = statusFilter ? allLeads.filter((l) => l.status === statusFilter) : allLeads;
    if (sortBy === 'score') {
      return [...filtered].sort((a, b) => (b.engagement_score || 0) - (a.engagement_score || 0));
    }
    return filtered;
  }, [allLeads, statusFilter, sortBy]);

  useEffect(() => {
    if (!selected) return;
    const latest = allLeads.find((l) => l.id === selected.id);
    if (latest) {
      setSelected(latest);
      setLeadStatus(latest.status);
      setNotes(latest.admin_notes || '');
    }
  }, [allLeads, selected?.id]);

  const openLead = (row: LeadRecord) => {
    setSelected(row);
    setLeadStatus(row.status);
    setNotes(row.admin_notes || '');
  };

  const selectedIndex = useMemo(
    () => (selected ? leads.findIndex((l) => l.id === selected.id) : -1),
    [leads, selected]
  );

  const updateLead = useMutation({
    mutationFn: async () => {
      if (!selected) throw new Error('No lead selected');
      return (
        await panelApi.patch<LeadRecord>(`/leads/${selected.id}/`, {
          status: leadStatus,
          admin_notes: notes,
        })
      ).data;
    },
    onSuccess: (saved) => {
      setSelected(saved);
      setFeedback(`Updated lead #${saved.id} (${saved.full_name}) to "${saved.status_display || saved.status}".`);
      qc.invalidateQueries({ queryKey: ['panel-leads'] });
      qc.invalidateQueries({ queryKey: ['panel-dashboard'] });
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      setFeedback(`Failed to update lead: ${JSON.stringify(e.response?.data || e.message)}`);
    },
  });

  const quickStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: string }) =>
      (await panelApi.patch<LeadRecord>(`/leads/${id}/`, { status })).data,
    onSuccess: (saved) => {
      if (selected?.id === saved.id) {
        setSelected(saved);
        setLeadStatus(saved.status);
      }
      setFeedback(`Moved lead #${saved.id} (${saved.full_name}) to "${saved.status_display || saved.status}".`);
      qc.invalidateQueries({ queryKey: ['panel-leads'] });
      qc.invalidateQueries({ queryKey: ['panel-dashboard'] });
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      setFeedback(`Stage update failed: ${JSON.stringify(e.response?.data || e.message)}`);
    },
  });

  const exportUrl = useMemo(() => {
    const sp = new URLSearchParams();
    if (statusFilter) sp.set('status', statusFilter);
    if (q.trim()) sp.set('q', q.trim());
    const qs = sp.toString();
    return `${API_BASE_URL}/panel/leads/export/${qs ? `?${qs}` : ''}`;
  }, [statusFilter, q]);

  return (
    <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden flex flex-col gap-3">
      {feedback && (
        <div className="shrink-0">
          <AlertBanner message={feedback} onDismiss={() => setFeedback(null)} />
        </div>
      )}

      {/* Compact Top CRM Filter & Action Bar */}
      <PanelCard className="shrink-0 p-3 bg-white flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-label="Search name, organization, email, phone" placeholder="Search name, organization, email, phone..."
                className="w-full h-8 pl-8 pr-7 rounded-lg border border-slate-200 bg-slate-50/80 focus:bg-white text-xs text-slate-800 focus:outline-none focus:border-[#0062E3] focus:ring-2 focus:ring-blue-100"
              />
              {q && (
                <button
                  type="button"
                  onClick={() => setQ('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSortBy((prev) => (prev === 'newest' ? 'score' : 'newest'))}
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5"
              title="Toggle lead sort order"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
              <span>{sortBy === 'score' ? 'Highest Score' : 'Newest First'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-[11px] px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-slate-700 tabular-nums">
              {leads.length} {leads.length === 1 ? 'lead' : 'leads'}
            </span>
            {can('leads.export') && (
              <a
                href={exportUrl}
                download
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-slate-900 text-white hover:bg-slate-800 text-xs font-medium transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </a>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
          {PIPELINE_FILTER_PILLS.map((pill) => {
            const count = pill.value ? statusCounts[pill.value] || 0 : allLeads.length;
            const active = statusFilter === pill.value;
            return (
              <button
                key={pill.value || 'all'}
                type="button"
                onClick={() => setStatusFilter(pill.value)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-[#0062E3] text-white shadow-xs'
                    : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`font-mono text-[10px] tabular-nums px-1.5 py-0.2 rounded-full ${
                    active ? 'bg-white/20 text-white' : 'bg-white text-slate-500'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </PanelCard>

      {/* Main Split Master-Detail CRM Workspace */}
      <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] gap-4 items-stretch">
        <PanelCard
          className={`${
            selected ? 'lg:col-span-7 xl:col-span-7' : 'lg:col-span-12'
          } lg:h-full lg:min-h-0 flex flex-col overflow-hidden bg-white`}
        >
          <div className="shrink-0 px-4 py-2.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between text-[11px] text-slate-500">
            <span className="font-semibold uppercase tracking-wider">
              Enquiry Queue {statusFilter ? `• ${statusFilter.replace('_', ' ')}` : ''}
            </span>
            {selected && (
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="text-[#0062E3] hover:underline font-medium"
              >
                Expand full table
              </button>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
            {isLoading ? (
              <div className="p-8 text-center text-xs text-slate-500">Loading enquiries...</div>
            ) : leads.length === 0 ? (
              <EmptyState
                icon={<Inbox className="w-5 h-5" />}
                title="No enquiries match current filter"
                description="Try clearing search keywords or switching pipeline stage tabs above."
              />
            ) : (
              <table className="w-full text-left border-collapse table-fixed">
                <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-sm border-b border-slate-200 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-2.5 pl-4 pr-2 w-12">#</th>
                    <th className="py-2.5 px-2">Contact &amp; Org</th>
                    <th className={`py-2.5 px-2 ${selected ? 'w-32' : 'w-40'}`}>Interest</th>
                    {!selected && <th className="py-2.5 px-2 w-44 hidden xl:table-cell">Source Page</th>}
                    <th className="py-2.5 px-2 w-16 text-center">Score</th>
                    <th className="py-2.5 px-2 w-36">Stage</th>
                    {!selected && <th className="py-2.5 pl-2 pr-4 w-24 text-right">Date</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {leads.map((row) => {
                    const isSelected = selected?.id === row.id;
                    return (
                      <tr
                        key={row.id}
                        onClick={() => openLead(row)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-blue-50/85 border-l-2 border-l-[#0062E3]'
                            : row.status === 'new'
                            ? 'bg-white hover:bg-slate-50/90'
                            : 'bg-white hover:bg-slate-50/75'
                        }`}
                      >
                        <td className="py-2.5 pl-4 pr-2 font-mono text-[11px] text-slate-400 tabular-nums align-top">
                          #{row.id}
                        </td>
                        <td className="py-2.5 px-2 min-w-0 align-top">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {row.status === 'new' && (
                              <span className="w-1.5 h-1.5 rounded-full bg-[#0062E3] shrink-0" title="New unread lead" />
                            )}
                            <span className="font-semibold text-slate-900 truncate">{row.full_name}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {row.company_name || row.email}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 min-w-0 align-top">
                          <span className="text-slate-700 font-medium truncate block">
                            {row.enquiry_type_display || row.enquiry_type}
                          </span>
                          {selected && (
                            <span className="text-[10px] font-mono text-slate-400 truncate block">
                              {new Date(row.created_at).toLocaleDateString()}
                            </span>
                          )}
                        </td>
                        {!selected && (
                          <td className="py-2.5 px-2 hidden xl:table-cell align-top">
                            <span className="font-mono text-[11px] text-slate-500 truncate block">
                              {row.source_page || '/'}
                            </span>
                            {row.utm_source && (
                              <span className="text-[10px] text-slate-400 truncate block">
                                via {row.utm_source}
                              </span>
                            )}
                          </td>
                        )}
                        <td className="py-2.5 px-2 text-center align-top">
                          <span
                            className={`inline-block font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded border tabular-nums ${scoreBadgeClass(
                              row.engagement_score
                            )}`}
                          >
                            {row.engagement_score}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 align-top" onClick={(e) => e.stopPropagation()}>
                          {can('leads.manage') ? (
                            <KDRSelect
                              variant="pill"
                              uiSize="sm"
                              searchable={false}
                              dotClassName={(STATUS_PILL_TONE[row.status] || STATUS_PILL_TONE.contacted).dot}
                              className={(STATUS_PILL_TONE[row.status] || STATUS_PILL_TONE.contacted).pill}
                              value={row.status}
                              onValueChange={(nextStatus) => {
                                if (nextStatus !== row.status) {
                                  quickStatusMutation.mutate({ id: row.id, status: nextStatus });
                                }
                              }}
                              aria-label={`Change stage for ${row.full_name}`}
                            >
                              {LEAD_STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </KDRSelect>
                          ) : (
                            <StatusBadge status={row.status} />
                          )}
                        </td>
                        {!selected && (
                          <td className="py-2.5 pl-2 pr-4 text-right font-mono text-[11px] text-slate-400 tabular-nums align-top">
                            {new Date(row.created_at).toLocaleDateString()}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </PanelCard>

        {selected && (
          <PanelCard className="lg:col-span-5 xl:col-span-5 lg:h-full lg:min-h-0 flex flex-col overflow-hidden bg-white">
            {/* Fixed Detail Header */}
            <div className="shrink-0 px-4 py-3 border-b border-slate-100 bg-slate-50/75 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] uppercase font-semibold text-[#0062E3]">
                    Lead #{selected.id}
                  </span>
                  <span
                    className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded border ${scoreBadgeClass(
                      selected.engagement_score
                    )}`}
                  >
                    Score {selected.engagement_score}/100
                  </span>
                </div>
                <h3 className="text-sm font-bold text-slate-900 truncate mt-0.5">{selected.full_name}</h3>
                {selected.company_name && (
                  <p className="text-xs text-slate-500 truncate">{selected.company_name}</p>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={selectedIndex <= 0}
                  onClick={() => selectedIndex > 0 && openLead(leads[selectedIndex - 1])}
                  className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                  title="Previous lead"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={selectedIndex < 0 || selectedIndex >= leads.length - 1}
                  onClick={() =>
                    selectedIndex >= 0 && selectedIndex < leads.length - 1 && openLead(leads[selectedIndex + 1])
                  }
                  className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                  title="Next lead"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
                  title="Close drawer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Lead Body */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 text-xs">
              {/* Contact & Direct Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <a
                  href={`mailto:${selected.email}`}
                  className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 transition-colors flex items-center gap-2 min-w-0"
                >
                  <Mail className="w-3.5 h-3.5 text-[#0062E3] shrink-0" />
                  <div className="min-w-0">
                    <span className="block text-[10px] font-mono uppercase text-slate-400">Email</span>
                    <span className="font-medium text-slate-800 truncate block">{selected.email || '—'}</span>
                  </div>
                </a>
                <a
                  href={selected.phone ? `tel:${selected.phone}` : undefined}
                  className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 transition-colors flex items-center gap-2 min-w-0"
                >
                  <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <div className="min-w-0">
                    <span className="block text-[10px] font-mono uppercase text-slate-400">Phone</span>
                    <span className="font-medium text-slate-800 font-mono truncate block">
                      {selected.phone || '—'}
                    </span>
                  </div>
                </a>
              </div>

              {/* Attribution Metadata Pills */}
              <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/90 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                    <Sparkles className="w-3.5 h-3.5 text-[#0062E3]" />
                    <span>{selected.enquiry_type_display || selected.enquiry_type}</span>
                  </span>
                  <StatusBadge status={selected.status} />
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-slate-200/70 text-[11px]">
                  <div className="min-w-0">
                    <span className="text-[10px] font-mono uppercase text-slate-400 block">Preferred Contact</span>
                    <span className="font-medium text-slate-700 capitalize inline-flex items-center gap-1 mt-0.5">
                      <MessageSquare className="w-3 h-3 text-slate-400" />
                      {selected.preferred_contact_method || 'Email'}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-mono uppercase text-slate-400 block">Captured On</span>
                    <span className="font-mono text-slate-700 mt-0.5 block">
                      {new Date(selected.created_at).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="col-span-2 min-w-0">
                    <span className="text-[10px] font-mono uppercase text-slate-400 block">Source URL / Page</span>
                    <span className="font-mono text-slate-700 inline-flex items-center gap-1 truncate max-w-full mt-0.5">
                      <Globe className="w-3 h-3 text-slate-400 shrink-0" />
                      {selected.source_page || '/'}
                    </span>
                  </div>
                </div>

                {(selected.utm_source || selected.utm_medium || selected.utm_campaign || selected.requirement_context) && (
                  <div className="flex flex-wrap gap-1.5 pt-1.5 border-t border-slate-200/70">
                    {selected.utm_source && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] text-slate-600">
                        <Tag className="w-2.5 h-2.5 text-[#0062E3]" /> src:{selected.utm_source}
                      </span>
                    )}
                    {selected.utm_medium && (
                      <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] text-slate-600">
                        med:{selected.utm_medium}
                      </span>
                    )}
                    {selected.utm_campaign && (
                      <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] text-slate-600">
                        cmp:{selected.utm_campaign}
                      </span>
                    )}
                    {selected.requirement_context && (
                      <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-[10px] font-medium text-[#0062E3]">
                        {selected.requirement_context}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Enquiry Subject & Message */}
              <div className="space-y-1.5">
                <span className="block text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  Requirement Message
                </span>
                <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1.5">
                  {selected.subject && <p className="font-semibold text-slate-900">{selected.subject}</p>}
                  <p className="text-slate-700 whitespace-pre-wrap leading-relaxed">
                    {selected.message || 'No additional requirement notes provided.'}
                  </p>
                </div>
              </div>

              {/* Triage Controls */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <KDRSelect
                  label="Pipeline Stage"
                  value={leadStatus}
                  disabled={!can('leads.manage')}
                  onChange={(e) => setLeadStatus(e.target.value)}
                >
                  {LEAD_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </KDRSelect>

                <KDRTextarea
                  label="Internal CRM & Follow-up Notes"
                  rows={4}
                  disabled={!can('leads.manage')}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Record call outcomes, quoted licensing plan, or follow-up dates..."
                />
              </div>
            </div>

            {/* Pinned Detail Footer */}
            {can('leads.manage') && (
              <div className="shrink-0 px-4 py-3 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400 font-mono">
                  Updated {new Date(selected.updated_at).toLocaleDateString()}
                </span>
                <PanelButton
                  type="button"
                  size="sm"
                  loading={updateLead.isPending}
                  onClick={() => updateLead.mutate()}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Pipeline Update</span>
                </PanelButton>
              </div>
            )}
          </PanelCard>
        )}
      </div>
    </div>
  );
};

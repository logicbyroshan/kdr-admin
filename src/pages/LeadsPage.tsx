import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ColumnDef } from '@tanstack/react-table';
import { Download, Search, X } from 'lucide-react';
import { API_BASE_URL, panelApi } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { DataTable, PanelButton, PanelCard, StatusBadge } from '../components/ui/Primitives';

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
  admin_notes: string;
  created_at: string;
}

const LEAD_STATUSES = [
  'new',
  'contacted',
  'qualified',
  'proposal_sent',
  'converted',
  'lost',
];

export const LeadsPage: React.FC = () => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selected, setSelected] = useState<LeadRecord | null>(null);
  const [editStatus, setEditStatus] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const { data: leads = [], isLoading } = useQuery({
    queryKey: ['panel-leads', search, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search) params.set('q', search);
      if (statusFilter) params.set('status', statusFilter);
      return (await panelApi.get<LeadRecord[]>(`/leads/?${params.toString()}`)).data;
    },
  });

  useEffect(() => {
    if (!selected && leads.length > 0) {
      const first = leads[0];
      setSelected(first);
      setEditStatus(first.status);
      setEditNotes(first.admin_notes || '');
    }
  }, [leads, selected]);

  const updateLead = useMutation({
    mutationFn: async (payload: { id: number; status: string; admin_notes: string }) =>
      (await panelApi.patch<LeadRecord>(`/leads/${payload.id}/`, {
        status: payload.status,
        admin_notes: payload.admin_notes,
      })).data,
    onSuccess: (updated) => {
      setSelected(updated);
      qc.invalidateQueries({ queryKey: ['panel-leads'] });
      qc.invalidateQueries({ queryKey: ['panel-dashboard'] });
    },
  });

  const columns = useMemo<ColumnDef<LeadRecord, unknown>[]>(
    () => [
      {
        accessorKey: 'id',
        header: 'ID',
        cell: (info) => <span className="font-mono text-[11px] text-slate-500">#{String(info.getValue())}</span>,
      },
      {
        accessorKey: 'full_name',
        header: 'Contact',
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-slate-900">{row.original.full_name}</p>
            <p className="text-[11px] text-slate-500">{row.original.company_name || row.original.email}</p>
          </div>
        ),
      },
      {
        accessorKey: 'enquiry_type_display',
        header: 'Interest',
      },
      {
        accessorKey: 'source_page',
        header: 'Source',
        cell: (info) => <span className="font-mono text-[11px]">{String(info.getValue() || '/')}</span>,
      },
      {
        accessorKey: 'engagement_score',
        header: 'Score',
        cell: (info) => <span className="font-mono tabular-nums">{String(info.getValue())}</span>,
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: (info) => <StatusBadge status={String(info.getValue())} />,
      },
      {
        accessorKey: 'created_at',
        header: 'Date',
        cell: (info) => (
          <span className="text-[11px] text-slate-500">
            {new Date(String(info.getValue())).toLocaleDateString()}
          </span>
        ),
      },
    ],
    []
  );

  const openLead = (lead: LeadRecord) => {
    setSelected(lead);
    setEditStatus(lead.status);
    setEditNotes(lead.admin_notes || '');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Enquiries & Leads CRM</h2>
          <p className="text-xs text-slate-500">
            Track incoming website enquiries, qualification stages, campaign attribution, and follow-up notes.
          </p>
        </div>

        {can('leads.export') && (
          <a
            href={`${API_BASE_URL}/panel/leads/export/`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </a>
        )}
      </div>

      {/* Filters */}
      <PanelCard className="p-3.5 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, company, email, phone..."
            className="w-full pl-8 pr-3 py-1.5 rounded-md border border-slate-200 text-xs focus:border-[#0062E3] focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 rounded-md border border-slate-200 text-xs bg-white focus:border-[#0062E3] focus:outline-none"
          aria-label="Filter leads by status"
        >
          <option value="">All Statuses</option>
          {LEAD_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, ' ').toUpperCase()}
            </option>
          ))}
        </select>
      </PanelCard>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <PanelCard className={selected ? 'xl:col-span-7 overflow-hidden' : 'xl:col-span-12 overflow-hidden'}>
          {isLoading ? (
            <div className="p-8 text-xs text-slate-500">Loading leads...</div>
          ) : (
            <DataTable
              data={leads}
              columns={columns}
              onRowClick={openLead}
              emptyTitle="No enquiries match current filter"
              emptyDescription="Submitted contact and walkthrough forms appear here automatically."
            />
          )}
        </PanelCard>

        {selected && (
          <PanelCard className="xl:col-span-5 xl:sticky xl:top-20 p-5 space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <span className="text-[11px] font-mono text-slate-400">LEAD #{selected.id}</span>
                <h3 className="text-sm font-semibold text-slate-900">{selected.full_name}</h3>
                <p className="text-xs text-slate-500">{selected.company_name || 'Direct Enquiry'}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
                aria-label="Close lead details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block text-[11px]">Phone / WhatsApp</span>
                <span className="font-medium text-slate-900">{selected.phone || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Email</span>
                <span className="font-medium text-slate-900 break-all">{selected.email}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Interest</span>
                <span className="font-medium text-slate-900">{selected.enquiry_type_display}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Preferred Channel</span>
                <span className="font-medium text-slate-900 capitalize">{selected.preferred_contact_method}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Context</span>
                <span className="text-slate-700">{selected.requirement_context || 'Standard'}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">UTM Campaign</span>
                <span className="font-mono text-[11px] text-slate-700">
                  {[selected.utm_source, selected.utm_medium, selected.utm_campaign].filter(Boolean).join(' / ') || 'Direct / Organic'}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-md bg-slate-50 border border-slate-200/80 text-xs space-y-1">
              <span className="font-semibold text-slate-900 block">{selected.subject}</span>
              <p className="text-slate-600 leading-relaxed whitespace-pre-line">{selected.message}</p>
            </div>

            {can('leads.manage') && (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Lead Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-md border border-slate-200 text-xs bg-white focus:border-[#0062E3] focus:outline-none"
                  >
                    {LEAD_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s.replace(/_/g, ' ').toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Internal Follow-up Notes</label>
                  <textarea
                    rows={3}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Record call outcomes, next follow-up date, quote sent..."
                    className="w-full px-3 py-2 rounded-md border border-slate-200 text-xs focus:border-[#0062E3] focus:outline-none"
                  />
                </div>

                <PanelButton
                  type="button"
                  disabled={updateLead.isPending}
                  onClick={() =>
                    updateLead.mutate({ id: selected.id, status: editStatus, admin_notes: editNotes })
                  }
                  className="w-full"
                >
                  {updateLead.isPending ? 'Saving...' : 'Update Lead'}
                </PanelButton>
              </div>
            )}
          </PanelCard>
        )}
      </div>
    </div>
  );
};


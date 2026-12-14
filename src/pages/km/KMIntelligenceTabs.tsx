import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, HelpCircle, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { panelApi } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { KDRConfirmDialog, KDRInput, KDRSelect, KDRTextarea } from '../../components/ui/FormControls';
import { EmptyState, PanelButton, PanelCard, StatusBadge } from '../../components/ui/Primitives';
import type { KMAnswerTemplate, KMConflictRecord, KMPredefinedQA } from './types';

const formatErr = (err: unknown, label: string) => {
  const e = err as { response?: { data?: unknown }; message?: string };
  return `Error (${label}): ${e.response?.data ? JSON.stringify(e.response.data) : e.message}`;
};

export const KMQABankTab: React.FC<{ onNotify: (msg: string) => void }> = ({ onNotify }) => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [prodFilter, setProdFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showCreate, setShowCreate] = useState(false);
  const [confirmDeleteQa, setConfirmDeleteQa] = useState<KMPredefinedQA | null>(null);

  const [form, setForm] = useState({
    product_slug: 'cardflow',
    intent: 'factual',
    language: 'en',
    canonical_question: '',
    short_answer: '',
    detailed_answer: '',
    phrasings_raw: '',
  });

  const { data: qas = [] } = useQuery<KMPredefinedQA[]>({
    queryKey: ['km-qa-bank', prodFilter, statusFilter, search],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (prodFilter !== 'all') params.product_slug = prodFilter;
      if (statusFilter !== 'all') params.approval_status = statusFilter;
      if (search.trim()) params.q = search.trim();
      return (await panelApi.get<KMPredefinedQA[]>('/km/qa-bank/', { params })).data;
    },
  });

  const createMutation = useMutation({
    mutationFn: async () =>
      (
        await panelApi.post('/km/qa-bank/', {
          product_slug: form.product_slug,
          intent: form.intent,
          language: form.language,
          canonical_question: form.canonical_question.trim(),
          short_answer: form.short_answer.trim(),
          detailed_answer: form.detailed_answer.trim(),
          alternative_phrasings: form.phrasings_raw
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          approval_status: 'draft',
        })
      ).data,
    onSuccess: () => {
      setShowCreate(false);
      setForm({
        product_slug: 'cardflow',
        intent: 'factual',
        language: 'en',
        canonical_question: '',
        short_answer: '',
        detailed_answer: '',
        phrasings_raw: '',
      });
      qc.invalidateQueries({ queryKey: ['km-qa-bank'] });
      qc.invalidateQueries({ queryKey: ['km-dashboard'] });
      onNotify('Saved new Predefined Q&A as Draft (requires Approval before assistant use).');
    },
    onError: (err) => onNotify(formatErr(err, 'Create Q&A')),
  });

  const approveMutation = useMutation({
    mutationFn: async (id: number) => panelApi.post(`/km/qa-bank/${id}/approve/`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['km-qa-bank'] });
      qc.invalidateQueries({ queryKey: ['km-dashboard'] });
      onNotify('Predefined Q&A approved & indexed cleanly.');
    },
    onError: (err) => onNotify(formatErr(err, 'Approve Q&A')),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/km/qa-bank/${id}/`),
    onSuccess: () => {
      setConfirmDeleteQa(null);
      qc.invalidateQueries({ queryKey: ['km-qa-bank'] });
      qc.invalidateQueries({ queryKey: ['km-dashboard'] });
      onNotify('Predefined Q&A deleted.');
    },
    onError: (err) => {
      setConfirmDeleteQa(null);
      onNotify(formatErr(err, 'Delete Q&A'));
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-60">
            <KDRInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search canonical Q&A..."
            />
          </div>
          <div className="w-44">
            <KDRSelect value={prodFilter} onChange={(e) => setProdFilter(e.target.value)}>
              <option value="all">All Products</option>
              <option value="cardflow">CardFlow</option>
              <option value="vidyaflow">VidyaFlow</option>
              <option value="printflow">PrintFlow</option>
              <option value="eazeflow">EazeFlow</option>
              <option value="web_services">Web Services</option>
              <option value="corporate">General / Corporate</option>
            </KDRSelect>
          </div>
          <div className="w-44">
            <KDRSelect value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All Approval States</option>
              <option value="approved">Approved</option>
              <option value="draft">Draft (Pending Review)</option>
            </KDRSelect>
          </div>
        </div>
        {can('km.edit') && (
          <PanelButton type="button" size="sm" onClick={() => setShowCreate(!showCreate)}>
            <Plus className="w-3.5 h-3.5" /> {showCreate ? 'Close Form' : 'Add Predefined Q&A'}
          </PanelButton>
        )}
      </div>

      {showCreate && (
        <PanelCard className="p-5 space-y-3 border-blue-200 bg-blue-50/30">
          <h4 className="text-sm font-semibold text-slate-900">Create Draft Predefined Q&amp;A</h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <KDRSelect
              label="Product"
              value={form.product_slug}
              onChange={(e) => setForm({ ...form, product_slug: e.target.value })}
            >
              <option value="cardflow">CardFlow</option>
              <option value="vidyaflow">VidyaFlow</option>
              <option value="printflow">PrintFlow</option>
              <option value="eazeflow">EazeFlow</option>
              <option value="web_services">Web Services</option>
              <option value="corporate">KDR General</option>
            </KDRSelect>
            <KDRSelect label="Intent" value={form.intent} onChange={(e) => setForm({ ...form, intent: e.target.value })}>
              <option value="factual">Factual</option>
              <option value="feature">Feature &amp; Limits</option>
              <option value="pricing">Pricing</option>
              <option value="comparison">Comparison</option>
              <option value="troubleshooting">Troubleshooting</option>
              <option value="sales">Sales Pitch</option>
              <option value="objection">Objection Counter</option>
              <option value="support">Support</option>
            </KDRSelect>
            <KDRSelect
              label="Language"
              value={form.language}
              onChange={(e) => setForm({ ...form, language: e.target.value })}
            >
              <option value="en">English</option>
              <option value="hi_en">Hinglish</option>
            </KDRSelect>
          </div>
          <KDRInput
            label="Canonical Question"
            required
            value={form.canonical_question}
            onChange={(e) => setForm({ ...form, canonical_question: e.target.value })}
            placeholder="How many cards are supported in CardFlow Starter?"
          />
          <KDRTextarea
            label="Short Executive Answer"
            rows={2}
            value={form.short_answer}
            onChange={(e) => setForm({ ...form, short_answer: e.target.value })}
          />
          <KDRTextarea
            label="Detailed Verified Markdown Answer"
            required
            rows={3}
            value={form.detailed_answer}
            onChange={(e) => setForm({ ...form, detailed_answer: e.target.value })}
          />
          <KDRTextarea
            label="Alternative Phrasings (one per line)"
            rows={2}
            value={form.phrasings_raw}
            onChange={(e) => setForm({ ...form, phrasings_raw: e.target.value })}
          />
          <PanelButton
            type="button"
            size="sm"
            loading={createMutation.isPending}
            onClick={() => createMutation.mutate()}
            disabled={!form.canonical_question.trim() || !form.detailed_answer.trim()}
          >
            Save Draft Q&amp;A
          </PanelButton>
        </PanelCard>
      )}

      <PanelCard className="p-4 space-y-2.5">
        {qas.length === 0 ? (
          <EmptyState
            icon={<HelpCircle className="w-5 h-5" />}
            title="No Predefined Q&As matched"
            description="Adjust filters or add a new approved calling-team Q&A entry."
          />
        ) : (
          qas.map((qa) => (
            <div
              key={qa.id}
              className="p-3.5 rounded-lg border border-slate-200 flex flex-wrap items-start justify-between gap-3 text-xs"
            >
              <div className="space-y-1 flex-1 min-w-[260px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-900">{qa.canonical_question}</span>
                  <StatusBadge status={qa.approval_status === 'approved' ? 'active' : 'draft'} />
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-mono text-slate-600">
                    {qa.product_display} · {qa.intent} · {qa.language.toUpperCase()}
                  </span>
                  <span className="text-[10px] text-slate-400">Hits: {qa.hit_count}</span>
                </div>
                <p className="text-slate-600">{qa.short_answer || qa.detailed_answer.slice(0, 180)}</p>
              </div>
              <div className="flex items-center gap-2">
                {qa.approval_status !== 'approved' && (can('km.approve') || can('km.publish')) && (
                  <PanelButton
                    type="button"
                    size="xs"
                    loading={approveMutation.isPending}
                    onClick={() => approveMutation.mutate(qa.id)}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                  </PanelButton>
                )}
                {can('km.delete') && (
                  <PanelButton
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => setConfirmDeleteQa(qa)}
                    title="Delete Q&A"
                    aria-label={`Delete Q&A ${qa.canonical_question}`}
                    className="text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </PanelButton>
                )}
              </div>
            </div>
          ))
        )}
      </PanelCard>

      <KDRConfirmDialog
        isOpen={Boolean(confirmDeleteQa)}
        title="Delete Predefined Q&A"
        message={`Delete "${confirmDeleteQa?.canonical_question}" from the Q&A Bank?`}
        confirmLabel="Delete Q&A"
        danger
        loading={deleteMutation.isPending}
        onCancel={() => setConfirmDeleteQa(null)}
        onConfirm={() => {
          if (confirmDeleteQa) deleteMutation.mutate(confirmDeleteQa.id);
        }}
      />
    </div>
  );
};

export const KMTemplatesTab: React.FC = () => {
  const { data: templates = [] } = useQuery<KMAnswerTemplate[]>({
    queryKey: ['km-answer-templates'],
    queryFn: async () => (await panelApi.get<KMAnswerTemplate[]>('/km/answer-templates/')).data,
  });

  return (
    <PanelCard className="p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">Reusable Answer Templates ({templates.length})</h3>
        <span className="text-xs text-slate-500">Enforced during Predefined Q&amp;A and structured retrieval formatting</span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        {templates.map((tpl) => (
          <div key={tpl.id} className="p-3.5 rounded-lg border border-slate-200 space-y-1.5 bg-slate-50/50">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-900">{tpl.name}</span>
              <span className="px-2 py-0.5 rounded bg-blue-50 text-[#0062E3] font-mono text-[10px]">
                {tpl.intent}
              </span>
            </div>
            <p className="text-slate-600">{tpl.description}</p>
            <pre className="p-2.5 rounded bg-white border border-slate-200 text-[11px] font-mono overflow-x-auto text-slate-700 whitespace-pre-wrap">
              {tpl.structure_markdown}
            </pre>
          </div>
        ))}
      </div>
    </PanelCard>
  );
};

export const KMConflictsTab: React.FC<{ onNotify: (msg: string) => void }> = ({ onNotify }) => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'resolved'>('open');

  const { data: conflicts = [] } = useQuery<KMConflictRecord[]>({
    queryKey: ['km-conflicts', statusFilter],
    queryFn: async () => {
      const params = statusFilter === 'all' ? {} : { status: statusFilter };
      return (await panelApi.get<KMConflictRecord[]>('/km/conflicts/', { params })).data;
    },
  });

  const resolveMutation = useMutation({
    mutationFn: async ({ id, action }: { id: number; action: 'resolve' | 'dismiss' }) =>
      panelApi.post(`/km/conflicts/${id}/${action}/`, {}),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['km-conflicts'] });
      qc.invalidateQueries({ queryKey: ['km-dashboard'] });
      onNotify(vars.action === 'resolve' ? 'Conflict marked resolved.' : 'Conflict dismissed.');
    },
    onError: (err) => onNotify(formatErr(err, 'Resolve conflict')),
  });

  return (
    <PanelCard className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-600" />
          <h3 className="text-sm font-semibold text-slate-900">Source-of-Truth Conflict Registry</h3>
        </div>
        <div className="w-48">
          <KDRSelect
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'open' | 'resolved')}
          >
            <option value="open">Open Conflicts Only</option>
            <option value="resolved">Resolved</option>
            <option value="all">All Records</option>
          </KDRSelect>
        </div>
      </div>

      {conflicts.length === 0 ? (
        <EmptyState
          icon={<ShieldAlert className="w-5 h-5" />}
          title="No source conflicts"
          description="No conflicting knowledge claims matched the selected filter."
        />
      ) : (
        <div className="space-y-3 text-xs">
          {conflicts.map((c) => (
            <div key={c.id} className="p-4 rounded-lg border border-amber-200 bg-amber-50/30 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">{c.title}</span>
                <div className="flex items-center gap-1.5 font-mono text-[10px]">
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">{c.product_display}</span>
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 uppercase">{c.severity}</span>
                  <StatusBadge status={c.status === 'open' ? 'pending' : 'resolved'} />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <div className="p-2.5 rounded bg-white border border-slate-200">
                  <div className="text-[10px] font-mono text-[#0062E3] mb-1">
                    Source A (Rank {c.source_a_rank}): {c.source_a_label}
                  </div>
                  <div className="text-slate-700">{c.source_a_value}</div>
                </div>
                <div className="p-2.5 rounded bg-white border border-slate-200">
                  <div className="text-[10px] font-mono text-purple-700 mb-1">
                    Source B (Rank {c.source_b_rank}): {c.source_b_label}
                  </div>
                  <div className="text-slate-700">{c.source_b_value}</div>
                </div>
              </div>

              {c.recommended_truth && (
                <div className="text-xs text-slate-700">
                  <strong className="text-slate-900">Recommended Guidance:</strong> {c.recommended_truth}
                </div>
              )}

              {c.status === 'open' && (can('km.approve') || can('km.manage')) && (
                <div className="flex items-center gap-2 pt-1">
                  <PanelButton
                    type="button"
                    size="sm"
                    loading={resolveMutation.isPending}
                    onClick={() => resolveMutation.mutate({ id: c.id, action: 'resolve' })}
                  >
                    Resolve with Recommended Truth
                  </PanelButton>
                  <PanelButton
                    type="button"
                    size="sm"
                    variant="outline"
                    loading={resolveMutation.isPending}
                    onClick={() => resolveMutation.mutate({ id: c.id, action: 'dismiss' })}
                  >
                    Dismiss Distinction
                  </PanelButton>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </PanelCard>
  );
};

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Copy,
  HelpCircle,
  MessageSquareQuote,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { panelApi } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { KDRCalendarView, KDRDateTimePicker, type CalendarEventItem } from '../../components/ui/CalendarSystem';
import { KDRInput, KDRModal, KDRSelect, KDRTextarea } from '../../components/ui/FormControls';
import { PanelButton, PanelCard, StatusBadge } from '../../components/ui/Primitives';

export interface KMPricingPlan {
  id: number;
  product_slug: string;
  product_display: string;
  plan_name: string;
  badge: string;
  price_display: string;
  numeric_price: string;
  currency: string;
  billing_period: string;
  setup_fee_display: string;
  included_features: string[];
  feature_limits: string;
  user_limit: string;
  capacity_limit: string;
  addons: string[];
  additional_usage_charges: string;
  discount_notes: string;
  eligibility: string;
  promotional_terms: string;
  renewal_conditions: string;
  effective_date: string | null;
  expiry_date: string | null;
  is_active: boolean;
  is_current: boolean;
  approval_status: string;
  verified_at: string | null;
  verified_by_username?: string;
  next_review_at: string | null;
  is_expired: boolean;
  is_stale: boolean;
}

export interface KMProductFeature {
  id: number;
  product_slug: string;
  product_display: string;
  name: string;
  category: string;
  description: string;
  customer_benefit: string;
  availability_status: 'available' | 'available_with_limitations' | 'under_development' | 'planned' | 'discontinued';
  availability_display: string;
  limitations: string;
  applicable_plans: string[];
  approval_status: string;
  verified_at: string | null;
  next_review_at: string | null;
  is_stale: boolean;
}

export interface KMCustomerFAQ {
  id: number;
  product_slug: string;
  product_display: string;
  category: string;
  question: string;
  answer: string;
  tags: string[];
  related_plan_name: string;
  approval_status: string;
  verified_at: string | null;
}

export interface KMSalesPlaybook {
  id: number;
  entry_type: string;
  entry_type_display: string;
  product_slug: string;
  product_display: string;
  title: string;
  objection_category: string;
  customer_statement: string;
  recommended_response: string;
  supporting_facts: string;
  relevant_limitations: string;
  followup_question: string;
  version: number;
  approval_status: string;
  last_verified_at: string | null;
  next_review_at: string | null;
}

export interface KMUseCase {
  id: number;
  title: string;
  product_slug: string;
  product_display: string;
  customer_type: string;
  problem_statement: string;
  recommended_features: string[];
  expected_benefits: string;
  implementation_approach: string;
  case_study_type: 'illustrative' | 'verified_case_study';
  case_type_display: string;
  verified_at: string | null;
}

const PRODUCT_FILTER_OPTIONS = [
  { value: '', label: 'All KDR Products' },
  { value: 'cardflow', label: 'CardFlow' },
  { value: 'vidyaflow', label: 'VidyaFlow' },
  { value: 'printflow', label: 'PrintFlow' },
  { value: 'eazeflow', label: 'EazeFlow' },
  { value: 'web_services', label: 'KDR Web Services' },
  { value: 'corporate', label: 'Corporate & Multi-Product' },
];

export const KMPricingTab: React.FC = () => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [productFilter, setProductFilter] = useState('');
  const [showHistorical, setShowHistorical] = useState(false);
  const [editingPlan, setEditingPlan] = useState<Partial<KMPricingPlan> | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data: plans = [], isLoading } = useQuery({
    queryKey: ['km-pricing-plans', productFilter],
    enabled: can('km.pricing.view'),
    queryFn: async () => {
      const qs = productFilter ? `?product_slug=${productFilter}` : '';
      return (await panelApi.get<KMPricingPlan[]>(`/km/pricing-plans/${qs}`)).data;
    },
  });

  const savePlan = useMutation({
    mutationFn: async () => {
      if (!editingPlan) return null;
      if (editingPlan.id) {
        return (await panelApi.patch(`/km/pricing-plans/${editingPlan.id}/`, editingPlan)).data;
      }
      return (await panelApi.post('/km/pricing-plans/', editingPlan)).data;
    },
    onSuccess: () => {
      setEditingPlan(null);
      qc.invalidateQueries({ queryKey: ['km-pricing-plans'] });
      qc.invalidateQueries({ queryKey: ['km-dashboard'] });
      setFeedback('Pricing record saved.');
    },
  });

  const approvePlan = useMutation({
    mutationFn: async (id: number) => (await panelApi.post(`/km/pricing-plans/${id}/approve/`, {})).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['km-pricing-plans'] });
      qc.invalidateQueries({ queryKey: ['km-dashboard'] });
      setFeedback('Pricing approved as current official KDR rate (prior versions archived).');
    },
  });

  const visiblePlans = useMemo(
    () =>
      plans.filter((p) => {
        if (showHistorical) return !p.is_current || !p.is_active;
        return p.is_current && p.is_active;
      }),
    [plans, showHistorical]
  );

  if (!can('km.pricing.view')) {
    return (
      <PanelCard className="p-8 text-center text-xs text-slate-500">
        Your role does not have permission to view pricing specifications.
      </PanelCard>
    );
  }

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <KDRSelect value={productFilter} onChange={(e) => setProductFilter(e.target.value)}>
            {PRODUCT_FILTER_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </KDRSelect>
          <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setShowHistorical(false)}
              className={`px-3 py-1 rounded font-medium ${!showHistorical ? 'bg-[#0062E3] text-white' : 'text-slate-600'}`}
            >
              Active Official Pricing
            </button>
            <button
              type="button"
              onClick={() => setShowHistorical(true)}
              className={`px-3 py-1 rounded font-medium ${showHistorical ? 'bg-slate-800 text-white' : 'text-slate-600'}`}
            >
              Historical Archive (Do Not Quote)
            </button>
          </div>
        </div>

        {can('km.pricing.edit') && (
          <PanelButton
            type="button"
            size="sm"
            onClick={() =>
              setEditingPlan({
                product_slug: 'cardflow',
                plan_name: '',
                price_display: '',
                numeric_price: '0',
                billing_period: 'annual',
                setup_fee_display: '₹0',
                included_features: [],
                is_active: true,
                is_current: true,
              })
            }
          >
            <Plus className="w-3.5 h-3.5" /> Draft New Pricing Plan
          </PanelButton>
        )}
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-slate-800 flex justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-[#0062E3] font-semibold">Dismiss</button>
        </div>
      )}

      {showHistorical && (
        <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            <strong>Historical Pricing Archive:</strong> These rates are superseded and inactive. Show only for legacy customer renewal context — never quote as new pricing.
          </span>
        </div>
      )}

      {isLoading ? (
        <div className="p-6 text-slate-500">Loading pricing catalog...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visiblePlans.map((p) => (
            <PanelCard
              key={p.id}
              className={`p-4 flex flex-col justify-between space-y-3 ${
                !p.is_current || !p.is_active ? 'opacity-80 bg-slate-50 border-slate-300' : ''
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-mono uppercase text-[#0062E3]">{p.product_display}</span>
                    <h4 className="text-sm font-bold text-slate-900">{p.plan_name}</h4>
                  </div>
                  <StatusBadge status={p.is_current && p.is_active ? p.approval_status : 'lost'} />
                </div>

                <div className="flex items-baseline gap-2 pt-1">
                  <span className="text-2xl font-bold text-slate-950">{p.price_display}</span>
                  <span className="text-[11px] text-slate-500">{p.billing_period}</span>
                </div>

                {p.setup_fee_display && p.setup_fee_display !== '₹0' && (
                  <div className="p-2 rounded bg-blue-50/70 border border-blue-200 text-[11px] text-slate-800">
                    <strong>Setup Fee:</strong> {p.setup_fee_display}
                  </div>
                )}

                {p.discount_notes && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 p-2 rounded border border-amber-200">
                    {p.discount_notes}
                  </p>
                )}

                <ul className="space-y-1 text-[11px] text-slate-700 pt-1">
                  {(p.included_features || []).map((f, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>

                {(p.capacity_limit || p.user_limit || p.feature_limits) && (
                  <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 space-y-0.5">
                    {p.capacity_limit && <div><strong>Capacity:</strong> {p.capacity_limit}</div>}
                    {p.user_limit && <div><strong>Users/Roles:</strong> {p.user_limit}</div>}
                    {p.feature_limits && <div><strong>Limits:</strong> {p.feature_limits}</div>}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-2">
                <div className="flex items-center justify-between text-[10px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-emerald-600" />
                    Verified: {p.verified_at ? new Date(p.verified_at).toLocaleDateString() : 'Pending'}
                  </span>
                  {p.is_stale && (
                    <span className="text-rose-600 font-semibold">Review Overdue</span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {can('km.pricing.edit') && (
                    <PanelButton type="button" variant="secondary" size="sm" onClick={() => setEditingPlan(p)}>
                      Edit
                    </PanelButton>
                  )}
                  {can('km.pricing.approve') && p.approval_status !== 'approved' && (
                    <PanelButton type="button" size="sm" onClick={() => approvePlan.mutate(p.id)}>
                      Approve Official Price
                    </PanelButton>
                  )}
                </div>
              </div>
            </PanelCard>
          ))}
        </div>
      )}

      <KDRModal
        isOpen={Boolean(editingPlan)}
        onClose={() => setEditingPlan(null)}
        title={editingPlan?.id ? `Edit Pricing: ${editingPlan.plan_name}` : 'Create Draft Pricing Plan'}
        footer={
          <>
            <PanelButton type="button" variant="secondary" size="sm" onClick={() => setEditingPlan(null)}>Cancel</PanelButton>
            <PanelButton type="button" size="sm" onClick={() => savePlan.mutate()}>Save Pricing</PanelButton>
          </>
        }
      >
        {editingPlan && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <KDRSelect
              label="Product"
              value={editingPlan.product_slug || 'cardflow'}
              onChange={(e) => setEditingPlan({ ...editingPlan, product_slug: e.target.value })}
            >
              {PRODUCT_FILTER_OPTIONS.filter((o) => o.value).map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </KDRSelect>
            <KDRInput
              label="Plan Name"
              value={editingPlan.plan_name || ''}
              onChange={(e) => setEditingPlan({ ...editingPlan, plan_name: e.target.value })}
            />
            <KDRInput
              label="Display Price (e.g. ₹749)"
              value={editingPlan.price_display || ''}
              onChange={(e) => setEditingPlan({ ...editingPlan, price_display: e.target.value })}
            />
            <KDRInput
              label="Billing Period"
              value={editingPlan.billing_period || ''}
              onChange={(e) => setEditingPlan({ ...editingPlan, billing_period: e.target.value })}
            />
            <KDRInput
              label="Setup Fee"
              value={editingPlan.setup_fee_display || ''}
              onChange={(e) => setEditingPlan({ ...editingPlan, setup_fee_display: e.target.value })}
            />
            <KDRInput
              label="Capacity / Scope Limit"
              value={editingPlan.capacity_limit || ''}
              onChange={(e) => setEditingPlan({ ...editingPlan, capacity_limit: e.target.value })}
            />
            <KDRDateTimePicker
              label="Effective Date"
              value={editingPlan.effective_date}
              onChange={(v) => setEditingPlan({ ...editingPlan, effective_date: v })}
            />
            <KDRDateTimePicker
              label="Offer Expiry / Next Review"
              value={editingPlan.next_review_at}
              onChange={(v) => setEditingPlan({ ...editingPlan, next_review_at: v })}
            />
            <div className="sm:col-span-2">
              <KDRTextarea
                label="Included Features (one per line)"
                rows={4}
                value={(editingPlan.included_features || []).join('\n')}
                onChange={(e) =>
                  setEditingPlan({
                    ...editingPlan,
                    included_features: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean),
                  })
                }
              />
            </div>
            <div className="sm:col-span-2">
              <KDRTextarea
                label="Promotional Terms / Restrictions"
                rows={2}
                value={editingPlan.promotional_terms || ''}
                onChange={(e) => setEditingPlan({ ...editingPlan, promotional_terms: e.target.value })}
              />
            </div>
          </div>
        )}
      </KDRModal>
    </div>
  );
};

export const KMFeaturesTab: React.FC = () => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [prodFilter, setProdFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [newFeat, setNewFeat] = useState<Partial<KMProductFeature> | null>(null);

  const { data: features = [] } = useQuery({
    queryKey: ['km-features', prodFilter, statusFilter],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (prodFilter) p.set('product_slug', prodFilter);
      if (statusFilter) p.set('availability_status', statusFilter);
      return (await panelApi.get<KMProductFeature[]>(`/km/features/?${p.toString()}`)).data;
    },
  });

  const saveFeature = useMutation({
    mutationFn: async () => {
      if (!newFeat) return null;
      if (newFeat.id) return (await panelApi.patch(`/km/features/${newFeat.id}/`, newFeat)).data;
      return (await panelApi.post('/km/features/', newFeat)).data;
    },
    onSuccess: () => {
      setNewFeat(null);
      qc.invalidateQueries({ queryKey: ['km-features'] });
    },
  });

  const statusPill: Record<string, string> = {
    available: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    available_with_limitations: 'bg-blue-50 text-[#0062E3] border-blue-200',
    under_development: 'bg-amber-50 text-amber-800 border-amber-200',
    planned: 'bg-slate-100 text-slate-600 border-slate-200',
    discontinued: 'bg-rose-50 text-rose-700 border-rose-200',
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <KDRSelect value={prodFilter} onChange={(e) => setProdFilter(e.target.value)}>
            {PRODUCT_FILTER_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </KDRSelect>
          <KDRSelect value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Feature States</option>
            <option value="available">Available</option>
            <option value="available_with_limitations">Available with Limitations</option>
            <option value="under_development">Under Development</option>
            <option value="planned">Planned</option>
            <option value="discontinued">Discontinued</option>
          </KDRSelect>
        </div>

        {can('km.edit') && (
          <PanelButton
            type="button"
            size="sm"
            onClick={() =>
              setNewFeat({ product_slug: 'cardflow', name: '', category: 'Core', description: '', customer_benefit: '', availability_status: 'available', limitations: '' })
            }
          >
            <Plus className="w-3.5 h-3.5" /> Add Verified Feature
          </PanelButton>
        )}
      </div>

      <PanelCard className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Product</th>
                <th className="px-4 py-2.5">Feature &amp; Description</th>
                <th className="px-4 py-2.5">Customer Benefit</th>
                <th className="px-4 py-2.5">Availability Status</th>
                <th className="px-4 py-2.5">Verified Limitations</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {features.map((f) => (
                <tr key={f.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 font-semibold text-slate-800 whitespace-nowrap">{f.product_display}</td>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-slate-900">{f.name}</div>
                    <div className="text-[11px] text-slate-500 max-w-md">{f.description}</div>
                  </td>
                  <td className="px-4 py-2.5 text-[11px] text-slate-600 max-w-xs">{f.customer_benefit || '—'}</td>
                  <td className="px-4 py-2.5">
                    <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold whitespace-nowrap ${statusPill[f.availability_status] || ''}`}>
                      {f.availability_display}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-[11px] text-slate-600 max-w-xs">{f.limitations || 'None noted'}</td>
                  <td className="px-4 py-2.5 text-right space-x-1 whitespace-nowrap">
                    {can('km.edit') && (
                      <button type="button" onClick={() => setNewFeat(f)} className="text-[#0062E3] hover:underline">
                        Edit
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PanelCard>

      <KDRModal
        isOpen={Boolean(newFeat)}
        onClose={() => setNewFeat(null)}
        title={newFeat?.id ? 'Edit Product Feature' : 'New Verified Feature'}
        footer={
          <>
            <PanelButton type="button" variant="secondary" size="sm" onClick={() => setNewFeat(null)}>Cancel</PanelButton>
            <PanelButton type="button" size="sm" onClick={() => saveFeature.mutate()}>Save</PanelButton>
          </>
        }
      >
        {newFeat && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <KDRSelect label="Product" value={newFeat.product_slug || 'cardflow'} onChange={(e) => setNewFeat({ ...newFeat, product_slug: e.target.value })}>
                {PRODUCT_FILTER_OPTIONS.filter((o) => o.value).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </KDRSelect>
              <KDRSelect
                label="Availability Status"
                value={newFeat.availability_status || 'available'}
                onChange={(e) => setNewFeat({ ...newFeat, availability_status: e.target.value as KMProductFeature['availability_status'] })}
              >
                <option value="available">Available</option>
                <option value="available_with_limitations">Available with Limitations</option>
                <option value="under_development">Under Development</option>
                <option value="planned">Planned</option>
                <option value="discontinued">Discontinued</option>
              </KDRSelect>
            </div>
            <KDRInput label="Feature Name" value={newFeat.name || ''} onChange={(e) => setNewFeat({ ...newFeat, name: e.target.value })} />
            <KDRTextarea label="Description" rows={2} value={newFeat.description || ''} onChange={(e) => setNewFeat({ ...newFeat, description: e.target.value })} />
            <KDRTextarea label="Customer Benefit" rows={2} value={newFeat.customer_benefit || ''} onChange={(e) => setNewFeat({ ...newFeat, customer_benefit: e.target.value })} />
            <KDRTextarea label="Verified Limitations" rows={2} value={newFeat.limitations || ''} onChange={(e) => setNewFeat({ ...newFeat, limitations: e.target.value })} />
          </div>
        )}
      </KDRModal>
    </div>
  );
};

export const KMPlaybooksTab: React.FC = () => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [prodFilter, setProdFilter] = useState('');
  const [editing, setEditing] = useState<Partial<KMSalesPlaybook> | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const { data: playbooks = [] } = useQuery({
    queryKey: ['km-playbooks', prodFilter],
    queryFn: async () => {
      const qs = prodFilter ? `?product_slug=${prodFilter}` : '';
      return (await panelApi.get<KMSalesPlaybook[]>(`/km/playbooks/${qs}`)).data;
    },
  });

  const savePlaybook = useMutation({
    mutationFn: async () => {
      if (!editing) return null;
      if (editing.id) return (await panelApi.patch(`/km/playbooks/${editing.id}/`, editing)).data;
      return (await panelApi.post('/km/playbooks/', editing)).data;
    },
    onSuccess: () => {
      setEditing(null);
      qc.invalidateQueries({ queryKey: ['km-playbooks'] });
    },
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <KDRSelect value={prodFilter} onChange={(e) => setProdFilter(e.target.value)}>
          {PRODUCT_FILTER_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </KDRSelect>
        {(can('km.playbooks.edit') || can('km.edit')) && (
          <PanelButton
            type="button"
            size="sm"
            onClick={() =>
              setEditing({
                product_slug: 'cardflow',
                entry_type: 'objection',
                title: '',
                objection_category: 'Pricing is too high',
                customer_statement: '',
                recommended_response: '',
                supporting_facts: '',
                relevant_limitations: '',
                followup_question: '',
              })
            }
          >
            <Plus className="w-3.5 h-3.5" /> Add Playbook / Objection
          </PanelButton>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {playbooks.map((pb) => (
          <PanelCard key={pb.id} className="p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded bg-blue-50 text-[#0062E3] text-[10px] font-semibold">
                    {pb.entry_type_display}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">{pb.product_display} &bull; v{pb.version}</span>
                </div>
                <h4 className="text-sm font-semibold text-slate-900 mt-1">{pb.title}</h4>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(pb.recommended_response);
                  setCopiedId(pb.id);
                  setTimeout(() => setCopiedId(null), 1500);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 text-[11px] hover:bg-slate-50"
              >
                <Copy className="w-3 h-3" /> {copiedId === pb.id ? 'Copied' : 'Copy'}
              </button>
            </div>

            {pb.customer_statement && (
              <div className="p-2 rounded bg-slate-50 border border-slate-200 italic text-slate-600 text-[11px]">
                <MessageSquareQuote className="w-3.5 h-3.5 inline mr-1 text-slate-400" />
                &ldquo;{pb.customer_statement}&rdquo;
              </div>
            )}

            <div className="p-2.5 rounded bg-emerald-50/50 border border-emerald-200 text-slate-800 whitespace-pre-line">
              <strong className="text-emerald-800 block text-[10px] uppercase mb-0.5">Recommended Response</strong>
              {pb.recommended_response}
            </div>

            {pb.supporting_facts && (
              <div className="text-[11px] text-slate-600">
                <strong>Verified Facts:</strong> {pb.supporting_facts}
              </div>
            )}
            {pb.relevant_limitations && (
              <div className="text-[11px] text-amber-800">
                <strong>Honest Boundary:</strong> {pb.relevant_limitations}
              </div>
            )}
            {pb.followup_question && (
              <div className="text-[11px] text-[#0062E3] font-medium">
                Follow-up: {pb.followup_question}
              </div>
            )}
            {(can('km.playbooks.edit') || can('km.edit')) && (
              <div className="pt-1 text-right">
                <button type="button" onClick={() => setEditing(pb)} className="text-[11px] text-[#0062E3] hover:underline">
                  Edit Playbook
                </button>
              </div>
            )}
          </PanelCard>
        ))}
      </div>

      <KDRModal
        isOpen={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.id ? 'Edit Sales Playbook' : 'New Sales Playbook / Objection'}
        footer={
          <>
            <PanelButton type="button" variant="secondary" size="sm" onClick={() => setEditing(null)}>Cancel</PanelButton>
            <PanelButton type="button" size="sm" onClick={() => savePlaybook.mutate()}>Save Playbook</PanelButton>
          </>
        }
      >
        {editing && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <KDRSelect label="Product" value={editing.product_slug || 'cardflow'} onChange={(e) => setEditing({ ...editing, product_slug: e.target.value })}>
                {PRODUCT_FILTER_OPTIONS.filter((o) => o.value).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </KDRSelect>
              <KDRSelect label="Entry Type" value={editing.entry_type || 'objection'} onChange={(e) => setEditing({ ...editing, entry_type: e.target.value })}>
                <option value="intro">Product Introduction</option>
                <option value="discovery">Discovery Questions</option>
                <option value="objection">Objection Handling</option>
                <option value="demo_script">Demo Script</option>
                <option value="followup">Follow-up Script</option>
                <option value="closing">Closing Guidance</option>
                <option value="cross_sell">Cross-Sell Opportunity</option>
              </KDRSelect>
            </div>
            <KDRInput label="Title" value={editing.title || ''} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
            <KDRTextarea label="Customer Objection / Context" rows={2} value={editing.customer_statement || ''} onChange={(e) => setEditing({ ...editing, customer_statement: e.target.value })} />
            <KDRTextarea label="Recommended Response" rows={3} value={editing.recommended_response || ''} onChange={(e) => setEditing({ ...editing, recommended_response: e.target.value })} />
            <KDRTextarea label="Supporting Product Facts" rows={2} value={editing.supporting_facts || ''} onChange={(e) => setEditing({ ...editing, supporting_facts: e.target.value })} />
            <KDRInput label="Relevant Limitations" value={editing.relevant_limitations || ''} onChange={(e) => setEditing({ ...editing, relevant_limitations: e.target.value })} />
            <KDRInput label="Follow-Up Question" value={editing.followup_question || ''} onChange={(e) => setEditing({ ...editing, followup_question: e.target.value })} />
          </div>
        )}
      </KDRModal>
    </div>
  );
};

export const KMFAQsAndUseCasesTab: React.FC = () => {
  const { data: faqs = [] } = useQuery({
    queryKey: ['km-faqs'],
    queryFn: async () => (await panelApi.get<KMCustomerFAQ[]>('/km/faqs/')).data,
  });

  const { data: useCases = [] } = useQuery({
    queryKey: ['km-use-cases'],
    queryFn: async () => (await panelApi.get<KMUseCase[]>('/km/use-cases/')).data,
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
      <div className="lg:col-span-6 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-[#0062E3]" /> Verified Customer FAQs ({faqs.length})
        </h3>
        {faqs.map((f) => (
          <PanelCard key={f.id} className="p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="px-2 py-0.5 rounded bg-blue-50 text-[#0062E3] text-[10px] font-semibold">{f.product_display}</span>
              {f.related_plan_name && <span className="text-[10px] font-mono text-slate-400">Plan: {f.related_plan_name}</span>}
            </div>
            <h4 className="font-semibold text-slate-900">{f.question}</h4>
            <p className="text-slate-600 leading-relaxed">{f.answer}</p>
          </PanelCard>
        ))}
      </div>

      <div className="lg:col-span-6 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <Award className="w-4 h-4 text-emerald-600" /> Customer Use Cases &amp; Case Studies ({useCases.length})
        </h3>
        {useCases.map((u) => (
          <PanelCard key={u.id} className="p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">{u.product_display}</span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${u.case_study_type === 'verified_case_study' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
                {u.case_type_display}
              </span>
            </div>
            <h4 className="font-semibold text-slate-900">{u.title}</h4>
            <p className="text-[11px] text-slate-500"><strong>Customer Profile:</strong> {u.customer_type}</p>
            <p className="text-slate-700"><strong>Problem:</strong> {u.problem_statement}</p>
            <p className="text-emerald-800"><strong>Outcome:</strong> {u.expected_benefits}</p>
            {u.implementation_approach && <p className="text-[11px] text-slate-500"><strong>Rollout:</strong> {u.implementation_approach}</p>}
          </PanelCard>
        ))}
      </div>
    </div>
  );
};

export const KMReviewCalendarTab: React.FC = () => {
  const { can } = useAuth();
  const { data: plans = [] } = useQuery({
    queryKey: ['km-pricing-plans-cal'],
    enabled: can('km.pricing.view'),
    queryFn: async () => (await panelApi.get<KMPricingPlan[]>('/km/pricing-plans/')).data,
  });

  const { data: features = [] } = useQuery({
    queryKey: ['km-features-cal'],
    queryFn: async () => (await panelApi.get<KMProductFeature[]>('/km/features/')).data,
  });

  const events = useMemo<CalendarEventItem[]>(() => {
    const out: CalendarEventItem[] = [];
    plans.forEach((p) => {
      if (p.next_review_at) {
        out.push({
          id: `price-rev-${p.id}`,
          title: `Verify Pricing: ${p.product_display} ${p.plan_name}`,
          date: p.next_review_at,
          category: 'km_review',
          subtitle: `${p.price_display} (${p.billing_period})`,
        });
      }
      if (p.expiry_date) {
        out.push({
          id: `price-exp-${p.id}`,
          title: `Offer Expiry: ${p.product_display} ${p.plan_name}`,
          date: p.expiry_date,
          category: 'km_offer',
          subtitle: p.promotional_terms,
        });
      }
    });
    features.forEach((f) => {
      if (f.next_review_at) {
        out.push({
          id: `feat-rev-${f.id}`,
          title: `Review Feature: ${f.name}`,
          date: f.next_review_at,
          category: 'km_review',
          subtitle: `${f.product_display} (${f.availability_display})`,
        });
      }
    });
    return out;
  }, [plans, features]);

  return (
    <div className="space-y-4">
      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
        <Clock className="w-4 h-4 text-[#0062E3]" />
        <span>Tracks pricing verification schedules, offer expiration dates, and product capability review deadlines.</span>
      </div>
      <KDRCalendarView title="KM Verification, Review & Offer Calendar" events={events} />
    </div>
  );
};

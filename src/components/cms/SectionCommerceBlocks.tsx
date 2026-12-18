import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart3, Briefcase, Edit3, HelpCircle, Plus, Save, Tag, Trash2, Users } from 'lucide-react';
import { panelApi } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { KDRConfirmDialog, KDRInput, KDRSelect, KDRSwitch, KDRTextarea } from '../ui/FormControls';
import { AlertBanner, EmptyState, PanelButton, PanelCard, StatusBadge } from '../ui/Primitives';

export interface PricingPlanRecord {
  id: number;
  product?: number | null;
  product_name?: string;
  tool?: number | null;
  tool_name?: string;
  scope?: 'product' | 'tool' | 'service';
  name: string;
  price: string;
  billing_period: string;
  description: string;
  features?: string;
  cta_text: string;
  cta_url: string;
  is_featured?: boolean;
  display_order?: number;
  is_published: boolean;
}

export interface FAQRecord {
  id: number;
  question: string;
  answer: string;
  category: string;
  display_order: number;
  is_published: boolean;
}

interface PortfolioItem {
  id: number;
  title: string;
  slug: string;
  category: string;
  client_or_context: string;
  short_summary: string;
  technologies: string;
  project_url: string;
  display_order?: number;
  published_status: boolean;
}

interface StatItem {
  id: number;
  label: string;
  value: string;
  suffix: string;
  description: string;
  display_order: number;
  is_published: boolean;
}

interface TrustedClientItem {
  id: number;
  name: string;
  category: string;
  tag: string;
  summary: string;
  image_url: string;
  link_url: string;
  display_order: number;
  is_published: boolean;
}

interface TestimonialItem {
  id: number;
  customer_name: string;
  designation: string;
  company: string;
  testimonial_text: string;
  related_product?: number | null;
  related_product_name?: string;
  display_order: number;
  is_published: boolean;
}

const slugify = (val: string) =>
  val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const formatErr = (err: unknown, label: string) => {
  const e = err as { response?: { data?: unknown }; message?: string };
  return `Error (${label}): ${e.response?.data ? JSON.stringify(e.response.data) : e.message}`;
};

export interface SectionPricingManagerProps {
  scope: 'products' | 'tools' | 'services';
  products?: Array<{ id: number; name: string; slug: string }>;
  title?: string;
}

export const SectionPricingManager: React.FC<SectionPricingManagerProps> = ({
  scope,
  products = [],
  title,
}) => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [form, setForm] = useState<Partial<PricingPlanRecord> | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<PricingPlanRecord | null>(null);

  const { data: allPlans = [], isLoading } = useQuery({
    queryKey: ['panel-pricing'],
    queryFn: async () => (await panelApi.get<PricingPlanRecord[]>('/pricing/')).data,
  });
  const { data: toolsList = [] } = useQuery({
    queryKey: ['panel-tools'],
    enabled: scope === 'tools',
    queryFn: async () => (await panelApi.get<Array<{ id: number; name: string; slug: string }>>('/tools/')).data,
  });

  const scopedPlans = useMemo(() => {
    return allPlans.filter((p) => {
      const url = (p.cta_url || '').toLowerCase();
      if (scope === 'products') return p.scope === 'product' || Boolean(p.product) || url.includes('/products');
      if (scope === 'tools') return p.scope === 'tool' || Boolean(p.tool) || url.includes('/tools');
      return p.scope === 'service' || (!p.product && !p.tool && p.scope !== 'product' && p.scope !== 'tool' && !url.includes('/products') && !url.includes('/tools'));
    });
  }, [allPlans, scope]);

  const defaultCtaUrl =
    scope === 'products' ? '/products/' : scope === 'tools' ? '/tools/' : '/services/';

  const savePlan = useMutation({
    mutationFn: async (item: Partial<PricingPlanRecord>) => {
      const payload = {
        product: scope === 'products' ? item.product || null : null,
        tool: scope === 'tools' ? item.tool || null : null,
        scope: scope === 'products' ? 'product' : scope === 'tools' ? 'tool' : 'service',
        name: item.name || '',
        price: item.price || '',
        billing_period: item.billing_period || 'month',
        description: item.description ?? '',
        features: item.features ?? '',
        cta_text: item.cta_text || 'Get Started',
        cta_url: item.cta_url || defaultCtaUrl,
        is_featured: Boolean(item.is_featured),
        display_order: Number(item.display_order || 0),
        is_published: Boolean(item.is_published),
      };
      return item.id ? panelApi.patch(`/pricing/${item.id}/`, payload) : panelApi.post('/pricing/', payload);
    },
    onSuccess: () => {
      setForm(null);
      setFeedback('Pricing plan saved cleanly.');
      qc.invalidateQueries({ queryKey: ['panel-pricing'] });
    },
    onError: (err) => setFeedback(formatErr(err, 'Save pricing plan')),
  });

  const togglePublish = useMutation({
    mutationFn: async (p: PricingPlanRecord) =>
      panelApi.patch(`/pricing/${p.id}/`, { is_published: !p.is_published }),
    onSuccess: () => {
      setFeedback('Pricing plan visibility updated.');
      qc.invalidateQueries({ queryKey: ['panel-pricing'] });
    },
    onError: (err) => setFeedback(formatErr(err, 'Update pricing visibility')),
  });

  const deletePlan = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/pricing/${id}/`),
    onSuccess: () => {
      setConfirmDelete(null);
      setFeedback('Pricing plan deleted.');
      qc.invalidateQueries({ queryKey: ['panel-pricing'] });
    },
    onError: (err) => {
      setConfirmDelete(null);
      setFeedback(formatErr(err, 'Delete pricing plan'));
    },
  });

  return (
    <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden flex flex-col gap-3">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">
          {title || `${scope.charAt(0).toUpperCase() + scope.slice(1)} Pricing Tiers (${scopedPlans.length})`}
        </h3>
        {can('cms.edit') && (
          <PanelButton
            type="button"
            size="sm"
            onClick={() =>
              setForm({
                product: scope === 'products' ? products[0]?.id || null : null,
                tool: scope === 'tools' ? toolsList[0]?.id || null : null,
                scope: scope === 'products' ? 'product' : scope === 'tools' ? 'tool' : 'service',
                name: '',
                price: '',
                billing_period: scope === 'services' ? 'per project / milestone' : scope === 'tools' ? 'Lifetime' : 'month',
                description: '',
                features: '',
                cta_text: scope === 'services' ? 'Request Quotation' : 'Get Started',
                cta_url: defaultCtaUrl,
                is_featured: false,
                display_order: scopedPlans.length + 1,
                is_published: true,
              })
            }
          >
            <Plus className="w-3.5 h-3.5" /> New Pricing Plan
          </PanelButton>
        )}
      </div>

      {feedback && (
        <div className="shrink-0">
          <AlertBanner message={feedback} onDismiss={() => setFeedback(null)} />
        </div>
      )}

      <div
        className={
          form && can('cms.edit')
            ? 'lg:flex-1 lg:min-h-0 lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] gap-4 items-stretch'
            : 'lg:flex-1 lg:min-h-0 lg:overflow-y-auto pr-0.5'
        }
      >
        <div className={form && can('cms.edit') ? 'lg:col-span-7 lg:h-full lg:min-h-0 lg:overflow-y-auto pr-0.5' : ''}>
          {isLoading ? (
            <div className={`grid grid-cols-1 ${form ? 'md:grid-cols-2' : 'md:grid-cols-2 xl:grid-cols-3'} gap-4`}>
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-40 bg-white border border-slate-200 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : scopedPlans.length === 0 ? (
            <PanelCard>
              <EmptyState
                icon={<Tag className="w-5 h-5" />}
                title={`No ${scope} pricing plans yet`}
                description={`Add commercial pricing tiers dedicated to your ${scope} section.`}
              />
            </PanelCard>
          ) : (
            <div className={`grid grid-cols-1 ${form ? 'md:grid-cols-2' : 'md:grid-cols-2 xl:grid-cols-3'} gap-4`}>
              {scopedPlans.map((p) => (
                <PanelCard
                  key={p.id}
                  className={`p-4 flex flex-col justify-between gap-3 transition-colors ${
                    form?.id === p.id ? 'border-[#0062E3] ring-2 ring-blue-100' : ''
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        {(p.product_name || p.tool_name) && (
                          <span className="text-[10px] font-mono uppercase text-[#0062E3] block truncate">
                            {p.product_name || p.tool_name}
                          </span>
                        )}
                        <h4 className="text-sm font-semibold text-slate-900 truncate">{p.name}</h4>
                      </div>
                      <StatusBadge status={p.is_published ? 'published' : 'hidden'} />
                    </div>
                    <p className="text-xl font-semibold text-[#0062E3] tabular-nums">
                      {p.price}{' '}
                      <span className="text-xs text-slate-500 font-normal">/ {p.billing_period}</span>
                    </p>
                    {p.description && <p className="text-xs text-slate-600 leading-relaxed">{p.description}</p>}
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                    {can('cms.edit') ? (
                      <PanelButton type="button" variant="secondary" size="xs" onClick={() => togglePublish.mutate(p)}>
                        {p.is_published ? 'Set Hidden' : 'Set Published'}
                      </PanelButton>
                    ) : (
                      <span />
                    )}
                    <div className="flex items-center gap-1">
                      {can('cms.edit') && (
                        <PanelButton
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => setForm(p)}
                          aria-label={`Edit ${p.name}`}
                          title="Edit plan"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </PanelButton>
                      )}
                      {can('cms.delete') && (
                        <PanelButton
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => setConfirmDelete(p)}
                          aria-label={`Delete ${p.name}`}
                          title="Delete plan"
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </PanelButton>
                      )}
                    </div>
                  </div>
                </PanelCard>
              ))}
            </div>
          )}
        </div>

        {form && can('cms.edit') && (
          <PanelCard className="lg:col-span-5 lg:h-full lg:min-h-0 lg:overflow-y-auto p-5 space-y-4 bg-slate-50/70">
            <h4 className="text-sm font-semibold text-slate-900">
              {form.id ? `Edit ${form.name}` : 'Create Pricing Plan'}
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {scope === 'products' && products.length > 0 && (
                <div className="md:col-span-2">
                  <KDRSelect
                    label="Linked Product (Optional)"
                    value={form.product ?? ''}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, product: e.target.value ? Number(e.target.value) : null }))
                    }
                  >
                    <option value="">General Product Tier</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </KDRSelect>
                </div>
              )}
              {scope === 'tools' && toolsList.length > 0 && (
                <div className="md:col-span-2">
                  <KDRSelect
                    label="Linked Tool (Optional)"
                    value={form.tool ?? ''}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, tool: e.target.value ? Number(e.target.value) : null }))
                    }
                  >
                    <option value="">General Tool License</option>
                    {toolsList.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </KDRSelect>
                </div>
              )}
              <KDRInput
                label="Plan Name"
                required
                placeholder="Pro Bureau"
                value={form.name || ''}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
              <KDRInput
                label="Price"
                required
                placeholder="₹2,499"
                value={form.price || ''}
                onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
              />
              <KDRInput
                label="Billing Period"
                placeholder="month / milestone"
                value={form.billing_period || ''}
                onChange={(e) => setForm((f) => ({ ...f, billing_period: e.target.value }))}
              />
              <KDRInput
                label="CTA Text"
                value={form.cta_text || ''}
                onChange={(e) => setForm((f) => ({ ...f, cta_text: e.target.value }))}
              />
              <KDRInput
                label="CTA Destination URL"
                className="font-mono"
                value={form.cta_url || ''}
                onChange={(e) => setForm((f) => ({ ...f, cta_url: e.target.value }))}
              />
              <KDRInput
                label="Display Order"
                type="number"
                value={form.display_order ?? 0}
                onChange={(e) => setForm((f) => ({ ...f, display_order: Number(e.target.value) }))}
              />
              <div className="md:col-span-2">
                <KDRTextarea
                  label="Description"
                  rows={2}
                  value={form.description || ''}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                />
              </div>
              <div className="md:col-span-2">
                <KDRTextarea
                  label="Included Features (one per line)"
                  rows={3}
                  placeholder={'Unlimited ID projects\nBulk photo matching\nCorelDRAW export bundle'}
                  value={form.features || ''}
                  onChange={(e) => setForm((f) => ({ ...f, features: e.target.value }))}
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
              <div className="flex flex-wrap items-center gap-4">
                <KDRSwitch
                  checked={Boolean(form.is_published)}
                  onChange={(val) => setForm((f) => ({ ...f, is_published: val }))}
                  label="Published"
                />
                <KDRSwitch
                  checked={Boolean(form.is_featured)}
                  onChange={(val) => setForm((f) => ({ ...f, is_featured: val }))}
                  label="Featured Tier"
                />
              </div>
              <div className="flex items-center gap-2">
                <PanelButton type="button" variant="outline" size="sm" onClick={() => setForm(null)}>
                  Cancel
                </PanelButton>
                <PanelButton
                  type="button"
                  size="sm"
                  loading={savePlan.isPending}
                  onClick={() => savePlan.mutate(form)}
                  disabled={!form.name?.trim() || !form.price?.trim()}
                >
                  <Save className="w-3.5 h-3.5" /> Save Plan
                </PanelButton>
              </div>
            </div>
          </PanelCard>
        )}
      </div>

      <KDRConfirmDialog
        isOpen={Boolean(confirmDelete)}
        title="Delete Pricing Plan"
        message={`Permanently remove "${confirmDelete?.name}"?`}
        confirmLabel="Delete Plan"
        danger
        loading={deletePlan.isPending}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => confirmDelete && deletePlan.mutate(confirmDelete.id)}
      />
    </div>
  );
};

export interface SectionFAQManagerProps {
  category: 'products' | 'services' | 'tools';
  title?: string;
}

export const SectionFAQManager: React.FC<SectionFAQManagerProps> = ({ category, title }) => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [editingFaq, setEditingFaq] = useState<FAQRecord | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<FAQRecord | null>(null);

  const backendCategory = category;

  const { data: allFaqs = [], isLoading } = useQuery({
    queryKey: ['panel-faqs'],
    queryFn: async () => (await panelApi.get<FAQRecord[]>('/faqs/')).data,
  });

  const faqs = useMemo(() => {
    return allFaqs.filter((f) => f.category === category);
  }, [allFaqs, category]);

  const addFaq = useMutation({
    mutationFn: async () =>
      panelApi.post('/faqs/', {
        question: question.trim(),
        answer: answer.trim(),
        category: backendCategory,
        display_order: faqs.length + 1,
        is_published: true,
      }),
    onSuccess: () => {
      setQuestion('');
      setAnswer('');
      setFeedback('FAQ added.');
      qc.invalidateQueries({ queryKey: ['panel-faqs'] });
    },
    onError: (err) => setFeedback(formatErr(err, 'Create FAQ')),
  });

  const updateFaq = useMutation({
    mutationFn: async (item: FAQRecord) =>
      panelApi.patch(`/faqs/${item.id}/`, {
        question: item.question,
        answer: item.answer,
        is_published: item.is_published,
      }),
    onSuccess: () => {
      setEditingFaq(null);
      setFeedback('FAQ updated.');
      qc.invalidateQueries({ queryKey: ['panel-faqs'] });
    },
    onError: (err) => setFeedback(formatErr(err, 'Update FAQ')),
  });

  const deleteFaq = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/faqs/${id}/`),
    onSuccess: () => {
      setConfirmDelete(null);
      setFeedback('FAQ deleted.');
      qc.invalidateQueries({ queryKey: ['panel-faqs'] });
    },
    onError: (err) => {
      setConfirmDelete(null);
      setFeedback(formatErr(err, 'Delete FAQ'));
    },
  });

  return (
    <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden flex flex-col gap-3">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">
          {title || `${category.charAt(0).toUpperCase() + category.slice(1)} FAQs (${faqs.length})`}
        </h3>
      </div>

      {feedback && (
        <div className="shrink-0">
          <AlertBanner message={feedback} onDismiss={() => setFeedback(null)} />
        </div>
      )}

      <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] gap-4 items-stretch">
        <PanelCard className={`${can('cms.edit') ? 'lg:col-span-7' : 'lg:col-span-12'} lg:h-full lg:min-h-0 flex flex-col overflow-hidden`}>
          <div className="shrink-0 px-4 py-2.5 bg-slate-50/70 border-b border-slate-100">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Published &amp; Draft Questions ({faqs.length})
            </span>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100">
            {isLoading ? (
              <div className="p-4 text-xs text-slate-500">Loading FAQs...</div>
            ) : faqs.length === 0 ? (
              <EmptyState
                icon={<HelpCircle className="w-5 h-5" />}
                title={`No FAQs in ${category} yet`}
                description="Add common customer questions and answers on the right."
              />
            ) : (
              faqs.map((f) =>
                editingFaq?.id === f.id ? (
                  <div key={f.id} className="p-4 space-y-2.5 bg-slate-50/80">
                    <KDRInput
                      label="Question"
                      value={editingFaq.question}
                      onChange={(e) => setEditingFaq({ ...editingFaq, question: e.target.value })}
                    />
                    <KDRTextarea
                      label="Answer"
                      rows={3}
                      value={editingFaq.answer}
                      onChange={(e) => setEditingFaq({ ...editingFaq, answer: e.target.value })}
                    />
                    <div className="flex items-center justify-between gap-2">
                      <KDRSwitch
                        checked={editingFaq.is_published}
                        onChange={(v) => setEditingFaq({ ...editingFaq, is_published: v })}
                        label="Published"
                      />
                      <div className="flex items-center gap-2">
                        <PanelButton type="button" variant="outline" size="xs" onClick={() => setEditingFaq(null)}>
                          Cancel
                        </PanelButton>
                        <PanelButton
                          type="button"
                          size="xs"
                          loading={updateFaq.isPending}
                          onClick={() => updateFaq.mutate(editingFaq)}
                        >
                          <Save className="w-3.5 h-3.5" /> Save FAQ
                        </PanelButton>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div key={f.id} className="p-4 flex items-start justify-between gap-4 text-xs hover:bg-slate-50/60">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-slate-900 text-sm">{f.question}</p>
                        <StatusBadge status={f.is_published ? 'published' : 'hidden'} />
                      </div>
                      <p className="text-slate-600 leading-relaxed">{f.answer}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {can('cms.edit') && (
                        <PanelButton
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => setEditingFaq(f)}
                          aria-label={`Edit FAQ ${f.question}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </PanelButton>
                      )}
                      {can('cms.delete') && (
                        <PanelButton
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => setConfirmDelete(f)}
                          aria-label={`Delete FAQ ${f.question}`}
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </PanelButton>
                      )}
                    </div>
                  </div>
                )
              )
            )}
          </div>
        </PanelCard>

        {can('cms.edit') && (
          <PanelCard className="lg:col-span-5 lg:h-full lg:min-h-0 lg:overflow-y-auto p-5 space-y-3.5">
            <div>
              <h4 className="text-sm font-semibold text-slate-900">Add New FAQ</h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Published FAQs appear directly in the public {category} section.
              </p>
            </div>
            <KDRInput
              label="Question"
              placeholder={`Question about ${category}...`}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
            <KDRTextarea
              label="Answer"
              rows={5}
              placeholder="Accurate, concise answer..."
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
            />
            <div className="pt-2 border-t border-slate-100 flex justify-end">
              <PanelButton
                type="button"
                size="sm"
                loading={addFaq.isPending}
                disabled={!question.trim() || !answer.trim()}
                onClick={() => addFaq.mutate()}
              >
                <Plus className="w-3.5 h-3.5" /> Add FAQ
              </PanelButton>
            </div>
          </PanelCard>
        )}
      </div>

      <KDRConfirmDialog
        isOpen={Boolean(confirmDelete)}
        title="Delete FAQ"
        message={`Remove FAQ "${confirmDelete?.question}"?`}
        confirmLabel="Delete FAQ"
        danger
        loading={deleteFaq.isPending}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => confirmDelete && deleteFaq.mutate(confirmDelete.id)}
      />
    </div>
  );
};

export const ShowcaseCollectionsPanel: React.FC = () => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [subTab, setSubTab] = useState<'portfolio' | 'stats' | 'clients' | 'testimonials'>('portfolio');
  const [portfolioForm, setPortfolioForm] = useState<Partial<PortfolioItem> | null>(null);
  const [statForm, setStatForm] = useState<Partial<StatItem> | null>(null);
  const [clientForm, setClientForm] = useState<Partial<TrustedClientItem> | null>(null);
  const [testimonialForm, setTestimonialForm] = useState<Partial<TestimonialItem> | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'portfolio' | 'stat' | 'client' | 'testimonial';
    id: number;
    label: string;
  } | null>(null);

  const { data: portfolio = [] } = useQuery({
    queryKey: ['panel-portfolio'],
    queryFn: async () => (await panelApi.get<PortfolioItem[]>('/portfolio/')).data,
  });
  const { data: stats = [] } = useQuery({
    queryKey: ['panel-statistics'],
    queryFn: async () => (await panelApi.get<StatItem[]>('/statistics/')).data,
  });
  const { data: clients = [] } = useQuery({
    queryKey: ['panel-trusted-clients'],
    queryFn: async () => (await panelApi.get<TrustedClientItem[]>('/trusted-clients/')).data,
  });
  const { data: testimonials = [] } = useQuery({
    queryKey: ['panel-testimonials'],
    queryFn: async () => (await panelApi.get<TestimonialItem[]>('/testimonials/')).data,
  });
  const { data: testimonialProducts = [] } = useQuery({
    queryKey: ['panel-products'],
    enabled: subTab === 'testimonials',
    queryFn: async () => (await panelApi.get<Array<{ id: number; name: string }>>('/products/')).data,
  });

  const savePortfolio = useMutation({
    mutationFn: async (item: Partial<PortfolioItem>) => {
      const payload = {
        title: item.title || '',
        slug: item.slug || '',
        category: item.category || 'SaaS Product',
        client_or_context: item.client_or_context || '',
        short_summary: item.short_summary || '',
        technologies: item.technologies || '',
        project_url: item.project_url || '',
        display_order: Number(item.display_order || 0),
        published_status: Boolean(item.published_status),
      };
      return item.id ? panelApi.patch(`/portfolio/${item.id}/`, payload) : panelApi.post('/portfolio/', payload);
    },
    onSuccess: () => {
      setPortfolioForm(null);
      setFeedback('Portfolio project saved.');
      qc.invalidateQueries({ queryKey: ['panel-portfolio'] });
    },
    onError: (err) => setFeedback(formatErr(err, 'Portfolio save')),
  });

  const deletePortfolio = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/portfolio/${id}/`),
    onSuccess: () => {
      setConfirmDelete(null);
      setFeedback('Portfolio project deleted.');
      qc.invalidateQueries({ queryKey: ['panel-portfolio'] });
    },
    onError: (err) => {
      setConfirmDelete(null);
      setFeedback(formatErr(err, 'Portfolio delete'));
    },
  });

  const saveStat = useMutation({
    mutationFn: async (item: Partial<StatItem>) => {
      const payload = {
        label: item.label || '',
        value: item.value || '',
        suffix: item.suffix || '',
        description: item.description || '',
        display_order: Number(item.display_order || 0),
        is_published: Boolean(item.is_published),
      };
      return item.id ? panelApi.patch(`/statistics/${item.id}/`, payload) : panelApi.post('/statistics/', payload);
    },
    onSuccess: () => {
      setStatForm(null);
      setFeedback('Statistic saved.');
      qc.invalidateQueries({ queryKey: ['panel-statistics'] });
    },
    onError: (err) => setFeedback(formatErr(err, 'Statistic save')),
  });

  const deleteStat = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/statistics/${id}/`),
    onSuccess: () => {
      setConfirmDelete(null);
      setFeedback('Statistic deleted.');
      qc.invalidateQueries({ queryKey: ['panel-statistics'] });
    },
    onError: (err) => {
      setConfirmDelete(null);
      setFeedback(formatErr(err, 'Statistic delete'));
    },
  });

  const saveClient = useMutation({
    mutationFn: async (item: Partial<TrustedClientItem>) => {
      const payload = {
        name: item.name || '',
        category: item.category || '',
        tag: item.tag || '',
        summary: item.summary || '',
        image_url: item.image_url || '',
        link_url: item.link_url || '',
        display_order: Number(item.display_order || 0),
        is_published: Boolean(item.is_published),
      };
      return item.id ? panelApi.patch(`/trusted-clients/${item.id}/`, payload) : panelApi.post('/trusted-clients/', payload);
    },
    onSuccess: () => {
      setClientForm(null);
      setFeedback('Trusted client saved.');
      qc.invalidateQueries({ queryKey: ['panel-trusted-clients'] });
    },
    onError: (err) => setFeedback(formatErr(err, 'Trusted client save')),
  });

  const deleteClient = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/trusted-clients/${id}/`),
    onSuccess: () => {
      setConfirmDelete(null);
      setFeedback('Trusted client deleted.');
      qc.invalidateQueries({ queryKey: ['panel-trusted-clients'] });
    },
    onError: (err) => {
      setConfirmDelete(null);
      setFeedback(formatErr(err, 'Trusted client delete'));
    },
  });

  const saveTestimonial = useMutation({
    mutationFn: async (item: Partial<TestimonialItem>) => {
      const payload = {
        customer_name: item.customer_name || '',
        designation: item.designation || '',
        company: item.company || '',
        testimonial_text: item.testimonial_text || '',
        related_product: item.related_product || null,
        display_order: Number(item.display_order || 0),
        is_published: Boolean(item.is_published),
      };
      return item.id ? panelApi.patch(`/testimonials/${item.id}/`, payload) : panelApi.post('/testimonials/', payload);
    },
    onSuccess: () => {
      setTestimonialForm(null);
      setFeedback('Testimonial saved.');
      qc.invalidateQueries({ queryKey: ['panel-testimonials'] });
    },
    onError: (err) => setFeedback(formatErr(err, 'Testimonial save')),
  });

  const deleteTestimonial = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/testimonials/${id}/`),
    onSuccess: () => {
      setConfirmDelete(null);
      setFeedback('Testimonial deleted.');
      qc.invalidateQueries({ queryKey: ['panel-testimonials'] });
    },
    onError: (err) => {
      setConfirmDelete(null);
      setFeedback(formatErr(err, 'Testimonial delete'));
    },
  });

  return (
    <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden flex flex-col gap-3">
      {feedback && (
        <div className="shrink-0">
          <AlertBanner message={feedback} onDismiss={() => setFeedback(null)} />
        </div>
      )}

      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
          {[
            ['portfolio', `Portfolio (${portfolio.length})`],
            ['stats', `Statistics (${stats.length})`],
            ['clients', `Trusted Clients (${clients.length})`],
            ['testimonials', `Testimonials (${testimonials.length})`],
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSubTab(k as typeof subTab)}
              className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                subTab === k ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {can('cms.edit') && subTab === 'portfolio' && (
          <PanelButton
            type="button"
            size="sm"
            onClick={() =>
              setPortfolioForm({
                title: '',
                slug: '',
                category: 'Enterprise Software',
                client_or_context: '',
                short_summary: '',
                technologies: '',
                project_url: '',
                display_order: portfolio.length + 1,
                published_status: true,
              })
            }
          >
            <Plus className="w-3.5 h-3.5" /> New Portfolio Project
          </PanelButton>
        )}
        {can('cms.edit') && subTab === 'stats' && (
          <PanelButton
            type="button"
            size="sm"
            onClick={() =>
              setStatForm({
                label: '',
                value: '',
                suffix: '',
                description: '',
                display_order: stats.length + 1,
                is_published: true,
              })
            }
          >
            <Plus className="w-3.5 h-3.5" /> New Statistic
          </PanelButton>
        )}
        {can('cms.edit') && subTab === 'clients' && (
          <PanelButton
            type="button"
            size="sm"
            onClick={() =>
              setClientForm({
                name: '',
                category: '',
                tag: '',
                summary: '',
                image_url: '',
                link_url: '',
                display_order: clients.length + 1,
                is_published: true,
              })
            }
          >
            <Plus className="w-3.5 h-3.5" /> Add Trusted Client
          </PanelButton>
        )}
        {can('cms.edit') && subTab === 'testimonials' && (
          <PanelButton
            type="button"
            size="sm"
            onClick={() =>
              setTestimonialForm({
                customer_name: '',
                designation: '',
                company: '',
                testimonial_text: '',
                related_product: null,
                display_order: testimonials.length + 1,
                is_published: true,
              })
            }
          >
            <Plus className="w-3.5 h-3.5" /> Add Testimonial
          </PanelButton>
        )}
      </div>

      <div className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto pr-0.5 space-y-4">
      {subTab === 'portfolio' && (
        <div className="space-y-4">
          {portfolioForm && can('cms.edit') && (
            <PanelCard className="p-5 space-y-4 bg-slate-50/70">
              <h4 className="text-sm font-semibold text-slate-900">
                {portfolioForm.id ? `Edit ${portfolioForm.title}` : 'Create Portfolio Project'}
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <KDRInput
                  label="Title"
                  required
                  value={portfolioForm.title || ''}
                  onChange={(e) => {
                    const t = e.target.value;
                    setPortfolioForm((f) => ({ ...f, title: t, ...(!f?.id ? { slug: slugify(t) } : {}) }));
                  }}
                />
                <KDRInput
                  label="Slug"
                  required
                  className="font-mono"
                  value={portfolioForm.slug || ''}
                  onChange={(e) => setPortfolioForm((f) => ({ ...f, slug: e.target.value }))}
                />
                <KDRInput
                  label="Category"
                  value={portfolioForm.category || ''}
                  onChange={(e) => setPortfolioForm((f) => ({ ...f, category: e.target.value }))}
                />
                <KDRInput
                  label="Client / Context"
                  value={portfolioForm.client_or_context || ''}
                  onChange={(e) => setPortfolioForm((f) => ({ ...f, client_or_context: e.target.value }))}
                />
                <KDRInput
                  label="Technologies CSV"
                  className="font-mono"
                  value={portfolioForm.technologies || ''}
                  onChange={(e) => setPortfolioForm((f) => ({ ...f, technologies: e.target.value }))}
                />
                <KDRInput
                  label="Project URL"
                  className="font-mono"
                  value={portfolioForm.project_url || ''}
                  onChange={(e) => setPortfolioForm((f) => ({ ...f, project_url: e.target.value }))}
                />
                <div className="md:col-span-3">
                  <KDRTextarea
                    label="Short Summary"
                    rows={2}
                    value={portfolioForm.short_summary || ''}
                    onChange={(e) => setPortfolioForm((f) => ({ ...f, short_summary: e.target.value }))}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <KDRSwitch
                  checked={Boolean(portfolioForm.published_status)}
                  onChange={(val) => setPortfolioForm((f) => ({ ...f, published_status: val }))}
                  label="Published"
                />
                <div className="flex items-center gap-2">
                  <PanelButton type="button" variant="outline" size="sm" onClick={() => setPortfolioForm(null)}>
                    Cancel
                  </PanelButton>
                  <PanelButton
                    type="button"
                    size="sm"
                    loading={savePortfolio.isPending}
                    onClick={() => savePortfolio.mutate(portfolioForm)}
                    disabled={!portfolioForm.title || !portfolioForm.slug}
                  >
                    <Save className="w-3.5 h-3.5" /> Save Project
                  </PanelButton>
                </div>
              </div>
            </PanelCard>
          )}
          {portfolio.length === 0 ? (
            <PanelCard>
              <EmptyState icon={<Briefcase className="w-5 h-5" />} title="No portfolio projects" description="Add client deployments." />
            </PanelCard>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {portfolio.map((proj) => (
                <PanelCard key={proj.id} className="p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase text-[#0062E3] font-semibold">{proj.category}</span>
                      <StatusBadge status={proj.published_status ? 'published' : 'draft'} />
                    </div>
                    <h4 className="text-sm font-semibold text-slate-900">{proj.title}</h4>
                    <p className="text-xs text-slate-600">{proj.short_summary}</p>
                  </div>
                  <div className="flex justify-end gap-1 pt-2 border-t border-slate-100">
                    {can('cms.edit') && (
                      <PanelButton type="button" variant="ghost" size="xs" onClick={() => setPortfolioForm(proj)}>
                        <Edit3 className="w-3.5 h-3.5" />
                      </PanelButton>
                    )}
                    {can('cms.delete') && (
                      <PanelButton
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="text-slate-400 hover:text-rose-600"
                        onClick={() => setConfirmDelete({ kind: 'portfolio', id: proj.id, label: proj.title })}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </PanelButton>
                    )}
                  </div>
                </PanelCard>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'stats' && (
        <div className="space-y-4">
          {statForm && can('cms.edit') && (
            <PanelCard className="p-5 space-y-4 bg-slate-50/70">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <KDRInput label="Label" required value={statForm.label || ''} onChange={(e) => setStatForm((f) => ({ ...f, label: e.target.value }))} />
                <KDRInput label="Value" required value={statForm.value || ''} onChange={(e) => setStatForm((f) => ({ ...f, value: e.target.value }))} />
                <KDRInput label="Suffix" value={statForm.suffix || ''} onChange={(e) => setStatForm((f) => ({ ...f, suffix: e.target.value }))} />
                <KDRInput label="Order" type="number" value={statForm.display_order ?? 0} onChange={(e) => setStatForm((f) => ({ ...f, display_order: Number(e.target.value) }))} />
                <div className="md:col-span-4">
                  <KDRInput label="Description" value={statForm.description || ''} onChange={(e) => setStatForm((f) => ({ ...f, description: e.target.value }))} />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <PanelButton type="button" variant="outline" size="sm" onClick={() => setStatForm(null)}>Cancel</PanelButton>
                <PanelButton type="button" size="sm" loading={saveStat.isPending} onClick={() => saveStat.mutate(statForm)} disabled={!statForm.label || !statForm.value}>
                  <Save className="w-3.5 h-3.5" /> Save Statistic
                </PanelButton>
              </div>
            </PanelCard>
          )}
          {stats.length === 0 ? (
            <PanelCard>
              <EmptyState icon={<BarChart3 className="w-5 h-5" />} title="No statistics yet" description="Add impact metrics." />
            </PanelCard>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {stats.map((st) => (
                <PanelCard key={st.id} className="p-4 flex flex-col justify-between gap-2">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900">{st.label}</span>
                      <StatusBadge status={st.is_published ? 'active' : 'hidden'} />
                    </div>
                    <div className="text-2xl font-semibold text-[#0062E3] tabular-nums mt-1">{st.value} {st.suffix}</div>
                    <p className="text-xs text-slate-600 mt-1">{st.description}</p>
                  </div>
                  <div className="flex justify-end gap-1 pt-2 border-t border-slate-100">
                    {can('cms.edit') && (
                      <PanelButton type="button" variant="ghost" size="xs" onClick={() => setStatForm(st)}>
                        <Edit3 className="w-3.5 h-3.5" />
                      </PanelButton>
                    )}
                    {can('cms.delete') && (
                      <PanelButton
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="text-slate-400 hover:text-rose-600"
                        onClick={() => setConfirmDelete({ kind: 'stat', id: st.id, label: st.label })}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </PanelButton>
                    )}
                  </div>
                </PanelCard>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'clients' && (
        <div className="space-y-4">
          {clientForm && can('cms.edit') && (
            <PanelCard className="p-5 space-y-4 bg-slate-50/70">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <KDRInput label="Client Name" required value={clientForm.name || ''} onChange={(e) => setClientForm((f) => ({ ...f, name: e.target.value }))} />
                <KDRInput label="Category" value={clientForm.category || ''} onChange={(e) => setClientForm((f) => ({ ...f, category: e.target.value }))} />
                <KDRInput label="Tag" value={clientForm.tag || ''} onChange={(e) => setClientForm((f) => ({ ...f, tag: e.target.value }))} />
                <KDRInput label="Logo URL" className="font-mono" value={clientForm.image_url || ''} onChange={(e) => setClientForm((f) => ({ ...f, image_url: e.target.value }))} />
                <KDRInput label="Website URL" className="font-mono" value={clientForm.link_url || ''} onChange={(e) => setClientForm((f) => ({ ...f, link_url: e.target.value }))} />
                <KDRInput label="Order" type="number" value={clientForm.display_order ?? 0} onChange={(e) => setClientForm((f) => ({ ...f, display_order: Number(e.target.value) }))} />
                <div className="md:col-span-3">
                  <KDRTextarea label="Summary" rows={2} value={clientForm.summary || ''} onChange={(e) => setClientForm((f) => ({ ...f, summary: e.target.value }))} />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <PanelButton type="button" variant="outline" size="sm" onClick={() => setClientForm(null)}>Cancel</PanelButton>
                <PanelButton type="button" size="sm" loading={saveClient.isPending} onClick={() => saveClient.mutate(clientForm)} disabled={!clientForm.name}>
                  <Save className="w-3.5 h-3.5" /> Save Client
                </PanelButton>
              </div>
            </PanelCard>
          )}
          {clients.length === 0 ? (
            <PanelCard>
              <EmptyState icon={<Users className="w-5 h-5" />} title="No trusted clients yet" description="Add client organizations." />
            </PanelCard>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {clients.map((cl) => (
                <PanelCard key={cl.id} className="p-4 flex flex-col justify-between gap-2">
                  <div>
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-semibold text-slate-900">{cl.name}</h4>
                      <StatusBadge status={cl.is_published ? 'published' : 'hidden'} />
                    </div>
                    <span className="text-[10px] font-mono uppercase text-[#0062E3]">{cl.category || 'Client'}</span>
                    {cl.summary && <p className="text-xs text-slate-600 mt-1">{cl.summary}</p>}
                  </div>
                  <div className="flex justify-end gap-1 pt-2 border-t border-slate-100">
                    {can('cms.edit') && (
                      <PanelButton type="button" variant="ghost" size="xs" onClick={() => setClientForm(cl)}>
                        <Edit3 className="w-3.5 h-3.5" />
                      </PanelButton>
                    )}
                    {can('cms.delete') && (
                      <PanelButton
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="text-slate-400 hover:text-rose-600"
                        onClick={() => setConfirmDelete({ kind: 'client', id: cl.id, label: cl.name })}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </PanelButton>
                    )}
                  </div>
                </PanelCard>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'testimonials' && (
        <div className="space-y-4">
          {testimonialForm && can('cms.edit') && (
            <PanelCard className="p-5 space-y-4 bg-slate-50/70">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <KDRInput label="Customer Name" required value={testimonialForm.customer_name || ''} onChange={(e) => setTestimonialForm((f) => ({ ...f, customer_name: e.target.value }))} />
                <KDRInput label="Designation" value={testimonialForm.designation || ''} onChange={(e) => setTestimonialForm((f) => ({ ...f, designation: e.target.value }))} />
                <KDRInput label="Company / Institution" value={testimonialForm.company || ''} onChange={(e) => setTestimonialForm((f) => ({ ...f, company: e.target.value }))} />
                <KDRSelect
                  label="Related Product (Optional)"
                  value={testimonialForm.related_product ?? ''}
                  onChange={(e) => setTestimonialForm((f) => ({ ...f, related_product: e.target.value ? Number(e.target.value) : null }))}
                >
                  <option value="">General</option>
                  {testimonialProducts.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </KDRSelect>
                <KDRInput label="Order" type="number" value={testimonialForm.display_order ?? 0} onChange={(e) => setTestimonialForm((f) => ({ ...f, display_order: Number(e.target.value) }))} />
                <div className="flex items-end pb-1">
                  <KDRSwitch checked={Boolean(testimonialForm.is_published)} onChange={(val) => setTestimonialForm((f) => ({ ...f, is_published: val }))} label="Published" />
                </div>
                <div className="md:col-span-3">
                  <KDRTextarea label="Testimonial Quote" required rows={3} value={testimonialForm.testimonial_text || ''} onChange={(e) => setTestimonialForm((f) => ({ ...f, testimonial_text: e.target.value }))} />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <PanelButton type="button" variant="outline" size="sm" onClick={() => setTestimonialForm(null)}>Cancel</PanelButton>
                <PanelButton type="button" size="sm" loading={saveTestimonial.isPending} onClick={() => saveTestimonial.mutate(testimonialForm)} disabled={!testimonialForm.customer_name || !testimonialForm.testimonial_text}>
                  <Save className="w-3.5 h-3.5" /> Save Testimonial
                </PanelButton>
              </div>
            </PanelCard>
          )}
          {testimonials.length === 0 ? (
            <PanelCard>
              <EmptyState icon={<Users className="w-5 h-5" />} title="No testimonials yet" description="Add client quotes to highlight customer outcomes." />
            </PanelCard>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {testimonials.map((tm) => (
                <PanelCard key={tm.id} className="p-4 flex flex-col justify-between gap-2">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold text-slate-900">{tm.customer_name}</h4>
                      <StatusBadge status={tm.is_published ? 'published' : 'hidden'} />
                    </div>
                    <p className="text-[11px] font-mono text-[#0062E3]">{[tm.designation, tm.company].filter(Boolean).join(' • ')}</p>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">“{tm.testimonial_text}”</p>
                  </div>
                  <div className="flex justify-end gap-1 pt-2 border-t border-slate-100">
                    {can('cms.edit') && (
                      <PanelButton type="button" variant="ghost" size="xs" onClick={() => setTestimonialForm(tm)}>
                        <Edit3 className="w-3.5 h-3.5" />
                      </PanelButton>
                    )}
                    {can('cms.delete') && (
                      <PanelButton type="button" variant="ghost" size="xs" className="text-slate-400 hover:text-rose-600" onClick={() => setConfirmDelete({ kind: 'testimonial', id: tm.id, label: tm.customer_name })}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </PanelButton>
                    )}
                  </div>
                </PanelCard>
              ))}
            </div>
          )}
        </div>
      )}
      </div>

      <KDRConfirmDialog
        isOpen={Boolean(confirmDelete)}
        title="Confirm Deletion"
        message={`Permanently delete "${confirmDelete?.label}"?`}
        confirmLabel="Delete"
        danger
        loading={deletePortfolio.isPending || deleteStat.isPending || deleteClient.isPending || deleteTestimonial.isPending}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (!confirmDelete) return;
          if (confirmDelete.kind === 'portfolio') deletePortfolio.mutate(confirmDelete.id);
          else if (confirmDelete.kind === 'stat') deleteStat.mutate(confirmDelete.id);
          else if (confirmDelete.kind === 'client') deleteClient.mutate(confirmDelete.id);
          else deleteTestimonial.mutate(confirmDelete.id);
        }}
      />
    </div>
  );
};

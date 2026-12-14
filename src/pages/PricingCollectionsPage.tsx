import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart3, Briefcase, Edit3, HelpCircle, Plus, Save, Tag, Trash2, Users } from 'lucide-react';
import { panelApi } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { KDRConfirmDialog, KDRInput, KDRSelect, KDRSwitch, KDRTextarea } from '../components/ui/FormControls';
import { AlertBanner, EmptyState, PageHeader, PanelButton, PanelCard, StatusBadge } from '../components/ui/Primitives';

interface PricingItem {
  id: number;
  name: string;
  price: string;
  billing_period: string;
  description: string;
  cta_text: string;
  cta_url: string;
  display_order?: number;
  is_published: boolean;
}

interface FAQItem {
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

const slugify = (val: string) =>
  val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export const PricingCollectionsPage: React.FC = () => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'pricing' | 'faqs' | 'portfolio' | 'stats' | 'clients'>('pricing');
  const [faqQ, setFaqQ] = useState('');
  const [faqA, setFaqA] = useState('');
  const [faqCat, setFaqCat] = useState('general');
  const [pricingForm, setPricingForm] = useState<Partial<PricingItem> | null>(null);
  const [portfolioForm, setPortfolioForm] = useState<Partial<PortfolioItem> | null>(null);
  const [statForm, setStatForm] = useState<Partial<StatItem> | null>(null);
  const [clientForm, setClientForm] = useState<Partial<TrustedClientItem> | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'pricing' | 'faq' | 'portfolio' | 'stat' | 'client';
    id: number;
    label: string;
  } | null>(null);

  const { data: pricing = [] } = useQuery({
    queryKey: ['panel-pricing'],
    queryFn: async () => (await panelApi.get<PricingItem[]>('/pricing/')).data,
  });
  const { data: faqs = [] } = useQuery({
    queryKey: ['panel-faqs'],
    queryFn: async () => (await panelApi.get<FAQItem[]>('/faqs/')).data,
  });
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

  const handleErr = (label: string) => (err: unknown) => {
    setConfirmDelete(null);
    const e = err as { response?: { data?: unknown }; message?: string };
    setFeedback(`Error (${label}): ${e.response?.data ? JSON.stringify(e.response.data) : e.message}`);
  };

  const savePricing = useMutation({
    mutationFn: async (item: Partial<PricingItem>) => {
      const payload = {
        name: item.name || '',
        price: item.price || '',
        billing_period: item.billing_period || 'month',
        description: item.description || '',
        cta_text: item.cta_text || 'Get Started',
        cta_url: item.cta_url || '/contact',
        display_order: Number(item.display_order || 0),
        is_published: Boolean(item.is_published),
      };
      return item.id ? panelApi.patch(`/pricing/${item.id}/`, payload) : panelApi.post('/pricing/', payload);
    },
    onSuccess: () => {
      setPricingForm(null);
      setFeedback('Pricing plan saved.');
      qc.invalidateQueries({ queryKey: ['panel-pricing'] });
    },
    onError: handleErr('Pricing save'),
  });

  const deletePricing = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/pricing/${id}/`),
    onSuccess: () => {
      setConfirmDelete(null);
      setFeedback('Pricing plan deleted.');
      qc.invalidateQueries({ queryKey: ['panel-pricing'] });
    },
    onError: handleErr('Pricing delete'),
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
    onError: handleErr('Portfolio save'),
  });

  const deletePortfolio = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/portfolio/${id}/`),
    onSuccess: () => {
      setConfirmDelete(null);
      setFeedback('Portfolio project deleted.');
      qc.invalidateQueries({ queryKey: ['panel-portfolio'] });
    },
    onError: handleErr('Portfolio delete'),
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
    onError: handleErr('Statistic save'),
  });

  const deleteStat = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/statistics/${id}/`),
    onSuccess: () => {
      setConfirmDelete(null);
      setFeedback('Statistic deleted.');
      qc.invalidateQueries({ queryKey: ['panel-statistics'] });
    },
    onError: handleErr('Statistic delete'),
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
    onError: handleErr('Trusted client save'),
  });

  const deleteClient = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/trusted-clients/${id}/`),
    onSuccess: () => {
      setConfirmDelete(null);
      setFeedback('Trusted client deleted.');
      qc.invalidateQueries({ queryKey: ['panel-trusted-clients'] });
    },
    onError: handleErr('Trusted client delete'),
  });

  const updateStat = useMutation({
    mutationFn: async (s: StatItem) => panelApi.patch(`/statistics/${s.id}/`, s),
    onSuccess: () => {
      setFeedback('Statistic updated.');
      qc.invalidateQueries({ queryKey: ['panel-statistics'] });
    },
    onError: handleErr('Statistic update'),
  });

  const addFaq = useMutation({
    mutationFn: async () =>
      panelApi.post('/faqs/', { question: faqQ, answer: faqA, category: faqCat, is_published: true }),
    onSuccess: () => {
      setFaqQ('');
      setFaqA('');
      setFeedback('FAQ created.');
      qc.invalidateQueries({ queryKey: ['panel-faqs'] });
    },
    onError: handleErr('FAQ creation'),
  });

  const togglePricing = useMutation({
    mutationFn: async (p: PricingItem) => panelApi.patch(`/pricing/${p.id}/`, { is_published: !p.is_published }),
    onSuccess: () => {
      setFeedback('Pricing visibility updated.');
      qc.invalidateQueries({ queryKey: ['panel-pricing'] });
    },
    onError: handleErr('Pricing update'),
  });

  const togglePortfolio = useMutation({
    mutationFn: async (p: PortfolioItem) =>
      panelApi.patch(`/portfolio/${p.id}/`, { published_status: !p.published_status }),
    onSuccess: () => {
      setFeedback('Portfolio visibility updated.');
      qc.invalidateQueries({ queryKey: ['panel-portfolio'] });
    },
    onError: handleErr('Portfolio update'),
  });

  const deleteFaq = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/faqs/${id}/`),
    onSuccess: () => {
      setConfirmDelete(null);
      setFeedback('FAQ deleted.');
      qc.invalidateQueries({ queryKey: ['panel-faqs'] });
    },
    onError: handleErr('FAQ deletion'),
  });

  const executeConfirm = () => {
    if (!confirmDelete) return;
    if (confirmDelete.kind === 'pricing') deletePricing.mutate(confirmDelete.id);
    else if (confirmDelete.kind === 'faq') deleteFaq.mutate(confirmDelete.id);
    else if (confirmDelete.kind === 'portfolio') deletePortfolio.mutate(confirmDelete.id);
    else if (confirmDelete.kind === 'stat') deleteStat.mutate(confirmDelete.id);
    else deleteClient.mutate(confirmDelete.id);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pricing & FAQs"
        subtitle="Manage commercial tiers, customer Q&A entries, portfolio case studies, impact metrics, and trusted clients."
      />

      {feedback && <AlertBanner message={feedback} onDismiss={() => setFeedback(null)} />}

      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2.5 text-xs">
        {[
          ['pricing', `Pricing Plans (${pricing.length})`],
          ['faqs', `FAQs (${faqs.length})`],
          ['portfolio', `Portfolio (${portfolio.length})`],
          ['stats', `Statistics (${stats.length})`],
          ['clients', `Trusted Clients (${clients.length})`],
        ].map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k as typeof tab)}
            className={`h-8 px-3 rounded-md font-medium transition-colors ${
              tab === k
                ? 'bg-[#0062E3] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'pricing' && (
        <div className="space-y-4">
          {can('cms.edit') && (
            <div className="flex justify-end">
              <PanelButton
                type="button"
                size="sm"
                onClick={() =>
                  setPricingForm({
                    name: '',
                    price: '',
                    billing_period: 'month',
                    description: '',
                    cta_text: 'Get Started',
                    cta_url: '/contact',
                    display_order: pricing.length + 1,
                    is_published: true,
                  })
                }
              >
                <Plus className="w-3.5 h-3.5" /> New Pricing Plan
              </PanelButton>
            </div>
          )}

          {pricingForm && can('cms.edit') && (
            <PanelCard className="p-5 space-y-4 bg-slate-50/70">
              <h3 className="text-sm font-semibold text-slate-900">
                {pricingForm.id ? `Edit ${pricingForm.name}` : 'Create Pricing Plan'}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <KDRInput
                  label="Plan Name"
                  required
                  placeholder="Pro Bureau"
                  value={pricingForm.name || ''}
                  onChange={(e) => setPricingForm((f) => ({ ...f, name: e.target.value }))}
                />
                <KDRInput
                  label="Price"
                  required
                  placeholder="₹2,499"
                  value={pricingForm.price || ''}
                  onChange={(e) => setPricingForm((f) => ({ ...f, price: e.target.value }))}
                />
                <KDRInput
                  label="Billing Period"
                  placeholder="month"
                  value={pricingForm.billing_period || ''}
                  onChange={(e) => setPricingForm((f) => ({ ...f, billing_period: e.target.value }))}
                />
                <KDRInput
                  label="CTA Text"
                  value={pricingForm.cta_text || ''}
                  onChange={(e) => setPricingForm((f) => ({ ...f, cta_text: e.target.value }))}
                />
                <KDRInput
                  label="CTA URL"
                  className="font-mono"
                  value={pricingForm.cta_url || ''}
                  onChange={(e) => setPricingForm((f) => ({ ...f, cta_url: e.target.value }))}
                />
                <KDRInput
                  label="Display Order"
                  type="number"
                  value={pricingForm.display_order ?? 0}
                  onChange={(e) => setPricingForm((f) => ({ ...f, display_order: Number(e.target.value) }))}
                />
                <div className="md:col-span-3">
                  <KDRTextarea
                    label="Description"
                    rows={2}
                    value={pricingForm.description || ''}
                    onChange={(e) => setPricingForm((f) => ({ ...f, description: e.target.value }))}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <KDRSwitch
                  checked={Boolean(pricingForm.is_published)}
                  onChange={(val) => setPricingForm((f) => ({ ...f, is_published: val }))}
                  label="Published"
                />
                <div className="flex items-center gap-2">
                  <PanelButton type="button" variant="outline" size="sm" onClick={() => setPricingForm(null)}>
                    Cancel
                  </PanelButton>
                  <PanelButton
                    type="button"
                    size="sm"
                    loading={savePricing.isPending}
                    onClick={() => savePricing.mutate(pricingForm)}
                    disabled={!pricingForm.name || !pricingForm.price}
                  >
                    <Save className="w-3.5 h-3.5" /> Save Plan
                  </PanelButton>
                </div>
              </div>
            </PanelCard>
          )}

          {pricing.length === 0 ? (
            <PanelCard>
              <EmptyState
                icon={<Tag className="w-5 h-5" />}
                title="No pricing plans configured"
                description="Add commercial tiers to show pricing options on your website."
              />
            </PanelCard>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {pricing.map((p) => (
                <PanelCard key={p.id} className="p-5 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">{p.name}</h3>
                      <StatusBadge status={p.is_published ? 'published' : 'hidden'} />
                    </div>
                    <p className="text-xl font-semibold text-[#0062E3] tabular-nums">
                      {p.price}{' '}
                      <span className="text-xs text-slate-500 font-normal">/ {p.billing_period}</span>
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">{p.description}</p>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                    {can('cms.edit') ? (
                      <PanelButton
                        type="button"
                        variant="secondary"
                        size="xs"
                        onClick={() => togglePricing.mutate(p)}
                      >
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
                          onClick={() => setPricingForm(p)}
                          title="Edit plan"
                          aria-label={`Edit ${p.name}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </PanelButton>
                      )}
                      {can('cms.delete') && (
                        <PanelButton
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => setConfirmDelete({ kind: 'pricing', id: p.id, label: `plan "${p.name}"` })}
                          title="Delete plan"
                          aria-label={`Delete ${p.name}`}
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
      )}

      {tab === 'faqs' && (
        <div className="space-y-4">
          {can('cms.edit') && (
            <PanelCard className="p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Add New FAQ</h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                <div className="md:col-span-2">
                  <KDRInput
                    label="Question"
                    placeholder="How does CorelDRAW XML batch export work?"
                    value={faqQ}
                    onChange={(e) => setFaqQ(e.target.value)}
                  />
                </div>
                <KDRSelect
                  label="Category"
                  value={faqCat}
                  onChange={(e) => setFaqCat(e.target.value)}
                >
                  <option value="general">General</option>
                  <option value="products">Products</option>
                  <option value="services">Services</option>
                  <option value="support">Support</option>
                </KDRSelect>
                <PanelButton
                  type="button"
                  size="sm"
                  loading={addFaq.isPending}
                  onClick={() => addFaq.mutate()}
                  disabled={!faqQ.trim() || !faqA.trim()}
                >
                  <Plus className="w-3.5 h-3.5" /> Add FAQ
                </PanelButton>
              </div>
              <KDRTextarea
                label="Answer"
                rows={2}
                placeholder="Accurate, concise answer..."
                value={faqA}
                onChange={(e) => setFaqA(e.target.value)}
              />
            </PanelCard>
          )}

          <PanelCard className="divide-y divide-slate-100">
            {faqs.length === 0 ? (
              <EmptyState
                icon={<HelpCircle className="w-5 h-5" />}
                title="No FAQs published"
                description="Add customer questions and answers above."
              />
            ) : (
              faqs.map((f) => (
                <div key={f.id} className="p-4 flex items-start justify-between gap-4 text-xs">
                  <div>
                    <span className="inline-block px-2 py-0.5 rounded bg-slate-100 font-mono text-[10px] uppercase text-slate-600 mb-1">
                      {f.category}
                    </span>
                    <p className="font-semibold text-slate-900 text-sm">{f.question}</p>
                    <p className="text-slate-600 mt-1 leading-relaxed">{f.answer}</p>
                  </div>
                  {can('cms.delete') && (
                    <PanelButton
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => setConfirmDelete({ kind: 'faq', id: f.id, label: `FAQ "${f.question}"` })}
                      title="Delete FAQ"
                      aria-label={`Delete FAQ ${f.question}`}
                      className="text-slate-400 hover:text-rose-600 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </PanelButton>
                  )}
                </div>
              ))
            )}
          </PanelCard>
        </div>
      )}

      {tab === 'portfolio' && (
        <div className="space-y-4">
          {can('cms.edit') && (
            <div className="flex justify-end">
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
            </div>
          )}

          {portfolioForm && can('cms.edit') && (
            <PanelCard className="p-5 space-y-4 bg-slate-50/70">
              <h3 className="text-sm font-semibold text-slate-900">
                {portfolioForm.id ? `Edit ${portfolioForm.title}` : 'Create Portfolio Project'}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <KDRInput
                  label="Title"
                  required
                  value={portfolioForm.title || ''}
                  onChange={(e) => {
                    const title = e.target.value;
                    setPortfolioForm((f) => ({
                      ...f,
                      title,
                      ...(!f?.id ? { slug: slugify(title) } : {}),
                    }));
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
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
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
              <EmptyState
                icon={<Briefcase className="w-5 h-5" />}
                title="No portfolio projects yet"
                description="Document delivered client projects and case studies."
              />
            </PanelCard>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {portfolio.map((proj) => (
                <PanelCard key={proj.id} className="p-5 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase text-[#0062E3] font-semibold">
                        {proj.category}
                      </span>
                      <StatusBadge status={proj.published_status ? 'published' : 'draft'} />
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900">{proj.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{proj.short_summary}</p>
                    {proj.technologies && <p className="text-[11px] font-mono text-slate-400">{proj.technologies}</p>}
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                    {can('cms.edit') ? (
                      <PanelButton
                        type="button"
                        variant="secondary"
                        size="xs"
                        onClick={() => togglePortfolio.mutate(proj)}
                      >
                        {proj.published_status ? 'Move to Draft' : 'Publish'}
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
                          onClick={() => setPortfolioForm(proj)}
                          title="Edit project"
                          aria-label={`Edit ${proj.title}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </PanelButton>
                      )}
                      {can('cms.delete') && (
                        <PanelButton
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() =>
                            setConfirmDelete({ kind: 'portfolio', id: proj.id, label: `project "${proj.title}"` })
                          }
                          title="Delete project"
                          aria-label={`Delete ${proj.title}`}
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
      )}

      {tab === 'stats' && (
        <div className="space-y-4">
          {can('cms.edit') && (
            <div className="flex justify-end">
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
            </div>
          )}

          {statForm && can('cms.edit') && (
            <PanelCard className="p-5 space-y-4 bg-slate-50/70">
              <h3 className="text-sm font-semibold text-slate-900">
                {statForm.id ? `Edit ${statForm.label}` : 'Create Statistic'}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <KDRInput
                  label="Label"
                  required
                  value={statForm.label || ''}
                  onChange={(e) => setStatForm((f) => ({ ...f, label: e.target.value }))}
                />
                <KDRInput
                  label="Value"
                  required
                  placeholder="100,000+"
                  value={statForm.value || ''}
                  onChange={(e) => setStatForm((f) => ({ ...f, value: e.target.value }))}
                />
                <KDRInput
                  label="Suffix"
                  placeholder="Cards"
                  value={statForm.suffix || ''}
                  onChange={(e) => setStatForm((f) => ({ ...f, suffix: e.target.value }))}
                />
                <KDRInput
                  label="Order"
                  type="number"
                  value={statForm.display_order ?? 0}
                  onChange={(e) => setStatForm((f) => ({ ...f, display_order: Number(e.target.value) }))}
                />
                <div className="md:col-span-4">
                  <KDRInput
                    label="Description"
                    value={statForm.description || ''}
                    onChange={(e) => setStatForm((f) => ({ ...f, description: e.target.value }))}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <KDRSwitch
                  checked={Boolean(statForm.is_published)}
                  onChange={(val) => setStatForm((f) => ({ ...f, is_published: val }))}
                  label="Visible on Homepage"
                />
                <div className="flex items-center gap-2">
                  <PanelButton type="button" variant="outline" size="sm" onClick={() => setStatForm(null)}>
                    Cancel
                  </PanelButton>
                  <PanelButton
                    type="button"
                    size="sm"
                    loading={saveStat.isPending}
                    onClick={() => saveStat.mutate(statForm)}
                    disabled={!statForm.label || !statForm.value}
                  >
                    <Save className="w-3.5 h-3.5" /> Save Statistic
                  </PanelButton>
                </div>
              </div>
            </PanelCard>
          )}

          {stats.length === 0 ? (
            <PanelCard>
              <EmptyState
                icon={<BarChart3 className="w-5 h-5" />}
                title="No statistics added"
                description="Add social proof counters for your public website."
              />
            </PanelCard>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {stats.map((st) => (
                <PanelCard key={st.id} className="p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900">{st.label}</p>
                      <StatusBadge status={st.is_published ? 'active' : 'hidden'} />
                    </div>
                    <div className="text-2xl font-semibold text-[#0062E3] tabular-nums">
                      {st.value} {st.suffix}
                    </div>
                    <p className="text-xs text-slate-600">{st.description}</p>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                    {can('cms.edit') ? (
                      <PanelButton
                        type="button"
                        variant="secondary"
                        size="xs"
                        onClick={() => updateStat.mutate({ ...st, is_published: !st.is_published })}
                      >
                        {st.is_published ? 'Hide from Home' : 'Show on Home'}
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
                          onClick={() => setStatForm(st)}
                          title="Edit statistic"
                          aria-label={`Edit ${st.label}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </PanelButton>
                      )}
                      {can('cms.delete') && (
                        <PanelButton
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => setConfirmDelete({ kind: 'stat', id: st.id, label: `statistic "${st.label}"` })}
                          title="Delete statistic"
                          aria-label={`Delete ${st.label}`}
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
      )}

      {tab === 'clients' && (
        <div className="space-y-4">
          {can('cms.edit') && (
            <div className="flex justify-end">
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
            </div>
          )}

          {clientForm && can('cms.edit') && (
            <PanelCard className="p-5 space-y-4 bg-slate-50/70">
              <h3 className="text-sm font-semibold text-slate-900">
                {clientForm.id ? `Edit ${clientForm.name}` : 'Create Trusted Client'}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <KDRInput
                  label="Client / Organization Name"
                  required
                  value={clientForm.name || ''}
                  onChange={(e) => setClientForm((f) => ({ ...f, name: e.target.value }))}
                />
                <KDRInput
                  label="Category"
                  placeholder="Print Bureau"
                  value={clientForm.category || ''}
                  onChange={(e) => setClientForm((f) => ({ ...f, category: e.target.value }))}
                />
                <KDRInput
                  label="Tag"
                  value={clientForm.tag || ''}
                  onChange={(e) => setClientForm((f) => ({ ...f, tag: e.target.value }))}
                />
                <KDRInput
                  label="Logo Image URL"
                  className="font-mono"
                  value={clientForm.image_url || ''}
                  onChange={(e) => setClientForm((f) => ({ ...f, image_url: e.target.value }))}
                />
                <KDRInput
                  label="Website URL"
                  className="font-mono"
                  value={clientForm.link_url || ''}
                  onChange={(e) => setClientForm((f) => ({ ...f, link_url: e.target.value }))}
                />
                <KDRInput
                  label="Order"
                  type="number"
                  value={clientForm.display_order ?? 0}
                  onChange={(e) => setClientForm((f) => ({ ...f, display_order: Number(e.target.value) }))}
                />
                <div className="md:col-span-3">
                  <KDRTextarea
                    label="Summary"
                    rows={2}
                    value={clientForm.summary || ''}
                    onChange={(e) => setClientForm((f) => ({ ...f, summary: e.target.value }))}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <KDRSwitch
                  checked={Boolean(clientForm.is_published)}
                  onChange={(val) => setClientForm((f) => ({ ...f, is_published: val }))}
                  label="Published"
                />
                <div className="flex items-center gap-2">
                  <PanelButton type="button" variant="outline" size="sm" onClick={() => setClientForm(null)}>
                    Cancel
                  </PanelButton>
                  <PanelButton
                    type="button"
                    size="sm"
                    loading={saveClient.isPending}
                    onClick={() => saveClient.mutate(clientForm)}
                    disabled={!clientForm.name}
                  >
                    <Save className="w-3.5 h-3.5" /> Save Client
                  </PanelButton>
                </div>
              </div>
            </PanelCard>
          )}

          {clients.length === 0 ? (
            <PanelCard>
              <EmptyState
                icon={<Users className="w-5 h-5" />}
                title="No trusted clients yet"
                description="Add notable customers or partners to showcase on the website."
              />
            </PanelCard>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {clients.map((cl) => (
                <PanelCard key={cl.id} className="p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">{cl.name}</h3>
                      <StatusBadge status={cl.is_published ? 'published' : 'hidden'} />
                    </div>
                    <span className="inline-block font-mono text-[10px] text-[#0062E3] uppercase font-semibold">
                      {cl.category || 'Client'}
                      {cl.tag ? ` • ${cl.tag}` : ''}
                    </span>
                    {cl.summary && <p className="text-xs text-slate-600 leading-relaxed">{cl.summary}</p>}
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                    {can('cms.edit') ? (
                      <PanelButton
                        type="button"
                        variant="secondary"
                        size="xs"
                        onClick={() => saveClient.mutate({ ...cl, is_published: !cl.is_published })}
                      >
                        {cl.is_published ? 'Set Hidden' : 'Set Published'}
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
                          onClick={() => setClientForm(cl)}
                          title="Edit client"
                          aria-label={`Edit ${cl.name}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </PanelButton>
                      )}
                      {can('cms.delete') && (
                        <PanelButton
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => setConfirmDelete({ kind: 'client', id: cl.id, label: `client "${cl.name}"` })}
                          title="Delete client"
                          aria-label={`Delete ${cl.name}`}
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
      )}

      <KDRConfirmDialog
        isOpen={Boolean(confirmDelete)}
        title="Confirm deletion"
        message={`Are you sure you want to permanently remove ${confirmDelete?.label}?`}
        confirmLabel="Delete"
        danger
        loading={
          deletePricing.isPending ||
          deleteFaq.isPending ||
          deletePortfolio.isPending ||
          deleteStat.isPending ||
          deleteClient.isPending
        }
        onCancel={() => setConfirmDelete(null)}
        onConfirm={executeConfirm}
      />
    </div>
  );
};

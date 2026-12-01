import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Save, Trash2 } from 'lucide-react';
import { panelApi } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PanelButton, PanelCard } from '../components/ui/Primitives';

interface PricingItem {
  id: number;
  name: string;
  price: string;
  billing_period: string;
  description: string;
  cta_text: string;
  cta_url: string;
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

export const PricingCollectionsPage: React.FC = () => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'pricing' | 'faqs' | 'portfolio' | 'stats'>('pricing');
  const [faqQ, setFaqQ] = useState('');
  const [faqA, setFaqA] = useState('');
  const [faqCat, setFaqCat] = useState('general');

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

  const updateStat = useMutation({
    mutationFn: async (s: StatItem) => panelApi.patch(`/statistics/${s.id}/`, s),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['panel-statistics'] }),
  });

  const addFaq = useMutation({
    mutationFn: async () =>
      panelApi.post('/faqs/', { question: faqQ, answer: faqA, category: faqCat, is_published: true }),
    onSuccess: () => {
      setFaqQ('');
      setFaqA('');
      qc.invalidateQueries({ queryKey: ['panel-faqs'] });
    },
  });

  const togglePricing = useMutation({
    mutationFn: async (p: PricingItem) =>
      panelApi.patch(`/pricing/${p.id}/`, { is_published: !p.is_published }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['panel-pricing'] }),
  });

  const togglePortfolio = useMutation({
    mutationFn: async (p: PortfolioItem) =>
      panelApi.patch(`/portfolio/${p.id}/`, { published_status: !p.published_status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['panel-portfolio'] }),
  });

  const deleteFaq = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/faqs/${id}/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['panel-faqs'] }),
  });

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Pricing, FAQs, Portfolio &amp; Statistics</h2>
        <p className="text-xs text-slate-500">Manage structured commercial tiers, Q&amp;A entries, portfolio deployments, and verified impact counters.</p>
      </div>

      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 text-xs">
        {[
          ['pricing', `Pricing Plans (${pricing.length})`],
          ['faqs', `FAQs (${faqs.length})`],
          ['portfolio', `Portfolio (${portfolio.length})`],
          ['stats', `Statistics (${stats.length})`],
        ].map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k as typeof tab)}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              tab === k ? 'bg-[#0062E3] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'pricing' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {pricing.map((p) => (
            <PanelCard key={p.id} className="p-5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">{p.name}</h3>
                {can('cms.edit') && (
                  <PanelButton type="button" variant="secondary" size="sm" onClick={() => togglePricing.mutate(p)}>
                    {p.is_published ? 'Published (Click to Hide)' : 'Hidden (Click to Publish)'}
                  </PanelButton>
                )}
              </div>
              <p className="text-base font-semibold text-[#0062E3]">
                {p.price} <span className="text-xs text-slate-500 font-normal">/ {p.billing_period}</span>
              </p>
              <p className="text-slate-600">{p.description}</p>
            </PanelCard>
          ))}
        </div>
      )}

      {tab === 'faqs' && (
        <div className="space-y-4">
          {can('cms.edit') && (
            <PanelCard className="p-4 space-y-3 text-xs">
              <h3 className="font-semibold text-slate-900">Add New FAQ</h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <input
                  placeholder="Question"
                  value={faqQ}
                  onChange={(e) => setFaqQ(e.target.value)}
                  className="md:col-span-2 px-3 py-1.5 rounded border border-slate-200"
                />
                <select
                  value={faqCat}
                  onChange={(e) => setFaqCat(e.target.value)}
                  className="px-3 py-1.5 rounded border border-slate-200 bg-white"
                >
                  <option value="general">General</option>
                  <option value="products">Products</option>
                  <option value="services">Services</option>
                  <option value="support">Support</option>
                </select>
                <PanelButton type="button" size="sm" onClick={() => addFaq.mutate()} disabled={!faqQ || !faqA}>
                  <Plus className="w-3.5 h-3.5" /> Add FAQ
                </PanelButton>
              </div>
              <textarea
                rows={2}
                placeholder="Accurate, concise answer..."
                value={faqA}
                onChange={(e) => setFaqA(e.target.value)}
                className="w-full px-3 py-1.5 rounded border border-slate-200"
              />
            </PanelCard>
          )}

          <PanelCard className="divide-y divide-slate-100">
            {faqs.map((f) => (
              <div key={f.id} className="p-4 flex items-start justify-between gap-4 text-xs">
                <div>
                  <span className="font-mono text-[10px] uppercase text-[#0062E3]">{f.category}</span>
                  <p className="font-semibold text-slate-900">{f.question}</p>
                  <p className="text-slate-600 mt-1">{f.answer}</p>
                </div>
                {can('cms.delete') && (
                  <button type="button" onClick={() => deleteFaq.mutate(f.id)} className="text-slate-400 hover:text-rose-600 p-1">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </PanelCard>
        </div>
      )}

      {tab === 'portfolio' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {portfolio.map((proj) => (
            <PanelCard key={proj.id} className="p-5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase text-[#0062E3]">{proj.category}</span>
                {can('cms.edit') && (
                  <PanelButton type="button" variant="secondary" size="sm" onClick={() => togglePortfolio.mutate(proj)}>
                    {proj.published_status ? 'Published' : 'Draft'}
                  </PanelButton>
                )}
              </div>
              <h3 className="text-sm font-semibold text-slate-900">{proj.title}</h3>
              <p className="text-slate-600">{proj.short_summary}</p>
              <p className="text-[11px] font-mono text-slate-400">{proj.technologies}</p>
            </PanelCard>
          ))}
        </div>
      )}

      {tab === 'stats' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {stats.map((st) => (
            <PanelCard key={st.id} className="p-4 space-y-2.5 text-xs">
              <p className="font-semibold text-slate-900">{st.label}</p>
              <div className="text-xl font-semibold text-[#0062E3] tabular-nums">
                {st.value} {st.suffix}
              </div>
              <p className="text-slate-600">{st.description}</p>
              {can('cms.edit') && (
                <PanelButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => updateStat.mutate({ ...st, is_published: !st.is_published })}
                >
                  <Save className="w-3 h-3" /> {st.is_published ? 'Visible on Home (Toggle)' : 'Hidden (Toggle)'}
                </PanelButton>
              )}
            </PanelCard>
          ))}
        </div>
      )}
    </div>
  );
};


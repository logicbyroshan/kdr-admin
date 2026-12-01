import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Search,
  ShieldCheck,
  Tag,
  X,
} from 'lucide-react';
import { panelApi } from '../../api/client';
import type { KMCustomerFAQ, KMPricingPlan, KMProductFeature, KMSalesPlaybook } from './KMMarketingTabs';
import type { KMArticle } from './types';

interface SearchResponsePayload {
  query: string;
  total: number;
  has_verified_match: boolean;
  direct_answer: string | null;
  unverified_notice: string | null;
  pricing_matches: KMPricingPlan[];
  feature_matches: KMProductFeature[];
  faq_matches: KMCustomerFAQ[];
  playbook_matches: KMSalesPlaybook[];
  results: KMArticle[];
}

interface KMSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectArticle: (slug: string) => void;
}

export const KMSearchModal: React.FC<KMSearchModalProps> = ({
  isOpen,
  onClose,
  onSelectArticle,
}) => {
  const [query, setQuery] = useState('');
  const [data, setData] = useState<SearchResponsePayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [productFilter, setProductFilter] = useState('');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!query.trim()) {
      setData(null);
      return;
    }

    const timer = setTimeout(() => {
      setLoading(true);
      const params = new URLSearchParams({ q: query.trim() });
      if (productFilter) params.append('product_slug', productFilter);

      panelApi
        .get<SearchResponsePayload>(`/km/search/?${params.toString()}`)
        .then((res) => setData(res.data))
        .catch(() => setData(null))
        .finally(() => setLoading(false));
    }, 200);

    return () => clearTimeout(timer);
  }, [query, productFilter]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-start justify-center p-4 sm:p-6 pt-12 sm:pt-20">
      <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full border border-slate-200 overflow-hidden flex flex-col max-h-[84vh]">
        <div className="p-4 border-b border-slate-100 flex items-center gap-3 bg-slate-50/60">
          <Search className="w-5 h-5 text-[#0062E3] shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder='Ask e.g. "CardFlow price", "Does EazeFlow work offline?", "VidyaFlow Starter"...'
            className="w-full text-sm bg-transparent border-0 focus:outline-none text-slate-900 placeholder:text-slate-400"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 hover:bg-slate-200/60 rounded text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2 bg-white border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto text-[11px]">
          {[
            { slug: '', label: 'All Products' },
            { slug: 'cardflow', label: 'CardFlow' },
            { slug: 'vidyaflow', label: 'VidyaFlow' },
            { slug: 'printflow', label: 'PrintFlow' },
            { slug: 'eazeflow', label: 'EazeFlow' },
            { slug: 'web_services', label: 'Web Services' },
          ].map((item) => (
            <button
              key={item.slug}
              type="button"
              onClick={() => setProductFilter(item.slug)}
              className={`px-2.5 py-1 rounded-full font-medium whitespace-nowrap ${
                productFilter === item.slug
                  ? 'bg-[#0062E3] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {!query.trim() && (
            <div className="p-6 text-center text-slate-500 space-y-1">
              <p className="font-medium text-slate-800">Instant Marketing &amp; Sales Answer Engine</p>
              <p className="text-[11px]">Searches approved pricing, feature availability, limitations, FAQs, objections, and product guides.</p>
            </div>
          )}

          {loading && <div className="p-4 text-slate-500">Searching verified knowledge...</div>}

          {!loading && data && !data.has_verified_match && (
            <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <div>
                <div className="font-semibold">No Verified Match Found</div>
                <p className="mt-0.5">{data.unverified_notice}</p>
              </div>
            </div>
          )}

          {!loading && data?.direct_answer && (
            <div className="p-3.5 rounded-lg bg-blue-50/80 border border-blue-200 text-slate-900">
              <div className="text-[10px] font-mono uppercase text-[#0062E3] font-semibold mb-1">
                Verified Direct Answer
              </div>
              <p className="font-medium leading-relaxed">{data.direct_answer}</p>
            </div>
          )}

          {!loading && (data?.pricing_matches?.length ?? 0) > 0 && (
            <div className="space-y-2">
              <h4 className="text-[11px] font-mono uppercase text-slate-400 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5" /> Active Approved Pricing
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {data?.pricing_matches.map((p) => (
                  <div key={p.id} className="p-3 rounded-lg border border-emerald-200 bg-emerald-50/40">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">{p.product_display} &mdash; {p.plan_name}</span>
                      <span className="font-bold text-emerald-700">{p.price_display}</span>
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      {p.billing_period} &bull; Setup: {p.setup_fee_display}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!loading && (data?.feature_matches?.length ?? 0) > 0 && (
            <div className="space-y-1.5">
              <h4 className="text-[11px] font-mono uppercase text-slate-400">Features &amp; Verified Limitations</h4>
              {data?.feature_matches.map((f) => (
                <div key={f.id} className="p-2.5 rounded border border-slate-200 bg-white">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">[{f.product_display}] {f.name}</span>
                    <span className="text-[10px] font-mono uppercase text-[#0062E3]">{f.availability_display}</span>
                  </div>
                  <p className="text-slate-600 mt-0.5">{f.description}</p>
                  {f.limitations && <p className="text-[11px] text-amber-800 mt-0.5">Limitation: {f.limitations}</p>}
                </div>
              ))}
            </div>
          )}

          {!loading && (data?.faq_matches?.length ?? 0) > 0 && (
            <div className="space-y-1.5">
              <h4 className="text-[11px] font-mono uppercase text-slate-400 flex items-center gap-1">
                <HelpCircle className="w-3.5 h-3.5" /> Verified FAQs
              </h4>
              {data?.faq_matches.map((q) => (
                <div key={q.id} className="p-2.5 rounded border border-slate-200 bg-slate-50/70">
                  <div className="font-semibold text-slate-900">{q.question}</div>
                  <p className="text-slate-600 mt-0.5">{q.answer}</p>
                </div>
              ))}
            </div>
          )}

          {!loading && (data?.playbook_matches?.length ?? 0) > 0 && (
            <div className="space-y-1.5">
              <h4 className="text-[11px] font-mono uppercase text-slate-400">Sales Playbooks &amp; Objections</h4>
              {data?.playbook_matches.map((pb) => (
                <div key={pb.id} className="p-2.5 rounded border border-slate-200 bg-white">
                  <div className="font-semibold text-slate-900">{pb.title}</div>
                  <p className="text-slate-600 mt-0.5">{pb.recommended_response}</p>
                </div>
              ))}
            </div>
          )}

          {!loading && (data?.results?.length ?? 0) > 0 && (
            <div className="space-y-1.5">
              <h4 className="text-[11px] font-mono uppercase text-slate-400">Product Guides &amp; Articles</h4>
              {data?.results.map((art) => (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => {
                    onSelectArticle(art.slug);
                    onClose();
                  }}
                  className="w-full text-left p-2.5 rounded border border-slate-200 hover:bg-blue-50/60 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{art.title}</div>
                    <div className="text-[11px] text-slate-500 line-clamp-1">{art.summary}</div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 shrink-0">
                    {art.is_verified ? <ShieldCheck className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    {art.product_slug_display || art.record_type_display}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

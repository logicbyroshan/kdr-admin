import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, Save, Shield } from 'lucide-react';
import { panelApi } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PanelButton, PanelCard, StatusBadge } from '../components/ui/Primitives';

interface SEOItem {
  id: number;
  route_path: string;
  page_label: string;
  is_protected_route: boolean;
  seo_title: string;
  meta_description: string;
  keywords: string;
  canonical_url: string;
  robots_directive: string;
  og_title: string;
  og_description: string;
  og_image_url: string;
  twitter_title: string;
  twitter_description: string;
  twitter_image_url: string;
  schema_type: string;
  schema_json: Record<string, unknown>;
  status: string;
}

export const SEOPage: React.FC = () => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<SEOItem | null>(null);
  const [form, setForm] = useState<Partial<SEOItem>>({});
  const [schemaRaw, setSchemaRaw] = useState('{}');
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data: configs = [] } = useQuery({
    queryKey: ['panel-seo'],
    queryFn: async () => (await panelApi.get<SEOItem[]>('/seo/')).data,
  });

  useEffect(() => {
    if (!selected && configs.length > 0) {
      const c = configs[0];
      setSelected(c);
      setForm(c);
      setSchemaRaw(JSON.stringify(c.schema_json || {}, null, 2));
    }
  }, [configs, selected]);

  const { data: media = [] } = useQuery({
    queryKey: ['panel-media-og'],
    queryFn: async () => (await panelApi.get<Array<{ id: number; title: string; public_url: string }>>('/media/?media_type=image')).data,
  });

  const selectConfig = (c: SEOItem) => {
    setSelected(c);
    setForm(c);
    setSchemaRaw(JSON.stringify(c.schema_json || {}, null, 2));
    setFeedback(null);
  };

  const saveSEO = useMutation({
    mutationFn: async () => {
      const parsedSchema = schemaRaw.trim() ? JSON.parse(schemaRaw) : {};
      const payload = { ...form, schema_json: parsedSchema };
      if (selected && selected.id > 0) {
        return (await panelApi.patch<SEOItem>(`/seo/${selected.id}/`, payload)).data;
      }
      return (await panelApi.post<SEOItem>('/seo/', payload)).data;
    },
    onSuccess: (saved) => {
      selectConfig(saved);
      setFeedback('SEO configuration saved cleanly.');
      qc.invalidateQueries({ queryKey: ['panel-seo'] });
    },
    onError: (err: unknown) => {
      const e = err as { message?: string; response?: { data?: unknown } };
      setFeedback(`Error: ${e.response?.data ? JSON.stringify(e.response.data) : e.message}`);
    },
  });

  const titlePreview = form.seo_title || 'KDR Softwares';
  const descPreview = form.meta_description || 'Practical software products and technology solutions.';
  const ogImgPreview = form.og_image_url || 'https://kdrsoftwares.in/og-image.png';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Central SEO &amp; Social Preview Management</h2>
          <p className="text-xs text-slate-500">
            Manage metadata, robots directives, social sharing images (1200×630 recommended), and Schema.org markup per route.
          </p>
        </div>
        {can('seo.edit') && (
          <PanelButton
            type="button"
            size="sm"
            onClick={() =>
              selectConfig({
                id: 0,
                route_path: '/new-route',
                page_label: 'New Route',
                is_protected_route: false,
                seo_title: '',
                meta_description: '',
                keywords: '',
                canonical_url: 'https://kdrsoftwares.in/new-route',
                robots_directive: 'index,follow',
                og_title: '',
                og_description: '',
                og_image_url: 'https://kdrsoftwares.in/og-image.png',
                twitter_title: '',
                twitter_description: '',
                twitter_image_url: 'https://kdrsoftwares.in/og-image.png',
                schema_type: 'WebPage',
                schema_json: {},
                status: 'draft',
              })
            }
          >
            <Plus className="w-3.5 h-3.5" /> Add Route SEO
          </PanelButton>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <PanelCard className="lg:col-span-4 divide-y divide-slate-100 max-h-[75vh] overflow-y-auto">
          {configs.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => selectConfig(c)}
              className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 hover:bg-slate-50 ${
                selected?.id === c.id ? 'bg-blue-50/70' : ''
              }`}
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-900 flex items-center gap-1.5">
                  {c.page_label}
                  {c.is_protected_route && <Shield className="w-3 h-3 text-[#0062E3]" />}
                </p>
                <span className="font-mono text-[11px] text-slate-400 truncate block">{c.route_path}</span>
              </div>
              <StatusBadge status={c.status} />
            </button>
          ))}
        </PanelCard>

        {selected && (
          <div className="lg:col-span-8 space-y-4">
            <PanelCard className="p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span className="font-mono font-semibold text-[#0062E3]">{selected.route_path}</span>
                {selected.id > 0 && can('cms.publish') && (
                  <PanelButton
                    type="button"
                    size="sm"
                    onClick={async () => {
                      const pub = (await panelApi.post<SEOItem>(`/seo/${selected.id}/publish/`)).data;
                      selectConfig(pub);
                      setFeedback('Published SEO config.');
                      qc.invalidateQueries({ queryKey: ['panel-seo'] });
                    }}
                  >
                    <Check className="w-3.5 h-3.5" /> Publish
                  </PanelButton>
                )}
              </div>

              {feedback && <div className="p-2.5 rounded bg-blue-50 border border-blue-200">{feedback}</div>}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Route Path</label>
                  <input
                    disabled={selected.is_protected_route}
                    value={form.route_path || ''}
                    onChange={(e) => setForm((f) => ({ ...f, route_path: e.target.value }))}
                    className="w-full px-3 py-1.5 rounded border border-slate-200 font-mono disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Robots Directive</label>
                  <select
                    value={form.robots_directive || 'index,follow'}
                    onChange={(e) => setForm((f) => ({ ...f, robots_directive: e.target.value }))}
                    className="w-full px-3 py-1.5 rounded border border-slate-200 bg-white"
                  >
                    <option value="index,follow">index,follow</option>
                    <option value="noindex,follow">noindex,follow</option>
                    <option value="noindex,nofollow">noindex,nofollow</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">
                    SEO Title ({titlePreview.length}/65 chars recommended)
                  </label>
                  <input
                    value={form.seo_title || ''}
                    onChange={(e) => setForm((f) => ({ ...f, seo_title: e.target.value }))}
                    className="w-full px-3 py-1.5 rounded border border-slate-200"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">
                    Meta Description ({descPreview.length}/160 chars)
                  </label>
                  <textarea
                    rows={2}
                    value={form.meta_description || ''}
                    onChange={(e) => setForm((f) => ({ ...f, meta_description: e.target.value }))}
                    className="w-full px-3 py-1.5 rounded border border-slate-200"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">
                    Social Preview / OG Image (Recommended: 1200×630)
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={form.og_image_url || ''}
                      onChange={(e) => setForm((f) => ({ ...f, og_image_url: e.target.value }))}
                      className="flex-1 px-3 py-1.5 rounded border border-slate-200 font-mono"
                    />
                    <select
                      onChange={(e) => {
                        if (e.target.value) setForm((f) => ({ ...f, og_image_url: e.target.value }));
                      }}
                      className="px-2.5 py-1.5 rounded border border-slate-200 bg-white max-w-[200px]"
                      defaultValue=""
                    >
                      <option value="" disabled>Pick from Media...</option>
                      {media.map((m) => (
                        <option key={m.id} value={m.public_url}>{m.title}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">Schema.org JSON-LD Override</label>
                  <textarea
                    rows={3}
                    value={schemaRaw}
                    onChange={(e) => setSchemaRaw(e.target.value)}
                    className="w-full px-3 py-1.5 rounded border border-slate-200 font-mono text-[11px] bg-slate-50"
                  />
                </div>
              </div>

              {can('seo.edit') && (
                <PanelButton type="button" onClick={() => saveSEO.mutate()} disabled={saveSEO.isPending}>
                  <Save className="w-3.5 h-3.5" /> {saveSEO.isPending ? 'Saving...' : 'Save SEO Settings'}
                </PanelButton>
              )}
            </PanelCard>

            {/* Live Search SERP & Social Card Visual Previews */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <PanelCard className="p-4 space-y-1.5">
                <span className="text-[10px] font-mono uppercase text-slate-400">Google Search Preview</span>
                <p className="text-[11px] text-emerald-700 truncate">{form.canonical_url || `https://kdrsoftwares.in${form.route_path}`}</p>
                <p className="text-sm font-medium text-[#1A0DAB] leading-snug">{titlePreview}</p>
                <p className="text-xs text-slate-600 line-clamp-2">{descPreview}</p>
              </PanelCard>

              <PanelCard className="overflow-hidden">
                <div className="h-28 bg-slate-900 overflow-hidden flex items-center justify-center">
                  <img
                    src={ogImgPreview.replace('https://kdrsoftwares.in', '')}
                    alt="Social Share Preview"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = 'none';
                    }}
                  />
                </div>
                <div className="p-3 bg-slate-50 border-t border-slate-200">
                  <span className="text-[10px] uppercase text-slate-400 font-mono">kdrsoftwares.in</span>
                  <p className="text-xs font-semibold text-slate-900 truncate">{form.og_title || titlePreview}</p>
                </div>
              </PanelCard>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};


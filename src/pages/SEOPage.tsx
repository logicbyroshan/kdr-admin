import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, Save, Search, Shield, Trash2 } from 'lucide-react';
import { panelApi } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { KDRConfirmDialog, KDRInput, KDRSelect, KDRTextarea } from '../components/ui/FormControls';
import { AlertBanner, PanelButton, PanelCard, StatusBadge } from '../components/ui/Primitives';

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
  const [routeSearch, setRouteSearch] = useState('');
  const [selected, setSelected] = useState<SEOItem | null>(null);
  const [form, setForm] = useState<Partial<SEOItem>>({});
  const [schemaRaw, setSchemaRaw] = useState('{}');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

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
    queryFn: async () =>
      (await panelApi.get<Array<{ id: number; title: string; public_url: string }>>('/media/?media_type=image')).data,
  });

  const filteredConfigs = useMemo(() => {
    const q = routeSearch.trim().toLowerCase();
    if (!q) return configs;
    return configs.filter(
      (c) => c.route_path.toLowerCase().includes(q) || c.page_label.toLowerCase().includes(q)
    );
  }, [configs, routeSearch]);

  const selectConfig = (c: SEOItem) => {
    setSelected(c);
    setForm(c);
    setSchemaRaw(JSON.stringify(c.schema_json || {}, null, 2));
    setFeedback(null);
  };

  const saveSEO = useMutation({
    mutationFn: async () => {
      let parsedSchema: Record<string, unknown> = {};
      if (schemaRaw.trim()) {
        try {
          parsedSchema = JSON.parse(schemaRaw);
        } catch {
          throw new Error('Schema.org JSON-LD contains invalid JSON syntax.');
        }
      }
      const payload = {
        route_path: form.route_path || '/new-route',
        page_label: form.page_label || '',
        seo_title: form.seo_title || '',
        meta_description: form.meta_description || '',
        keywords: form.keywords || '',
        canonical_url: form.canonical_url || '',
        robots_directive: form.robots_directive || 'index,follow',
        og_title: form.og_title || '',
        og_description: form.og_description || '',
        og_image_url: form.og_image_url || '',
        twitter_title: form.twitter_title || '',
        twitter_description: form.twitter_description || '',
        twitter_image_url: form.twitter_image_url || '',
        schema_type: form.schema_type || 'WebPage',
        schema_json: parsedSchema,
      };
      if (selected && selected.id > 0) {
        return (await panelApi.patch<SEOItem>(`/seo/${selected.id}/`, payload)).data;
      }
      return (await panelApi.post<SEOItem>('/seo/', payload)).data;
    },
    onSuccess: (saved) => {
      selectConfig(saved);
      setFeedback('SEO configuration saved.');
      qc.invalidateQueries({ queryKey: ['panel-seo'] });
    },
    onError: (err: unknown) => {
      const e = err as { message?: string; response?: { data?: unknown } };
      setFeedback(`Save error: ${e.response?.data ? JSON.stringify(e.response.data) : e.message}`);
    },
  });

  const deleteSEO = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/seo/${id}/`),
    onSuccess: () => {
      setConfirmDeleteId(null);
      setSelected(null);
      setFeedback('SEO route configuration deleted.');
      qc.invalidateQueries({ queryKey: ['panel-seo'] });
    },
    onError: (err: unknown) => {
      setConfirmDeleteId(null);
      const e = err as { response?: { data?: unknown }; message?: string };
      setFeedback(`Delete error: ${e.response?.data ? JSON.stringify(e.response.data) : e.message}`);
    },
  });

  const titlePreview = form.seo_title || 'KDR Softwares';
  const descPreview = form.meta_description || 'Practical software products and technology solutions.';
  const ogImgPreview = form.og_image_url || 'https://kdrsoftwares.in/og-image.png';

  return (
    <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden flex flex-col gap-4">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[11px] px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-700 tabular-nums">
          {configs.length} routes
        </span>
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

      {feedback && <AlertBanner message={feedback} onDismiss={() => setFeedback(null)} />}

      <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] gap-5 items-stretch">
        <PanelCard className="lg:col-span-4 lg:h-full lg:min-h-0 flex flex-col overflow-hidden">
          <div className="p-3 border-b border-slate-100 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={routeSearch}
                onChange={(e) => setRouteSearch(e.target.value)}
                aria-label="Filter routes" placeholder="Filter routes..."
                className="w-full h-8 pl-8 pr-2.5 rounded-md border border-slate-200 text-xs bg-slate-50/70 focus:bg-white"
              />
            </div>
          </div>
          <div className="divide-y divide-slate-100 flex-1 min-h-0 overflow-y-auto">
            {filteredConfigs.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => selectConfig(c)}
                className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 hover:bg-slate-50 transition-colors ${
                  selected?.id === c.id ? 'bg-blue-50/70 border-l-2 border-l-[#0062E3]' : ''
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
          </div>
        </PanelCard>

        {selected && (
          <div className="lg:col-span-8 lg:h-full lg:min-h-0 lg:overflow-y-auto space-y-4">
            <PanelCard className="p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <span className="font-mono font-semibold text-[#0062E3]">{selected.route_path}</span>
                {selected.id > 0 && (
                  <div className="flex items-center gap-2">
                    {(can('cms.publish') || can('seo.edit')) && (
                      <PanelButton
                        type="button"
                        size="sm"
                        onClick={async () => {
                          try {
                            const pub = (await panelApi.post<SEOItem>(`/seo/${selected.id}/publish/`)).data;
                            selectConfig(pub);
                            setFeedback('Published SEO config.');
                            qc.invalidateQueries({ queryKey: ['panel-seo'] });
                          } catch (err: unknown) {
                            const e = err as { response?: { data?: unknown }; message?: string };
                            setFeedback(`Publish error: ${e.response?.data ? JSON.stringify(e.response.data) : e.message}`);
                          }
                        }}
                      >
                        <Check className="w-3.5 h-3.5" /> Publish
                      </PanelButton>
                    )}
                    {can('cms.delete') && !selected.is_protected_route && (
                      <PanelButton
                        type="button"
                        variant="danger"
                        size="sm"
                        aria-label="Delete SEO route"
                        onClick={() => setConfirmDeleteId(selected.id)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </PanelButton>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <KDRInput
                  label="Page Label"
                  value={form.page_label || ''}
                  onChange={(e) => setForm((f) => ({ ...f, page_label: e.target.value }))}
                />
                <KDRInput
                  label="Route Path"
                  disabled={selected.is_protected_route}
                  value={form.route_path || ''}
                  onChange={(e) => setForm((f) => ({ ...f, route_path: e.target.value }))}
                  className="font-mono"
                />
                <KDRSelect
                  label="Robots Directive"
                  value={form.robots_directive || 'index,follow'}
                  onChange={(e) => setForm((f) => ({ ...f, robots_directive: e.target.value }))}
                >
                  <option value="index,follow">index,follow</option>
                  <option value="noindex,follow">noindex,follow</option>
                  <option value="noindex,nofollow">noindex,nofollow</option>
                </KDRSelect>
                <KDRInput
                  label="Schema Type"
                  value={form.schema_type || 'WebPage'}
                  onChange={(e) => setForm((f) => ({ ...f, schema_type: e.target.value }))}
                  className="font-mono"
                />
                <div className="sm:col-span-2">
                  <KDRInput
                    label={`SEO Title (${titlePreview.length}/65 chars)`}
                    value={form.seo_title || ''}
                    onChange={(e) => setForm((f) => ({ ...f, seo_title: e.target.value }))}
                  />
                </div>
                <div className="sm:col-span-2">
                  <KDRTextarea
                    label={`Meta Description (${descPreview.length}/160 chars)`}
                    rows={2}
                    value={form.meta_description || ''}
                    onChange={(e) => setForm((f) => ({ ...f, meta_description: e.target.value }))}
                  />
                </div>
                <KDRInput
                  label="Keywords"
                  value={form.keywords || ''}
                  onChange={(e) => setForm((f) => ({ ...f, keywords: e.target.value }))}
                />
                <KDRInput
                  label="Canonical URL"
                  value={form.canonical_url || ''}
                  onChange={(e) => setForm((f) => ({ ...f, canonical_url: e.target.value }))}
                  className="font-mono"
                />
                <KDRInput
                  label="OG Title"
                  value={form.og_title || ''}
                  onChange={(e) => setForm((f) => ({ ...f, og_title: e.target.value }))}
                />
                <KDRInput
                  label="Twitter Title"
                  value={form.twitter_title || ''}
                  onChange={(e) => setForm((f) => ({ ...f, twitter_title: e.target.value }))}
                />
                <div className="sm:col-span-2">
                  <KDRTextarea
                    label="OG Description"
                    rows={2}
                    value={form.og_description || ''}
                    onChange={(e) => setForm((f) => ({ ...f, og_description: e.target.value }))}
                  />
                </div>
                <div className="sm:col-span-2">
                  <KDRTextarea
                    label="Twitter Description"
                    rows={2}
                    value={form.twitter_description || ''}
                    onChange={(e) => setForm((f) => ({ ...f, twitter_description: e.target.value }))}
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label htmlFor="seo-og-image" className="block text-xs font-semibold text-slate-700">
                    Social Preview / OG Image URL (1200×630)
                  </label>
                  <div className="flex flex-wrap gap-2 items-center">
                    <div className="flex-1 min-w-[200px]">
                      <KDRInput
                        id="seo-og-image"
                        value={form.og_image_url || ''}
                        onChange={(e) => setForm((f) => ({ ...f, og_image_url: e.target.value }))}
                        className="font-mono"
                      />
                    </div>
                    <KDRSelect
                      containerClassName="w-[210px]"
                      value=""
                      placeholder="Pick from Media..."
                      onValueChange={(val) => {
                        if (val) setForm((f) => ({ ...f, og_image_url: val }));
                      }}
                    >
                      {media.map((m) => (
                        <option key={m.id} value={m.public_url}>
                          {m.title}
                        </option>
                      ))}
                    </KDRSelect>
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <KDRInput
                    label="Twitter Image URL"
                    value={form.twitter_image_url || ''}
                    onChange={(e) => setForm((f) => ({ ...f, twitter_image_url: e.target.value }))}
                    className="font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <KDRTextarea
                    label="Schema.org JSON-LD Override"
                    rows={3}
                    value={schemaRaw}
                    onChange={(e) => setSchemaRaw(e.target.value)}
                    className="font-mono text-[11px] bg-slate-50"
                  />
                </div>
              </div>

              {can('seo.edit') && (
                <PanelButton type="button" size="sm" loading={saveSEO.isPending} onClick={() => saveSEO.mutate()}>
                  <Save className="w-3.5 h-3.5" /> Save SEO Settings
                </PanelButton>
              )}
            </PanelCard>

            {/* Live Search SERP & Social Card Previews */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <PanelCard className="p-4 space-y-1.5">
                <span className="text-[10px] font-mono uppercase text-slate-400">Google Search Preview</span>
                <p className="text-[11px] text-emerald-700 truncate">
                  {form.canonical_url || `https://kdrsoftwares.in${form.route_path}`}
                </p>
                <p className="text-sm font-medium text-[#1A0DAB] leading-snug">{titlePreview}</p>
                <p className="text-xs text-slate-600 line-clamp-2">{descPreview}</p>
              </PanelCard>

              <PanelCard className="overflow-hidden">
                <div className="h-28 bg-slate-900 overflow-hidden flex items-center justify-center">
                  <img
                    src={ogImgPreview}
                    alt="Social Share Preview"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = '/logo-sm.webp';
                      (e.target as HTMLImageElement).className = 'w-14 h-14 object-contain opacity-80';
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

      <KDRConfirmDialog
        isOpen={confirmDeleteId !== null}
        title="Delete SEO Configuration"
        message={`Delete SEO metadata rules for route "${selected?.route_path}"?`}
        confirmLabel="Delete Route SEO"
        danger
        loading={deleteSEO.isPending}
        onCancel={() => setConfirmDeleteId(null)}
        onConfirm={() => confirmDeleteId !== null && deleteSEO.mutate(confirmDeleteId)}
      />
    </div>
  );
};

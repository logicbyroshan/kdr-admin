import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Eye, EyeOff, Plus, RotateCcw, Save, Shield, Trash2 } from 'lucide-react';
import { panelApi, PUBLIC_SITE_URL } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PanelButton, PanelCard, StatusBadge } from '../components/ui/Primitives';

interface PageSectionItem {
  heading?: string;
  body?: string;
  cta_label?: string;
  cta_url?: string;
}

interface PageRecord {
  id: number;
  title: string;
  slug: string;
  is_system_route: boolean;
  summary: string;
  draft_sections: PageSectionItem[];
  published_sections: PageSectionItem[];
  cta_label: string;
  cta_url: string;
  status: string;
  scheduled_publish_at: string | null;
  published_at: string | null;
}

export const PagesModulePage: React.FC = () => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<PageRecord | null>(null);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [summary, setSummary] = useState('');
  const [ctaLabel, setCtaLabel] = useState('');
  const [ctaUrl, setCtaUrl] = useState('');
  const [sections, setSections] = useState<PageSectionItem[]>([]);
  const [scheduleAt, setScheduleAt] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const { data: pages = [] } = useQuery({
    queryKey: ['panel-pages'],
    queryFn: async () => (await panelApi.get<PageRecord[]>('/pages/')).data,
  });

  useEffect(() => {
    if (!selected && pages.length > 0) {
      const p = pages[0];
      setSelected(p);
      setTitle(p.title);
      setSlug(p.slug);
      setSummary(p.summary);
      setCtaLabel(p.cta_label || '');
      setCtaUrl(p.cta_url || '');
      setSections(p.draft_sections || []);
    }
  }, [pages, selected]);

  const { data: revisions = [] } = useQuery({
    queryKey: ['page-revisions', selected?.id],
    enabled: Boolean(selected?.id),
    queryFn: async () =>
      (await panelApi.get<Array<{ id: number; revision_number: number; note: string; created_at: string }>>(`/pages/${selected!.id}/revisions/`)).data,
  });

  const selectPage = (p: PageRecord) => {
    setSelected(p);
    setTitle(p.title);
    setSlug(p.slug);
    setSummary(p.summary);
    setCtaLabel(p.cta_label || '');
    setCtaUrl(p.cta_url || '');
    setSections(p.draft_sections || []);
    setScheduleAt('');
    setFeedback(null);
    setPreviewUrl(null);
  };

  const startNewPage = () => {
    setSelected({
      id: 0,
      title: '',
      slug: '',
      is_system_route: false,
      summary: '',
      draft_sections: [{ heading: 'Overview', body: '' }],
      published_sections: [],
      cta_label: 'Contact Us',
      cta_url: '/#contact',
      status: 'draft',
      scheduled_publish_at: null,
      published_at: null,
    });
    setTitle('');
    setSlug('');
    setSummary('');
    setCtaLabel('Contact Us');
    setCtaUrl('/#contact');
    setSections([{ heading: 'Overview', body: '' }]);
    setFeedback(null);
  };

  const savePage = useMutation({
    mutationFn: async () => {
      const payload = { title, slug, summary, cta_label: ctaLabel, cta_url: ctaUrl, draft_sections: sections };
      if (selected && selected.id > 0) {
        return (await panelApi.patch<PageRecord>(`/pages/${selected.id}/`, payload)).data;
      }
      return (await panelApi.post<PageRecord>('/pages/', payload)).data;
    },
    onSuccess: (saved) => {
      selectPage(saved);
      setFeedback('Page draft saved.');
      qc.invalidateQueries({ queryKey: ['panel-pages'] });
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown } };
      setFeedback(`Validation error: ${JSON.stringify(e.response?.data || 'Unable to save')}`);
    },
  });

  const publishPage = useMutation({
    mutationFn: async (scheduled?: string) =>
      (
        await panelApi.post<PageRecord>(
          `/pages/${selected!.id}/publish/`,
          scheduled ? { scheduled_publish_at: new Date(scheduled).toISOString() } : {}
        )
      ).data,
    onSuccess: (saved) => {
      selectPage(saved);
      setFeedback(saved.status === 'scheduled' ? 'Scheduled for publishing.' : 'Published live at /pages/' + saved.slug);
      qc.invalidateQueries({ queryKey: ['panel-pages'] });
    },
  });

  const unpublishPage = useMutation({
    mutationFn: async () => (await panelApi.post<PageRecord>(`/pages/${selected!.id}/unpublish/`)).data,
    onSuccess: (saved) => {
      selectPage(saved);
      setFeedback('Page moved back to Draft.');
      qc.invalidateQueries({ queryKey: ['panel-pages'] });
    },
  });

  const deletePage = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/pages/${id}/`),
    onSuccess: () => {
      setSelected(null);
      qc.invalidateQueries({ queryKey: ['panel-pages'] });
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown } };
      setFeedback(`Blocked: ${JSON.stringify(e.response?.data)}`);
    },
  });

  const generatePreview = async () => {
    if (!selected || selected.id <= 0) return;
    const res = await panelApi.post<{ token: string }>(`/pages/${selected.id}/preview-token/`);
    setPreviewUrl(`${PUBLIC_SITE_URL}/pages/${selected.slug}?preview_token=${encodeURIComponent(res.data.token)}`);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Pages Module</h2>
          <p className="text-xs text-slate-500">
            Create custom landing pages, configure structured sections, and safeguard protected system routes.
          </p>
        </div>
        {can('cms.edit') && (
          <PanelButton type="button" size="sm" onClick={startNewPage}>
            <Plus className="w-3.5 h-3.5" />
            <span>New Page</span>
          </PanelButton>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <PanelCard className="lg:col-span-4 divide-y divide-slate-100">
          {pages.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => selectPage(p)}
              className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 hover:bg-slate-50 transition-colors ${
                selected?.id === p.id ? 'bg-blue-50/70' : ''
              }`}
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-900 truncate flex items-center gap-1.5">
                  {p.title}
                  {p.is_system_route && (
                    <span title="Protected System Route">
                      <Shield className="w-3 h-3 text-[#0062E3]" />
                    </span>
                  )}
                </p>
                <span className="font-mono text-[11px] text-slate-400">/{p.slug}</span>
              </div>
              <StatusBadge status={p.status} />
            </button>
          ))}
        </PanelCard>

        {selected && (
          <PanelCard className="lg:col-span-8 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  {selected.id > 0 ? selected.title : 'Create Custom Page'}
                </h3>
                {selected.is_system_route && (
                  <span className="text-[10px] font-mono bg-blue-50 text-[#0062E3] px-2 py-0.5 rounded border border-blue-200">
                    Protected Route
                  </span>
                )}
              </div>

              {selected.id > 0 && (
                <div className="flex items-center gap-2">
                  <PanelButton type="button" variant="secondary" size="sm" onClick={generatePreview}>
                    <Eye className="w-3.5 h-3.5" />
                    <span>Preview</span>
                  </PanelButton>
                  {can('cms.publish') && (
                    <PanelButton type="button" size="sm" onClick={() => publishPage.mutate(undefined)}>
                      <Check className="w-3.5 h-3.5" />
                      <span>Publish</span>
                    </PanelButton>
                  )}
                  {can('cms.publish') && !selected.is_system_route && selected.status === 'published' && (
                    <PanelButton type="button" variant="secondary" size="sm" onClick={() => unpublishPage.mutate()}>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Unpublish</span>
                    </PanelButton>
                  )}
                  {can('cms.delete') && !selected.is_system_route && (
                    <PanelButton type="button" variant="danger" size="sm" onClick={() => deletePage.mutate(selected.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </PanelButton>
                  )}
                </div>
              )}
            </div>

            {feedback && <div className="p-2.5 rounded bg-blue-50 border border-blue-200 text-xs">{feedback}</div>}
            {previewUrl && (
              <div className="p-2.5 rounded bg-amber-50 border border-amber-200 text-xs flex justify-between">
                <span>Draft Preview Link:</span>
                <a href={previewUrl} target="_blank" rel="noreferrer" className="text-[#0062E3] font-medium hover:underline">
                  Open Custom Page Preview ↗
                </a>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Page Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-md border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Slug</label>
                <input
                  type="text"
                  disabled={selected.is_system_route}
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-md border border-slate-200 disabled:bg-slate-100 font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Summary</label>
                <textarea
                  rows={2}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-md border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Primary CTA Label</label>
                <input
                  type="text"
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-md border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">CTA Destination URL</label>
                <input
                  type="text"
                  value={ctaUrl}
                  onChange={(e) => setCtaUrl(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-md border border-slate-200 font-mono"
                />
              </div>
            </div>

            {/* Structured Page Sections */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">Content Sections</span>
                <PanelButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setSections((prev) => [...prev, { heading: '', body: '' }])}
                >
                  <Plus className="w-3 h-3" /> Add Section
                </PanelButton>
              </div>
              {sections.map((sec, idx) => (
                <div key={idx} className="p-3 rounded-md bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <input
                      type="text"
                      placeholder="Section Heading"
                      value={sec.heading || ''}
                      onChange={(e) =>
                        setSections((prev) => prev.map((s, i) => (i === idx ? { ...s, heading: e.target.value } : s)))
                      }
                      className="flex-1 px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setSections((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-rose-600 px-2"
                    >
                      Remove
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    placeholder="Section copy..."
                    value={sec.body || ''}
                    onChange={(e) =>
                      setSections((prev) => prev.map((s, i) => (i === idx ? { ...s, body: e.target.value } : s)))
                    }
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              {can('cms.edit') && (
                <PanelButton type="button" onClick={() => savePage.mutate()} disabled={savePage.isPending}>
                  <Save className="w-3.5 h-3.5" />
                  <span>{savePage.isPending ? 'Saving...' : 'Save Draft'}</span>
                </PanelButton>
              )}

              {selected.id > 0 && can('cms.publish') && (
                <div className="flex items-center gap-2">
                  <input
                    type="datetime-local"
                    value={scheduleAt}
                    onChange={(e) => setScheduleAt(e.target.value)}
                    className="px-2.5 py-1.5 rounded border border-slate-200 text-xs"
                  />
                  <PanelButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={!scheduleAt}
                    onClick={() => publishPage.mutate(scheduleAt)}
                  >
                    Schedule
                  </PanelButton>
                </div>
              )}
            </div>

            {selected.id > 0 && revisions.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                <span className="text-[11px] font-mono text-slate-500 block">Revisions ({revisions.length})</span>
                <div className="flex flex-wrap gap-2">
                  {revisions.slice(0, 5).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={async () => {
                        const restored = (await panelApi.post<PageRecord>(`/pages/${selected.id}/restore/`, { revision_id: r.id })).data;
                        selectPage(restored);
                        setFeedback(`Restored v${r.revision_number} into draft.`);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 text-[11px] hover:border-blue-300"
                    >
                      <RotateCcw className="w-3 h-3" /> v{r.revision_number}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </PanelCard>
        )}
      </div>
    </div>
  );
};


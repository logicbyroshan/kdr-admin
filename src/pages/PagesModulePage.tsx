import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Check, Eye, EyeOff, FileText, Plus, RotateCcw, Save, Shield, Trash2 } from 'lucide-react';
import { panelApi, PUBLIC_SITE_URL } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ShowcaseCollectionsPanel } from '../components/cms/SectionCommerceBlocks';
import { KDRConfirmDialog, KDRInput, KDRTextarea } from '../components/ui/FormControls';
import { AlertBanner, EmptyState, PageHeader, PanelButton, PanelCard, StatusBadge } from '../components/ui/Primitives';
import { BlogPage } from './BlogPage';
import { HomepagePage } from './HomepagePage';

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

type PagesHubTab = 'pages' | 'homepage' | 'blog' | 'showcase';

function slugifyTitle(val: string): string {
  return val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export const PagesModulePage: React.FC = () => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = (searchParams.get('tab') || 'pages') as PagesHubTab;
  const activeTab: PagesHubTab = ['pages', 'homepage', 'blog', 'showcase'].includes(rawTab)
    ? rawTab
    : 'pages';

  const setActiveTab = (tab: PagesHubTab) => {
    setSearchParams(tab === 'pages' ? {} : { tab }, { replace: true });
  };

  const [selected, setSelected] = useState<PageRecord | null>(null);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [summary, setSummary] = useState('');
  const [ctaLabel, setCtaLabel] = useState('');
  const [ctaUrl, setCtaUrl] = useState('');
  const [sections, setSections] = useState<PageSectionItem[]>([]);
  const [scheduleAt, setScheduleAt] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const { data: allPages = [] } = useQuery({
    queryKey: ['panel-pages'],
    queryFn: async () => (await panelApi.get<PageRecord[]>('/pages/')).data,
  });

  // Keep tool-* pages scoped cleanly under the Tools module
  const pages = useMemo(
    () => allPages.filter((p) => !p.slug.startsWith('tool-')),
    [allPages]
  );

  useEffect(() => {
    if (!selected && pages.length > 0) {
      const p = pages[0];
      setSelected(p);
      setTitle(p.title);
      setSlug(p.slug);
      setSlugTouched(true);
      setSummary(p.summary);
      setCtaLabel(p.cta_label || '');
      setCtaUrl(p.cta_url || '');
      setSections(p.draft_sections || []);
    }
  }, [pages, selected]);

  const { data: revisions = [] } = useQuery({
    queryKey: ['page-revisions', selected?.id],
    enabled: Boolean(selected?.id && activeTab === 'pages'),
    queryFn: async () =>
      (await panelApi.get<Array<{ id: number; revision_number: number; note: string; created_at: string }>>(`/pages/${selected!.id}/revisions/`)).data,
  });

  const selectPage = (p: PageRecord) => {
    setSelected(p);
    setTitle(p.title);
    setSlug(p.slug);
    setSlugTouched(true);
    setSummary(p.summary);
    setCtaLabel(p.cta_label || '');
    setCtaUrl(p.cta_url || '');
    setSections(p.draft_sections || []);
    setScheduleAt('');
    setFeedback(null);
    setPreviewUrl(null);
  };

  const startNewPage = (preset?: { title: string; slug: string; summary: string }) => {
    setSelected({
      id: 0,
      title: preset?.title || '',
      slug: preset?.slug || '',
      is_system_route: false,
      summary: preset?.summary || '',
      draft_sections: [{ heading: 'Overview', body: '' }],
      published_sections: [],
      cta_label: 'Contact Us',
      cta_url: '/#contact',
      status: 'draft',
      scheduled_publish_at: null,
      published_at: null,
    });
    setTitle(preset?.title || '');
    setSlug(preset?.slug || '');
    setSlugTouched(Boolean(preset?.slug));
    setSummary(preset?.summary || '');
    setCtaLabel('Contact Us');
    setCtaUrl('/#contact');
    setSections([{ heading: 'Overview', body: '' }]);
    setFeedback(null);
    setPreviewUrl(null);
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
      const e = err as { response?: { data?: unknown }; message?: string };
      setFeedback(`Save error: ${JSON.stringify(e.response?.data || e.message)}`);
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
      setFeedback(saved.status === 'scheduled' ? 'Page scheduled for publishing.' : `Published live at /pages/${saved.slug}`);
      qc.invalidateQueries({ queryKey: ['panel-pages'] });
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      setFeedback(`Publish error: ${JSON.stringify(e.response?.data || e.message)}`);
    },
  });

  const unpublishPage = useMutation({
    mutationFn: async () => (await panelApi.post<PageRecord>(`/pages/${selected!.id}/unpublish/`)).data,
    onSuccess: (saved) => {
      selectPage(saved);
      setFeedback('Page moved back to Draft.');
      qc.invalidateQueries({ queryKey: ['panel-pages'] });
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      setFeedback(`Unpublish error: ${e.response?.data ? JSON.stringify(e.response.data) : e.message}`);
    },
  });

  const deletePage = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/pages/${id}/`),
    onSuccess: () => {
      setConfirmDeleteId(null);
      setSelected(null);
      setFeedback('Page deleted.');
      qc.invalidateQueries({ queryKey: ['panel-pages'] });
    },
    onError: (err: unknown) => {
      setConfirmDeleteId(null);
      const e = err as { response?: { data?: unknown }; message?: string };
      setFeedback(`Delete blocked: ${JSON.stringify(e.response?.data || e.message)}`);
    },
  });

  const generatePreview = async () => {
    if (!selected || selected.id <= 0) return;
    try {
      const res = await panelApi.post<{ token: string }>(`/pages/${selected.id}/preview-token/`);
      setPreviewUrl(`${PUBLIC_SITE_URL}/pages/${selected.slug}?preview_token=${encodeURIComponent(res.data.token)}`);
    } catch (err: unknown) {
      const e = err as { response?: { data?: unknown }; message?: string };
      setFeedback(`Preview error: ${JSON.stringify(e.response?.data || e.message)}`);
    }
  };

  const hasAboutPage = pages.some((p) => p.slug === 'about');

  return (
    <div className="space-y-4">
      <PageHeader
        title="Pages"
        subtitle="Manage site pages (Home, About, Policy), Homepage section blocks, Blog articles, and showcase collections."
        actions={
          activeTab === 'pages' &&
          can('cms.edit') && (
            <div className="flex items-center gap-2">
              {!hasAboutPage && (
                <PanelButton
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    startNewPage({
                      title: 'About KDR Softwares',
                      slug: 'about',
                      summary: 'Engineering philosophy, mission, and team leadership.',
                    })
                  }
                >
                  <Plus className="w-3.5 h-3.5" /> Add About Page
                </PanelButton>
              )}
              <PanelButton type="button" size="sm" onClick={() => startNewPage()}>
                <Plus className="w-3.5 h-3.5" /> New Page
              </PanelButton>
            </div>
          )
        }
      />

      {/* Unified Pages Hub Switcher */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2.5 text-xs">
        {[
          { key: 'pages', label: `Site Pages (${pages.length})` },
          { key: 'homepage', label: 'Homepage Sections' },
          { key: 'blog', label: 'Blog & Articles' },
          { key: 'showcase', label: 'Portfolio, Stats & Clients' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveTab(t.key as PagesHubTab)}
            className={`h-8 px-3 rounded-md font-medium transition-colors ${
              activeTab === t.key
                ? 'bg-[#0062E3] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'homepage' && <HomepagePage embedded />}

      {activeTab === 'blog' && <BlogPage embedded />}

      {activeTab === 'showcase' && <ShowcaseCollectionsPanel />}

      {activeTab === 'pages' && (
        <div className="space-y-4">
          {feedback && <AlertBanner message={feedback} onDismiss={() => setFeedback(null)} />}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <PanelCard
              className={`${
                selected ? 'lg:col-span-4 xl:col-span-3' : 'lg:col-span-12'
              } divide-y divide-slate-100 overflow-hidden`}
            >
              {pages.length === 0 ? (
                <EmptyState
                  icon={<FileText className="w-4 h-4" />}
                  title="No pages configured"
                  description="Create a custom landing page to publish structured content."
                />
              ) : (
                pages.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => selectPage(p)}
                    className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 hover:bg-slate-50 transition-colors ${
                      selected?.id === p.id ? 'bg-blue-50/70 border-l-2 border-l-[#0062E3]' : ''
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
                ))
              )}
            </PanelCard>

            {selected && (
              <PanelCard className="lg:col-span-8 xl:col-span-9 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2 min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900 truncate">
                      {selected.id > 0 ? selected.title : 'Create Custom Page'}
                    </h3>
                    {selected.is_system_route && (
                      <span className="text-[10px] font-mono bg-blue-50 text-[#0062E3] px-2 py-0.5 rounded border border-blue-200 shrink-0">
                        Protected Route
                      </span>
                    )}
                  </div>

                  {selected.id > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      {selected.slug === 'home' && (
                        <PanelButton
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setActiveTab('homepage')}
                        >
                          Edit Homepage Blocks
                        </PanelButton>
                      )}
                      {selected.slug === 'blog' && (
                        <PanelButton
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setActiveTab('blog')}
                        >
                          Open Blog Articles
                        </PanelButton>
                      )}
                      <PanelButton type="button" variant="secondary" size="sm" onClick={generatePreview}>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Preview</span>
                      </PanelButton>
                      {can('cms.publish') && (
                        <PanelButton
                          type="button"
                          size="sm"
                          loading={publishPage.isPending}
                          onClick={() => publishPage.mutate(undefined)}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Publish</span>
                        </PanelButton>
                      )}
                      {can('cms.publish') && !selected.is_system_route && selected.status === 'published' && (
                        <PanelButton
                          type="button"
                          variant="secondary"
                          size="sm"
                          loading={unpublishPage.isPending}
                          onClick={() => unpublishPage.mutate()}
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Unpublish</span>
                        </PanelButton>
                      )}
                      {can('cms.delete') && !selected.is_system_route && (
                        <PanelButton
                          type="button"
                          variant="danger"
                          size="sm"
                          aria-label="Delete page"
                          onClick={() => setConfirmDeleteId(selected.id)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </PanelButton>
                      )}
                    </div>
                  )}
                </div>

                {previewUrl && (
                  <div className="p-2.5 rounded-md bg-amber-50 border border-amber-200 text-xs flex justify-between gap-2">
                    <span>Draft preview link generated:</span>
                    <a href={previewUrl} target="_blank" rel="noreferrer" className="text-[#0062E3] font-medium hover:underline">
                      Open Preview
                    </a>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <KDRInput
                    label="Page Title"
                    required
                    value={title}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTitle(val);
                      if (selected.id === 0 && !slugTouched) {
                        setSlug(slugifyTitle(val));
                      }
                    }}
                  />
                  <KDRInput
                    label="Slug"
                    required
                    disabled={selected.is_system_route}
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(e.target.value);
                    }}
                    className="font-mono"
                  />
                  <div className="sm:col-span-2">
                    <KDRTextarea
                      label="Summary"
                      rows={2}
                      value={summary}
                      onChange={(e) => setSummary(e.target.value)}
                    />
                  </div>
                  <KDRInput label="Primary CTA Label" value={ctaLabel} onChange={(e) => setCtaLabel(e.target.value)} />
                  <KDRInput
                    label="CTA Destination URL"
                    value={ctaUrl}
                    onChange={(e) => setCtaUrl(e.target.value)}
                    className="font-mono"
                  />
                </div>

                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800">Content Sections ({sections.length})</span>
                    <PanelButton
                      type="button"
                      variant="secondary"
                      size="xs"
                      onClick={() => setSections((prev) => [...prev, { heading: '', body: '' }])}
                    >
                      <Plus className="w-3 h-3" /> Add Section
                    </PanelButton>
                  </div>
                  {sections.map((sec, idx) => (
                    <div key={idx} className="p-3 rounded-md bg-slate-50 border border-slate-200 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          placeholder="Section Heading"
                          value={sec.heading || ''}
                          onChange={(e) =>
                            setSections((prev) => prev.map((s, i) => (i === idx ? { ...s, heading: e.target.value } : s)))
                          }
                          className="flex-1 h-8 px-2.5 rounded border border-slate-200 bg-white text-xs"
                        />
                        <PanelButton
                          type="button"
                          variant="ghost"
                          size="xs"
                          className="text-rose-600 hover:bg-rose-50"
                          onClick={() => setSections((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          Remove
                        </PanelButton>
                      </div>
                      <textarea
                        rows={3}
                        placeholder="Section body content..."
                        value={sec.body || ''}
                        onChange={(e) =>
                          setSections((prev) => prev.map((s, i) => (i === idx ? { ...s, body: e.target.value } : s)))
                        }
                        className="w-full px-2.5 py-2 rounded border border-slate-200 bg-white text-xs"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  {can('cms.edit') && (
                    <PanelButton
                      type="button"
                      size="sm"
                      loading={savePage.isPending}
                      onClick={() => savePage.mutate()}
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Draft</span>
                    </PanelButton>
                  )}

                  {selected.id > 0 && can('cms.publish') && (
                    <div className="flex items-center gap-2">
                      <input
                        type="datetime-local"
                        value={scheduleAt}
                        onChange={(e) => setScheduleAt(e.target.value)}
                        className="h-8 px-2.5 rounded-md border border-slate-200 text-xs bg-white"
                      />
                      <PanelButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={!scheduleAt || publishPage.isPending}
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
                      {revisions.slice(0, 6).map((r) => (
                        <PanelButton
                          key={r.id}
                          type="button"
                          variant="secondary"
                          size="xs"
                          onClick={async () => {
                            try {
                              const restored = (
                                await panelApi.post<PageRecord>(`/pages/${selected.id}/restore/`, { revision_id: r.id })
                              ).data;
                              selectPage(restored);
                              setFeedback(`Restored v${r.revision_number} into draft.`);
                            } catch (err: unknown) {
                              const e = err as { response?: { data?: unknown }; message?: string };
                              setFeedback(`Restore error: ${JSON.stringify(e.response?.data || e.message)}`);
                            }
                          }}
                        >
                          <RotateCcw className="w-3 h-3" /> v{r.revision_number}
                        </PanelButton>
                      ))}
                    </div>
                  </div>
                )}
              </PanelCard>
            )}
          </div>

          <KDRConfirmDialog
            isOpen={confirmDeleteId !== null}
            title="Delete Custom Page"
            message={`Permanently delete "${selected?.title}"? Protected system routes cannot be deleted.`}
            confirmLabel="Delete Page"
            danger
            loading={deletePage.isPending}
            onCancel={() => setConfirmDeleteId(null)}
            onConfirm={() => confirmDeleteId !== null && deletePage.mutate(confirmDeleteId)}
          />
        </div>
      )}
    </div>
  );
};

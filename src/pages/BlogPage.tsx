import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bold, Check, Eye, EyeOff, Heading2, Link2, List, Plus, RotateCcw, Save } from 'lucide-react';
import { panelApi, PUBLIC_SITE_URL } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PanelButton, PanelCard, StatusBadge } from '../components/ui/Primitives';

interface BlogArticleItem {
  id: number;
  title: string;
  slug: string;
  category: number | null;
  category_name: string;
  tags_csv: string;
  author_name: string;
  read_time: string;
  excerpt: string;
  draft_html: string;
  related_product_slug: string;
  seo_title: string;
  seo_description: string;
  keywords: string;
  og_image_url: string;
  status: string;
  published_at: string | null;
}

export const BlogPage: React.FC = () => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [selected, setSelected] = useState<BlogArticleItem | null>(null);
  const [form, setForm] = useState<Partial<BlogArticleItem>>({});
  const [scheduleAt, setScheduleAt] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data: articles = [] } = useQuery({
    queryKey: ['panel-blog-articles'],
    queryFn: async () => (await panelApi.get<BlogArticleItem[]>('/blog-articles/')).data,
  });

  useEffect(() => {
    if (!selected && articles.length > 0) {
      setSelected(articles[0]);
      setForm(articles[0]);
    }
  }, [articles, selected]);

  const { data: categories = [] } = useQuery({
    queryKey: ['panel-blog-categories'],
    queryFn: async () => (await panelApi.get<Array<{ id: number; name: string }>>('/blog-categories/')).data,
  });

  const { data: revisions = [] } = useQuery({
    queryKey: ['blog-revisions', selected?.id],
    enabled: Boolean(selected?.id),
    queryFn: async () =>
      (await panelApi.get<Array<{ id: number; revision_number: number }>>(`/blog-articles/${selected!.id}/revisions/`)).data,
  });

  const selectArticle = (a: BlogArticleItem) => {
    setSelected(a);
    setForm(a);
    setPreviewUrl(null);
    setFeedback(null);
  };

  const insertTag = (snippet: string) => {
    const el = editorRef.current;
    const current = form.draft_html || '';
    if (!el) {
      setForm((f) => ({ ...f, draft_html: current + snippet }));
      return;
    }
    const start = el.selectionStart || 0;
    const end = el.selectionEnd || 0;
    const updated = current.slice(0, start) + snippet + current.slice(end);
    setForm((f) => ({ ...f, draft_html: updated }));
  };

  const saveArticle = useMutation({
    mutationFn: async () => {
      if (selected && selected.id > 0) {
        return (await panelApi.patch<BlogArticleItem>(`/blog-articles/${selected.id}/`, form)).data;
      }
      return (await panelApi.post<BlogArticleItem>('/blog-articles/', form)).data;
    },
    onSuccess: (saved) => {
      selectArticle(saved);
      setFeedback('Draft sanitized & saved cleanly.');
      qc.invalidateQueries({ queryKey: ['panel-blog-articles'] });
    },
  });

  const publishArticle = useMutation({
    mutationFn: async (scheduled?: string) =>
      (
        await panelApi.post<BlogArticleItem>(
          `/blog-articles/${selected!.id}/publish/`,
          scheduled ? { scheduled_publish_at: new Date(scheduled).toISOString() } : {}
        )
      ).data,
    onSuccess: (saved) => {
      selectArticle(saved);
      setFeedback(saved.status === 'scheduled' ? 'Article scheduled.' : 'Published to /blog/' + saved.slug);
      qc.invalidateQueries({ queryKey: ['panel-blog-articles'] });
    },
  });

  const unpublishArticle = useMutation({
    mutationFn: async () => (await panelApi.post<BlogArticleItem>(`/blog-articles/${selected!.id}/unpublish/`)).data,
    onSuccess: (saved) => {
      selectArticle(saved);
      setFeedback('Moved back to Draft.');
      qc.invalidateQueries({ queryKey: ['panel-blog-articles'] });
    },
  });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Blog &amp; Implementation Guides</h2>
          <p className="text-xs text-slate-500">
            Author articles with HTML sanitization, internal links, SEO previews, scheduling, and revision rollback.
          </p>
        </div>
        {can('blog.edit') && (
          <PanelButton
            type="button"
            size="sm"
            onClick={() => {
              const blank = {
                id: 0,
                title: '',
                slug: '',
                author_name: 'KDR Softwares Engineering Team',
                read_time: '5 min read',
                excerpt: '',
                draft_html: '<h2>Overview</h2><p>Write guide details here.</p>',
                tags_csv: '',
                related_product_slug: 'cardflow',
                seo_title: '',
                seo_description: '',
                keywords: '',
                og_image_url: 'https://kdrsoftwares.in/og-image.png',
                status: 'draft',
              } as BlogArticleItem;
              selectArticle(blank);
            }}
          >
            <Plus className="w-3.5 h-3.5" /> New Article
          </PanelButton>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <PanelCard className="lg:col-span-4 divide-y divide-slate-100">
          {articles.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => selectArticle(a)}
              className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 hover:bg-slate-50 ${
                selected?.id === a.id ? 'bg-blue-50/70' : ''
              }`}
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-900 truncate">{a.title}</p>
                <span className="font-mono text-[11px] text-slate-400">/{a.slug}</span>
              </div>
              <StatusBadge status={a.status} />
            </button>
          ))}
        </PanelCard>

        {selected && (
          <PanelCard className="lg:col-span-8 p-5 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <h3 className="text-sm font-semibold text-slate-900">
                {selected.id > 0 ? selected.title : 'Draft New Article'}
              </h3>
              {selected.id > 0 && (
                <div className="flex items-center gap-2">
                  <PanelButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      const res = await panelApi.post<{ token: string }>(`/blog-articles/${selected.id}/preview-token/`);
                      setPreviewUrl(`${PUBLIC_SITE_URL}/blog/${selected.slug}?preview_token=${encodeURIComponent(res.data.token)}`);
                    }}
                  >
                    <Eye className="w-3.5 h-3.5" /> Preview
                  </PanelButton>
                  {can('cms.publish') && (
                    <PanelButton type="button" size="sm" onClick={() => publishArticle.mutate(undefined)}>
                      <Check className="w-3.5 h-3.5" /> Publish
                    </PanelButton>
                  )}
                  {can('cms.publish') && selected.status === 'published' && (
                    <PanelButton type="button" variant="secondary" size="sm" onClick={() => unpublishArticle.mutate()}>
                      <EyeOff className="w-3.5 h-3.5" /> Unpublish
                    </PanelButton>
                  )}
                </div>
              )}
            </div>

            {feedback && <div className="p-2.5 rounded bg-blue-50 border border-blue-200">{feedback}</div>}
            {previewUrl && (
              <div className="p-2.5 rounded bg-amber-50 border border-amber-200 flex justify-between">
                <span>Draft Preview Link:</span>
                <a href={previewUrl} target="_blank" rel="noreferrer" className="text-[#0062E3] font-medium hover:underline">
                  Open Article Preview ↗
                </a>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Title</label>
                <input
                  value={form.title || ''}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded-md border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Slug</label>
                <input
                  value={form.slug || ''}
                  onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded-md border border-slate-200 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Category</label>
                <select
                  value={form.category || ''}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value ? Number(e.target.value) : null }))}
                  className="w-full px-3 py-1.5 rounded-md border border-slate-200 bg-white"
                >
                  <option value="">Uncategorized</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Excerpt</label>
                <textarea
                  rows={2}
                  value={form.excerpt || ''}
                  onChange={(e) => setForm((f) => ({ ...f, excerpt: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded-md border border-slate-200"
                />
              </div>
            </div>

            {/* Structured HTML Formatting Toolbar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="font-medium text-slate-700">Article Content (Sanitized HTML)</label>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => insertTag('<h2>Section Heading</h2>')} className="p-1.5 rounded border border-slate-200 hover:bg-slate-100" title="Heading 2">
                    <Heading2 className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => insertTag('<strong>Bold</strong>')} className="p-1.5 rounded border border-slate-200 hover:bg-slate-100" title="Bold">
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => insertTag('<ul><li>Point one</li><li>Point two</li></ul>')} className="p-1.5 rounded border border-slate-200 hover:bg-slate-100" title="Bullet List">
                    <List className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => insertTag('<a href="/products/cardflow">Explore CardFlow</a>')} className="p-1.5 rounded border border-slate-200 hover:bg-slate-100" title="Internal Link">
                    <Link2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <textarea
                ref={editorRef}
                rows={8}
                value={form.draft_html || ''}
                onChange={(e) => setForm((f) => ({ ...f, draft_html: e.target.value }))}
                className="w-full px-3 py-2 rounded-md border border-slate-200 font-mono text-[11px] bg-slate-50"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              {can('blog.edit') && (
                <PanelButton type="button" onClick={() => saveArticle.mutate()} disabled={saveArticle.isPending}>
                  <Save className="w-3.5 h-3.5" /> {saveArticle.isPending ? 'Saving...' : 'Save Draft'}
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
                    onClick={() => publishArticle.mutate(scheduleAt)}
                  >
                    Schedule
                  </PanelButton>
                </div>
              )}
            </div>

            {selected.id > 0 && revisions.length > 0 && (
              <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
                {revisions.slice(0, 5).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={async () => {
                      const restored = (await panelApi.post<BlogArticleItem>(`/blog-articles/${selected.id}/restore/`, { revision_id: r.id })).data;
                      selectArticle(restored);
                      setFeedback(`Restored v${r.revision_number} into draft.`);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 text-[11px]"
                  >
                    <RotateCcw className="w-3 h-3" /> Restore v{r.revision_number}
                  </button>
                ))}
              </div>
            )}
          </PanelCard>
        )}
      </div>
    </div>
  );
};


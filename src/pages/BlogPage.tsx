import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bold, BookOpen, Check, Eye, EyeOff, Heading2, Link2, List, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { panelApi, PUBLIC_SITE_URL } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { KDRDateTimePicker } from '../components/ui/CalendarSystem';
import { KDRConfirmDialog, KDRInput, KDRSelect, KDRTextarea } from '../components/ui/FormControls';
import { AlertBanner, EmptyState, PageHeader, PanelButton, PanelCard, StatusBadge } from '../components/ui/Primitives';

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
  featured_image_url?: string;
  og_image_url: string;
  status: string;
  published_at: string | null;
}

const slugify = (val: string) =>
  val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const extractError = (err: unknown, fallback: string) => {
  const e = err as { response?: { data?: unknown }; message?: string };
  return `${fallback}: ${JSON.stringify(e.response?.data || e.message)}`;
};

export const BlogPage: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [selected, setSelected] = useState<BlogArticleItem | null>(null);
  const [form, setForm] = useState<Partial<BlogArticleItem>>({});
  const [slugLocked, setSlugLocked] = useState(false);
  const [scheduleAt, setScheduleAt] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const { data: articles = [], isLoading } = useQuery({
    queryKey: ['panel-blog-articles'],
    queryFn: async () => (await panelApi.get<BlogArticleItem[]>('/blog-articles/')).data,
  });

  useEffect(() => {
    if (!selected && articles.length > 0) {
      setSelected(articles[0]);
      setForm(articles[0]);
      setSlugLocked(true);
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

  const selectArticle = (a: BlogArticleItem, isNew = false) => {
    setSelected(a);
    setForm(a);
    setSlugLocked(!isNew);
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
      setFeedback('Draft sanitized and saved.');
      qc.invalidateQueries({ queryKey: ['panel-blog-articles'] });
    },
    onError: (err: unknown) => setFeedback(extractError(err, 'Save error')),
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
    onError: (err: unknown) => setFeedback(extractError(err, 'Publish error')),
  });

  const unpublishArticle = useMutation({
    mutationFn: async () => (await panelApi.post<BlogArticleItem>(`/blog-articles/${selected!.id}/unpublish/`)).data,
    onSuccess: (saved) => {
      selectArticle(saved);
      setFeedback('Moved back to Draft.');
      qc.invalidateQueries({ queryKey: ['panel-blog-articles'] });
    },
    onError: (err: unknown) => setFeedback(extractError(err, 'Unpublish error')),
  });

  const deleteArticle = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/blog-articles/${id}/`),
    onSuccess: () => {
      setSelected(null);
      setForm({});
      setPreviewUrl(null);
      setConfirmDeleteOpen(false);
      setFeedback('Article deleted.');
      qc.invalidateQueries({ queryKey: ['panel-blog-articles'] });
    },
    onError: (err: unknown) => {
      setConfirmDeleteOpen(false);
      setFeedback(extractError(err, 'Delete error'));
    },
  });

  const handlePreview = async () => {
    if (!selected) return;
    try {
      const res = await panelApi.post<{ token: string }>(`/blog-articles/${selected.id}/preview-token/`);
      setPreviewUrl(`${PUBLIC_SITE_URL}/blog/${selected.slug}?preview_token=${encodeURIComponent(res.data.token)}`);
    } catch (err) {
      setFeedback(extractError(err, 'Preview error'));
    }
  };

  const handleRestore = async (revId: number, revNum: number) => {
    if (!selected) return;
    try {
      const restored = (
        await panelApi.post<BlogArticleItem>(`/blog-articles/${selected.id}/restore/`, { revision_id: revId })
      ).data;
      selectArticle(restored);
      setFeedback(`Restored v${revNum} into draft.`);
    } catch (err) {
      setFeedback(extractError(err, 'Restore error'));
    }
  };

  return (
    <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden flex flex-col gap-4">
      {!embedded ? (
        <PageHeader
          title="Blog & Articles"
          actions={
            can('blog.edit') && (
              <PanelButton
                type="button"
                size="sm"
                onClick={() =>
                  selectArticle(
                    {
                      id: 0,
                      title: '',
                      slug: '',
                      category: null,
                      category_name: '',
                      author_name: 'KDR Softwares Engineering Team',
                      read_time: '5 min read',
                      excerpt: '',
                      draft_html: '<h2>Overview</h2><p>Write guide details here.</p>',
                      tags_csv: '',
                      related_product_slug: 'officeflow',
                      seo_title: '',
                      seo_description: '',
                      keywords: '',
                      featured_image_url: '',
                      og_image_url: 'https://kdrsoftwares.in/og-image.png',
                      status: 'draft',
                      published_at: null,
                    },
                    true
                  )
                }
              >
                <Plus className="w-3.5 h-3.5" /> New Article
              </PanelButton>
            )
          }
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600">
            Author blog guides &amp; resources ({articles.length} articles)
          </span>
          {can('blog.edit') && (
            <PanelButton
              type="button"
              size="sm"
              onClick={() =>
                selectArticle(
                  {
                    id: 0,
                    title: '',
                    slug: '',
                    category: null,
                    category_name: '',
                    author_name: 'KDR Softwares Engineering Team',
                    read_time: '5 min read',
                    excerpt: '',
                    draft_html: '<h2>Overview</h2><p>Write guide details here.</p>',
                    tags_csv: '',
                    related_product_slug: 'officeflow',
                    seo_title: '',
                    seo_description: '',
                    keywords: '',
                    featured_image_url: '',
                    og_image_url: 'https://kdrsoftwares.in/og-image.png',
                    status: 'draft',
                    published_at: null,
                  },
                  true
                )
              }
            >
              <Plus className="w-3.5 h-3.5" /> New Article
            </PanelButton>
          )}
        </div>
      )}

      {feedback && <AlertBanner message={feedback} onDismiss={() => setFeedback(null)} />}

      <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] gap-5 items-stretch">
        <PanelCard className="lg:col-span-4 xl:col-span-3 lg:h-full lg:min-h-0 flex flex-col overflow-hidden">
          <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-100 shrink-0">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Articles ({articles.length})
            </span>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100">
            {isLoading ? (
              <div className="p-4 space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-11 bg-slate-100 rounded animate-pulse" />
                ))}
              </div>
            ) : articles.length === 0 ? (
              <EmptyState
                icon={<BookOpen className="w-5 h-5" />}
                title="No articles yet"
                description="Draft your first implementation guide or technical blog post."
              />
            ) : (
              articles.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => selectArticle(a)}
                  className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 transition-colors hover:bg-slate-50 ${
                    selected?.id === a.id ? 'bg-blue-50/70 border-l-2 border-l-[#0062E3]' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">{a.title}</p>
                    <span className="font-mono text-[11px] text-slate-400">/{a.slug}</span>
                  </div>
                  <StatusBadge status={a.status} />
                </button>
              ))
            )}
          </div>
        </PanelCard>

        {selected && (
          <PanelCard className="lg:col-span-8 xl:col-span-9 lg:h-full lg:min-h-0 lg:overflow-y-auto p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5 min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 truncate">
                  {selected.id > 0 ? selected.title : 'Draft New Article'}
                </h3>
                {selected.id > 0 && <StatusBadge status={selected.status} />}
              </div>
              {selected.id > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <PanelButton type="button" variant="outline" size="sm" onClick={handlePreview}>
                    <Eye className="w-3.5 h-3.5" /> Preview
                  </PanelButton>
                  {can('cms.publish') && (
                    <PanelButton
                      type="button"
                      size="sm"
                      loading={publishArticle.isPending}
                      onClick={() => publishArticle.mutate(undefined)}
                    >
                      <Check className="w-3.5 h-3.5" /> Publish
                    </PanelButton>
                  )}
                  {can('cms.publish') && selected.status === 'published' && (
                    <PanelButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={unpublishArticle.isPending}
                      onClick={() => unpublishArticle.mutate()}
                    >
                      <EyeOff className="w-3.5 h-3.5" /> Unpublish
                    </PanelButton>
                  )}
                  {can('cms.delete') && (
                    <PanelButton
                      type="button"
                      variant="danger"
                      size="sm"
                      loading={deleteArticle.isPending}
                      onClick={() => setConfirmDeleteOpen(true)}
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </PanelButton>
                  )}
                </div>
              )}
            </div>

            {previewUrl && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-amber-900">Draft Preview Link Generated</span>
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#0062E3] font-semibold hover:underline"
                >
                  Open Article Preview ↗
                </a>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <KDRInput
                  label="Title"
                  required
                  value={form.title || ''}
                  onChange={(e) => {
                    const title = e.target.value;
                    setForm((f) => ({ ...f, title, ...(slugLocked ? {} : { slug: slugify(title) }) }));
                  }}
                />
              </div>
              <KDRInput
                label="Slug"
                required
                className="font-mono"
                value={form.slug || ''}
                onChange={(e) => {
                  setSlugLocked(true);
                  setForm((f) => ({ ...f, slug: e.target.value }));
                }}
              />
              <KDRSelect
                label="Category"
                value={form.category || ''}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value ? Number(e.target.value) : null }))}
              >
                <option value="">Uncategorized</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </KDRSelect>
              <div className="sm:col-span-2">
                <KDRTextarea
                  label="Excerpt"
                  rows={2}
                  value={form.excerpt || ''}
                  onChange={(e) => setForm((f) => ({ ...f, excerpt: e.target.value }))}
                />
              </div>
              <KDRInput
                label="Author Name"
                value={form.author_name || ''}
                onChange={(e) => setForm((f) => ({ ...f, author_name: e.target.value }))}
              />
              <KDRInput
                label="Read Time"
                value={form.read_time || ''}
                onChange={(e) => setForm((f) => ({ ...f, read_time: e.target.value }))}
                placeholder="5 min read"
              />
              <KDRInput
                label="Tags (comma-separated)"
                className="font-mono"
                value={form.tags_csv || ''}
                onChange={(e) => setForm((f) => ({ ...f, tags_csv: e.target.value }))}
                placeholder="id-card, coreldraw, automation"
              />
              <KDRInput
                label="Featured Image URL"
                className="font-mono"
                value={form.featured_image_url || ''}
                onChange={(e) => setForm((f) => ({ ...f, featured_image_url: e.target.value }))}
                placeholder="https://kdrsoftwares.in/og-image.png"
              />
              <KDRInput
                label="OG Image URL"
                className="font-mono"
                value={form.og_image_url || ''}
                onChange={(e) => setForm((f) => ({ ...f, og_image_url: e.target.value }))}
                placeholder="https://kdrsoftwares.in/og-officeflow.png"
              />
              <KDRSelect
                label="Related Product / Service / Tool"
                value={form.related_product_slug || ''}
                onChange={(e) => setForm((f) => ({ ...f, related_product_slug: e.target.value }))}
              >
                <option value="">General / None</option>
                <optgroup label="Products">
                  <option value="officeflow">OfficeFlow</option>
                  <option value="formflow">FormFlow</option>
                  <option value="printflow">PrintFlow</option>
                  <option value="eazeflow">EazeFlow</option>
                </optgroup>
                <optgroup label="Services">
                  <option value="web-development">Web Development</option>
                  <option value="app-development">App Development</option>
                  <option value="custom-software">Software Development</option>
                  <option value="business-solutions">Business Automation</option>
                </optgroup>
                <optgroup label="Tools">
                  <option value="corelmate">CorelMate</option>
                  <option value="pdfsmate">PDFsMate</option>
                  <option value="taskmate">TaskMate</option>
                  <option value="foldermate">FolderMate</option>
                </optgroup>
              </KDRSelect>
              <KDRInput
                label="SEO Title"
                value={form.seo_title || ''}
                onChange={(e) => setForm((f) => ({ ...f, seo_title: e.target.value }))}
              />
              <KDRInput
                label="SEO Keywords"
                className="font-mono"
                value={form.keywords || ''}
                onChange={(e) => setForm((f) => ({ ...f, keywords: e.target.value }))}
              />
              <div className="sm:col-span-2">
                <KDRTextarea
                  label="SEO Description"
                  rows={2}
                  value={form.seo_description || ''}
                  onChange={(e) => setForm((f) => ({ ...f, seo_description: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="article-html" className="text-xs font-semibold text-slate-700">Article Content (Sanitized HTML)</label>
                <div className="flex items-center gap-1">
                  <PanelButton
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => insertTag('<h2>Section Heading</h2>')}
                    title="Heading 2"
                    aria-label="Insert heading"
                  >
                    <Heading2 className="w-3.5 h-3.5" />
                  </PanelButton>
                  <PanelButton
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => insertTag('<strong>Bold</strong>')}
                    title="Bold"
                    aria-label="Insert bold"
                  >
                    <Bold className="w-3.5 h-3.5" />
                  </PanelButton>
                  <PanelButton
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => insertTag('<ul><li>Point one</li><li>Point two</li></ul>')}
                    title="Bullet List"
                    aria-label="Insert list"
                  >
                    <List className="w-3.5 h-3.5" />
                  </PanelButton>
                  <PanelButton
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => insertTag('<a href="/products/officeflow">Explore OfficeFlow</a>')}
                    title="Internal Link"
                    aria-label="Insert internal link"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                  </PanelButton>
                </div>
              </div>
              <textarea
                id="article-html"
                ref={editorRef}
                rows={9}
                value={form.draft_html || ''}
                onChange={(e) => setForm((f) => ({ ...f, draft_html: e.target.value }))}
                className="w-full px-3 py-2 rounded-md border border-slate-200 font-mono text-xs bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0062E3]/20 focus:border-[#0062E3]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
              {can('blog.edit') && (
                <PanelButton
                  type="button"
                  onClick={() => saveArticle.mutate()}
                  loading={saveArticle.isPending}
                  disabled={!form.title?.trim() || !form.slug?.trim()}
                >
                  <Save className="w-3.5 h-3.5" /> {saveArticle.isPending ? 'Saving...' : 'Save Draft'}
                </PanelButton>
              )}

              {selected.id > 0 && can('cms.publish') && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="w-56">
                    <KDRDateTimePicker
                      value={scheduleAt}
                      onChange={(val) => setScheduleAt(val)}
                      disablePast
                    />
                  </div>
                  <PanelButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={!scheduleAt}
                    loading={publishArticle.isPending}
                    onClick={() => scheduleAt && publishArticle.mutate(scheduleAt)}
                  >
                    Schedule
                  </PanelButton>
                </div>
              )}
            </div>

            {selected.id > 0 && revisions.length > 0 && (
              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-medium text-slate-500">Revisions:</span>
                {revisions.slice(0, 5).map((r) => (
                  <PanelButton
                    key={r.id}
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => handleRestore(r.id, r.revision_number)}
                  >
                    <RotateCcw className="w-3 h-3" /> Restore v{r.revision_number}
                  </PanelButton>
                ))}
              </div>
            )}
          </PanelCard>
        )}
      </div>

      <KDRConfirmDialog
        isOpen={confirmDeleteOpen}
        title="Delete article"
        message={`Are you sure you want to permanently delete "${selected?.title}"?`}
        confirmLabel="Delete Article"
        danger
        loading={deleteArticle.isPending}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          if (selected) deleteArticle.mutate(selected.id);
        }}
      />
    </div>
  );
};

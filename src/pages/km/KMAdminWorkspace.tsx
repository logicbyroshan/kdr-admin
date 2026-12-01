import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Archive,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Cpu,
  Database,
  Edit,
  Eye,
  FileText,
  Globe,
  HelpCircle,
  LayoutTemplate,
  MessageSquareWarning,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  Sparkles,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import { panelApi } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { PanelButton, PanelCard, StatusBadge } from '../../components/ui/Primitives';
import { KMEditor } from './KMEditor';
import { KMReader } from './KMReader';
import {
  KMConflictsTab,
  KMQABankTab,
  KMTemplatesTab,
} from './KMIntelligenceTabs';
import {
  KMFAQsAndUseCasesTab,
  KMFeaturesTab,
  KMPlaybooksTab,
  KMPricingTab,
} from './KMMarketingTabs';
import type {
  KMAIConfig,
  KMArticle,
  KMCollection,
  KMDashboardData,
  KMDocument,
  KMEvaluationReport,
  KMUnansweredQuery,
} from './types';

interface KMAdminWorkspaceProps {
  initialSection?: 'overview' | 'ai-settings' | 'browse';
  onReturnToAssistant: () => void;
}

const PRODUCT_GROUPS = [
  { key: 'all', label: 'All Products' },
  { key: 'corporate', label: 'Company & Ops' },
  { key: 'cardflow', label: 'CardFlow' },
  { key: 'vidyaflow', label: 'VidyaFlow' },
  { key: 'printflow', label: 'PrintFlow' },
  { key: 'eazeflow', label: 'EazeFlow' },
  { key: 'web_services', label: 'Web Services' },
  { key: 'infrastructure', label: 'General & Technical' },
];

export const KMAdminWorkspace: React.FC<KMAdminWorkspaceProps> = ({
  initialSection = 'overview',
  onReturnToAssistant,
}) => {
  const { can } = useAuth();
  const qc = useQueryClient();

  const [section, setSection] = useState<
    | 'overview'
    | 'articles'
    | 'qa-bank'
    | 'templates'
    | 'conflicts'
    | 'upload'
    | 'pricing'
    | 'features'
    | 'playbooks'
    | 'faqs'
    | 'gaps'
    | 'ai-settings'
  >(initialSection === 'ai-settings' ? 'ai-settings' : 'overview');

  const [selectedProduct, setSelectedProduct] = useState<string>('all');
  const [selectedArticleSlug, setSelectedArticleSlug] = useState<string | null>(null);
  const [editingArticle, setEditingArticle] = useState<KMArticle | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [prefillDraft, setPrefillDraft] = useState<Partial<KMArticle> | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  // Document Upload & Review state
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadProduct, setUploadProduct] = useState('cardflow');
  const [uploadRecordType, setUploadRecordType] = useState('tech_doc');
  const [extractedPreview, setExtractedPreview] = useState('');
  const [extractWarnings, setExtractWarnings] = useState<string[]>([]);
  const [pendingUploadDocId, setPendingUploadDocId] = useState<number | null>(null);
  const [ingestUrlInput, setIngestUrlInput] = useState('');
  const [evalReport, setEvalReport] = useState<KMEvaluationReport | null>(null);

  // AI Config form state
  const [aiForm, setAiForm] = useState<Partial<KMAIConfig>>({});
  const [newApiKey, setNewApiKey] = useState('');

  useEffect(() => {
    if (initialSection === 'ai-settings') setSection('ai-settings');
  }, [initialSection]);

  const { data: dashboard } = useQuery<KMDashboardData>({
    queryKey: ['km-dashboard'],
    queryFn: async () => (await panelApi.get<KMDashboardData>('/km/dashboard/')).data,
  });

  const { data: collections = [] } = useQuery<KMCollection[]>({
    queryKey: ['km-collections'],
    queryFn: async () => (await panelApi.get<KMCollection[]>('/km/collections/')).data,
  });

  const { data: articles = [] } = useQuery<KMArticle[]>({
    queryKey: ['km-articles'],
    queryFn: async () => (await panelApi.get<KMArticle[]>('/km/articles/')).data,
  });

  const { data: documents = [] } = useQuery<KMDocument[]>({
    queryKey: ['km-documents'],
    queryFn: async () => (await panelApi.get<KMDocument[]>('/km/documents/')).data,
  });

  const { data: gaps = [] } = useQuery<KMUnansweredQuery[]>({
    queryKey: ['km-gaps'],
    queryFn: async () => (await panelApi.get<KMUnansweredQuery[]>('/km/gaps/')).data,
  });

  const { data: aiConfig } = useQuery<KMAIConfig>({
    queryKey: ['km-ai-config'],
    queryFn: async () => (await panelApi.get<KMAIConfig>('/km/ai-config/')).data,
  });

  useEffect(() => {
    if (aiConfig) setAiForm(aiConfig);
  }, [aiConfig]);

  const { data: activeArticle, refetch: refetchActiveArticle } = useQuery<KMArticle | null>({
    queryKey: ['km-article-detail', selectedArticleSlug],
    enabled: Boolean(selectedArticleSlug && articles.length > 0),
    queryFn: async () => {
      const match = articles.find((a) => a.slug === selectedArticleSlug);
      if (!match) return null;
      return (await panelApi.get<KMArticle>(`/km/articles/${match.id}/`)).data;
    },
  });

  const reindexMutation = useMutation({
    mutationFn: async () => (await panelApi.post('/km/reindex/')).data,
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['km-dashboard'] });
      qc.invalidateQueries({ queryKey: ['km-ai-config'] });
      setBannerMsg(`Knowledge Base re-indexed cleanly: ${res.chunks_indexed} searchable chunks active.`);
    },
  });

  const saveArticleMutation = useMutation({
    mutationFn: async ({
      id,
      payload,
      andPublish,
    }: {
      id?: number;
      payload: Partial<KMArticle>;
      andPublish?: boolean;
    }) => {
      const saved = id
        ? (await panelApi.patch<KMArticle>(`/km/articles/${id}/`, payload)).data
        : (await panelApi.post<KMArticle>('/km/articles/', payload)).data;
      if (andPublish) {
        await panelApi.post(`/km/articles/${saved.id}/publish/`);
      }
      return saved;
    },
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ['km-articles'] });
      qc.invalidateQueries({ queryKey: ['km-dashboard'] });
      setIsCreatingNew(false);
      setEditingArticle(null);
      setPrefillDraft(null);
      setSelectedArticleSlug(saved.slug);
      setBannerMsg(`Saved "${saved.title}".`);
    },
  });

  const publishMutation = useMutation({
    mutationFn: async (id: number) => panelApi.post(`/km/articles/${id}/publish/`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['km-articles'] });
      qc.invalidateQueries({ queryKey: ['km-dashboard'] });
      refetchActiveArticle();
      setBannerMsg('Document published and indexed for Knowledge Assistant.');
    },
  });

  const unpublishMutation = useMutation({
    mutationFn: async (id: number) => panelApi.post(`/km/articles/${id}/unpublish/`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['km-articles'] });
      qc.invalidateQueries({ queryKey: ['km-dashboard'] });
      refetchActiveArticle();
      setBannerMsg('Document moved to Draft & removed from Assistant index.');
    },
  });

  const archiveArticleMutation = useMutation({
    mutationFn: async (id: number) => panelApi.patch(`/km/articles/${id}/`, { status: 'archived' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['km-articles'] });
      qc.invalidateQueries({ queryKey: ['km-dashboard'] });
      setSelectedArticleSlug(null);
      setBannerMsg('Document archived.');
    },
  });

  const deleteArticleMutation = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/km/articles/${id}/`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['km-articles'] });
      qc.invalidateQueries({ queryKey: ['km-dashboard'] });
      setSelectedArticleSlug(null);
      setBannerMsg('Document deleted.');
    },
  });

  const verifyMutation = useMutation({
    mutationFn: async ({ id, days }: { id: number; days: number }) =>
      panelApi.post(`/km/articles/${id}/verify/`, { next_review_days: days }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['km-articles'] });
      qc.invalidateQueries({ queryKey: ['km-dashboard'] });
      refetchActiveArticle();
      setBannerMsg('Document verification date updated.');
    },
  });

  const extractDocMutation = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append('file', file);
      return (
        await panelApi.post<{
          filename: string;
          file_type: string;
          extracted_text: string;
          word_count: number;
          warnings: string[];
        }>('/km/documents/extract-preview/', form, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      ).data;
    },
    onSuccess: async (res) => {
      setExtractedPreview(res.extracted_text || '');
      setExtractWarnings(res.warnings || []);
      if (uploadFile && !uploadTitle.trim()) {
        setUploadTitle(uploadFile.name.replace(/\.[^.]+$/, ''));
      }
      // Save unapproved draft KMDocument for audit/review queue
      if (uploadFile) {
        const form = new FormData();
        form.append('file', uploadFile);
        form.append('title', (uploadTitle || uploadFile.name.replace(/\.[^.]+$/, '')).slice(0, 250));
        form.append('product_slug', uploadProduct);
        form.append('approval_status', 'in_review');
        form.append('visibility', 'company_wide');
        const createdDoc = (
          await panelApi.post<KMDocument>('/km/documents/', form, {
            headers: { 'Content-Type': 'multipart/form-data' },
          })
        ).data;
        setPendingUploadDocId(createdDoc.id);
        qc.invalidateQueries({ queryKey: ['km-documents'] });
      }
    },
  });

  const approveDocToArticleMutation = useMutation({
    mutationFn: async () => {
      if (!pendingUploadDocId) return null;
      return (
        await panelApi.post(`/km/documents/${pendingUploadDocId}/approve-to-article/`, {
          title: uploadTitle.trim(),
          product_slug: uploadProduct,
          record_type: uploadRecordType,
          content: extractedPreview,
        })
      ).data;
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['km-articles'] });
      qc.invalidateQueries({ queryKey: ['km-documents'] });
      qc.invalidateQueries({ queryKey: ['km-dashboard'] });
      setUploadFile(null);
      setUploadTitle('');
      setExtractedPreview('');
      setPendingUploadDocId(null);
      setBannerMsg(
        `Approved & published "${res?.article?.title}" (${res?.index?.chunks_indexed ?? 0} total chunks indexed).`
      );
    },
  });

  const updateGapMutation = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: string }) =>
      panelApi.patch(`/km/gaps/${id}/`, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['km-gaps'] });
      qc.invalidateQueries({ queryKey: ['km-dashboard'] });
    },
  });

  const draftQaFromGapMutation = useMutation({
    mutationFn: async (gap: KMUnansweredQuery) =>
      (
        await panelApi.post(`/km/gaps/${gap.id}/draft-qa/`, {
          product_slug: gap.product_context === 'all' ? 'corporate' : gap.product_context,
        })
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['km-qa-bank'] });
      qc.invalidateQueries({ queryKey: ['km-dashboard'] });
      setBannerMsg('Draft Predefined Q&A created in Q&A Bank (pending Admin Approval).');
    },
  });

  const ingestUrlMutation = useMutation({
    mutationFn: async (url: string) =>
      (
        await panelApi.post<{
          title: string;
          extracted_text: string;
          warnings: string[];
          conflicts_detected?: Array<{ title: string }>;
          document?: KMDocument;
        }>('/km/documents/ingest-url/', {
          url,
          product_slug: uploadProduct,
          save_draft: true,
        })
      ).data,
    onSuccess: (res) => {
      setIngestUrlInput('');
      setUploadTitle(res.title || 'URL Import');
      setExtractedPreview(res.extracted_text || '');
      setExtractWarnings([
        ...(res.warnings || []),
        ...(res.conflicts_detected || []).map((c) => `Conflict flagged: ${c.title}`),
      ]);
      if (res.document?.id) setPendingUploadDocId(res.document.id);
      qc.invalidateQueries({ queryKey: ['km-documents'] });
      qc.invalidateQueries({ queryKey: ['km-conflicts'] });
      setBannerMsg(`Extracted URL "${res.title}" as draft for review.`);
    },
  });

  const evaluateMutation = useMutation({
    mutationFn: async () => (await panelApi.post<KMEvaluationReport>('/km/evaluate/')).data,
    onSuccess: (report) => {
      setEvalReport(report);
      setBannerMsg(
        `Benchmark Complete: ${report.passed_cases}/${report.total_cases} passed (${Math.round(report.answer_correctness_rate * 100)}% correctness, ${Math.round(report.hallucination_rate * 100)}% hallucinations).`
      );
    },
  });

  const saveAiConfigMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        provider: aiForm.provider,
        model_name: aiForm.model_name,
        api_endpoint: aiForm.api_endpoint || '',
        temperature: aiForm.temperature,
        max_tokens: aiForm.max_tokens,
        timeout_seconds: aiForm.timeout_seconds,
        enable_streaming: aiForm.enable_streaming,
        confidence_threshold: aiForm.confidence_threshold ?? 0.42,
        enable_hinglish: aiForm.enable_hinglish ?? true,
        system_instructions: aiForm.system_instructions,
      };
      if (newApiKey.trim()) {
        payload.api_key = newApiKey.trim();
      }
      return (await panelApi.patch<KMAIConfig>('/km/ai-config/', payload)).data;
    },
    onSuccess: (saved) => {
      setNewApiKey('');
      setAiForm(saved);
      qc.invalidateQueries({ queryKey: ['km-ai-config'] });
      setBannerMsg('AI provider & retrieval settings saved securely on backend.');
    },
  });

  const filteredArticles = useMemo(() => {
    if (selectedProduct === 'all') return articles;
    return articles.filter((a) => (a.product_slug || 'corporate') === selectedProduct);
  }, [articles, selectedProduct]);

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onReturnToAssistant}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#0062E3]" />
            <span>Back to Knowledge Assistant</span>
          </button>
          <div>
            <h2 className="text-base font-bold text-slate-900">Knowledge Management Administration</h2>
            <p className="text-[11px] text-slate-500">
              Maintain verified company &amp; product knowledge, review uploaded files, and configure AI synthesis.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PanelButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => reindexMutation.mutate()}
            disabled={reindexMutation.isPending}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${reindexMutation.isPending ? 'animate-spin' : ''}`} />
            <span>{reindexMutation.isPending ? 'Indexing...' : 'Re-Index Assistant'}</span>
          </PanelButton>
          {can('km.edit') && (
            <PanelButton
              type="button"
              size="sm"
              onClick={() => {
                setPrefillDraft(null);
                setIsCreatingNew(true);
                setEditingArticle(null);
                setSelectedArticleSlug(null);
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Knowledge Record</span>
            </PanelButton>
          )}
        </div>
      </div>

      {bannerMsg && (
        <div className="px-3.5 py-2 rounded-lg bg-blue-50 border border-blue-200 text-xs text-slate-800 flex items-center justify-between">
          <span>{bannerMsg}</span>
          <button
            type="button"
            onClick={() => setBannerMsg(null)}
            className="text-[#0062E3] font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Admin Sub-Navigation */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200 pb-2 text-xs">
        {[
          { key: 'overview', label: 'Knowledge Dashboard', icon: Database },
          { key: 'articles', label: `Product Knowledge (${articles.length})`, icon: BookOpen },
          { key: 'qa-bank', label: `Q&A Bank (${dashboard?.predefined_qas_count ?? 0})`, icon: HelpCircle },
          { key: 'templates', label: `Templates (${dashboard?.answer_templates_count ?? 7})`, icon: LayoutTemplate },
          { key: 'conflicts', label: `Conflicts (${dashboard?.open_conflicts_count ?? 0})`, icon: ShieldAlert },
          { key: 'upload', label: 'Upload & URL Ingest', icon: Upload },
          ...(can('km.pricing.view') ? [{ key: 'pricing', label: 'Pricing & Plans', icon: Tag }] : []),
          { key: 'features', label: 'Features & Status', icon: CheckCircle2 },
          { key: 'playbooks', label: 'Playbooks', icon: FileText },
          { key: 'faqs', label: 'FAQs & Use Cases', icon: HelpCircle },
          { key: 'gaps', label: `Knowledge Gaps (${dashboard?.open_gaps_count ?? gaps.filter((g) => g.status === 'open').length})`, icon: MessageSquareWarning },
          ...(can('km.manage') ? [{ key: 'ai-settings', label: 'AI Model Settings', icon: Cpu }] : []),
        ].map((t) => {
          const Icon = t.icon;
          const active = section === t.key && !isCreatingNew && !editingArticle && !selectedArticleSlug;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setSelectedArticleSlug(null);
                setIsCreatingNew(false);
                setEditingArticle(null);
                setSection(t.key as typeof section);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
                active ? 'bg-[#0062E3] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Editor or Reader Overlay */}
      {(isCreatingNew || editingArticle) && (
        <KMEditor
          initialArticle={
            editingArticle ||
            (prefillDraft as KMArticle) || {
              record_type: 'product_overview',
              product_slug: selectedProduct === 'all' ? 'cardflow' : selectedProduct,
            }
          }
          collections={collections}
          onSave={async (payload, andPublish) => {
            await saveArticleMutation.mutateAsync({
              id: editingArticle?.id,
              payload,
              andPublish,
            });
          }}
          onCancel={() => {
            setIsCreatingNew(false);
            setEditingArticle(null);
            setPrefillDraft(null);
          }}
        />
      )}

      {!isCreatingNew && !editingArticle && selectedArticleSlug && activeArticle && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setSelectedArticleSlug(null)}
              className="text-xs font-medium text-[#0062E3] hover:underline inline-flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Product Knowledge List</span>
            </button>
            <div className="flex items-center gap-2">
              {can('km.edit') && (
                <PanelButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => archiveArticleMutation.mutate(activeArticle.id)}
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Archive</span>
                </PanelButton>
              )}
              {can('km.delete') && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`Delete "${activeArticle.title}"?`)) {
                      deleteArticleMutation.mutate(activeArticle.id);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-medium"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              )}
            </div>
          </div>

          <KMReader
            article={activeArticle}
            onEdit={() => setEditingArticle(activeArticle)}
            onPublish={() => publishMutation.mutate(activeArticle.id)}
            onUnpublish={() => unpublishMutation.mutate(activeArticle.id)}
            onVerify={(days) => verifyMutation.mutate({ id: activeArticle.id, days })}
            onToggleFavorite={() => {}}
            onSelectRelated={(slug) => setSelectedArticleSlug(slug)}
            onRestoreRevision={async () => {}}
            onCompareRevisions={() => {}}
          />
        </div>
      )}

      {/* SECTION 1: CLEAN KNOWLEDGE DASHBOARD */}
      {!isCreatingNew && !editingArticle && !selectedArticleSlug && section === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            <PanelCard className="p-4">
              <div className="text-[10px] font-mono uppercase text-slate-400">Total Records</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">{dashboard?.total_articles ?? 0}</div>
            </PanelCard>
            <PanelCard className="p-4">
              <div className="text-[10px] font-mono uppercase text-slate-400">Products Covered</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">{dashboard?.products_covered ?? 0}</div>
            </PanelCard>
            <PanelCard className="p-4">
              <div className="text-[10px] font-mono uppercase text-slate-400">Published</div>
              <div className="text-2xl font-bold text-emerald-700 mt-1">{dashboard?.published_count ?? 0}</div>
            </PanelCard>
            <PanelCard className="p-4">
              <div className="text-[10px] font-mono uppercase text-slate-400">Drafts</div>
              <div className="text-2xl font-bold text-amber-700 mt-1">{dashboard?.draft_count ?? 0}</div>
            </PanelCard>
            <PanelCard className="p-4">
              <div className="text-[10px] font-mono uppercase text-slate-400">Outdated / Review</div>
              <div className="text-2xl font-bold text-rose-600 mt-1">{dashboard?.needs_attention_count ?? 0}</div>
            </PanelCard>
            <PanelCard className="p-4">
              <div className="text-[10px] font-mono uppercase text-slate-400">RAG Chunks Indexed</div>
              <div className="text-2xl font-bold text-[#0062E3] mt-1">{dashboard?.total_chunks_indexed ?? 0}</div>
            </PanelCard>
          </div>

          <PanelCard className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <span className="font-semibold text-slate-900 block">Last RAG Indexing Status</span>
              <span className="text-slate-500">
                {dashboard?.last_indexed_at
                  ? `Last indexed cleanly on ${new Date(dashboard.last_indexed_at).toLocaleString()}`
                  : 'Index will build automatically or click Re-Index Assistant above.'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <PanelButton type="button" size="sm" variant="secondary" onClick={() => setSection('articles')}>
                Browse Product Knowledge
              </PanelButton>
              <PanelButton type="button" size="sm" variant="secondary" onClick={() => setSection('upload')}>
                Upload New Document
              </PanelButton>
              {can('km.manage') && (
                <PanelButton
                  type="button"
                  size="sm"
                  onClick={() => evaluateMutation.mutate()}
                  disabled={evaluateMutation.isPending}
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>{evaluateMutation.isPending ? 'Evaluating...' : 'Run 15-Category Benchmark'}</span>
                </PanelButton>
              )}
            </div>
          </PanelCard>

          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            <PanelCard className="p-3.5">
              <div className="text-[10px] font-mono uppercase text-slate-400">Conversations</div>
              <div className="text-xl font-bold text-slate-900 mt-1">{dashboard?.total_conversations ?? 0}</div>
            </PanelCard>
            <PanelCard className="p-3.5">
              <div className="text-[10px] font-mono uppercase text-slate-400">Questions Asked</div>
              <div className="text-xl font-bold text-slate-900 mt-1">{dashboard?.total_questions ?? 0}</div>
            </PanelCard>
            <PanelCard className="p-3.5">
              <div className="text-[10px] font-mono uppercase text-slate-400">Low Confidence</div>
              <div className="text-xl font-bold text-amber-700 mt-1">{dashboard?.low_confidence_count ?? 0}</div>
            </PanelCard>
            <PanelCard className="p-3.5">
              <div className="text-[10px] font-mono uppercase text-slate-400">Escalations</div>
              <div className="text-xl font-bold text-rose-600 mt-1">{dashboard?.escalations_count ?? 0}</div>
            </PanelCard>
            <PanelCard className="p-3.5">
              <div className="text-[10px] font-mono uppercase text-slate-400">Open Conflicts</div>
              <div className="text-xl font-bold text-amber-700 mt-1">{dashboard?.open_conflicts_count ?? 0}</div>
            </PanelCard>
            <PanelCard className="p-3.5">
              <div className="text-[10px] font-mono uppercase text-slate-400">Feedback (+ / -)</div>
              <div className="text-xl font-bold text-slate-900 mt-1">
                {dashboard?.helpful_feedback_count ?? 0} / {dashboard?.not_helpful_feedback_count ?? 0}
              </div>
            </PanelCard>
          </div>

          {evalReport && (
            <PanelCard className="p-4 border-emerald-200 bg-emerald-50/40 text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-slate-900">
                  Evaluation Benchmark Results ({evalReport.categories_covered} Categories · {evalReport.passed_cases}/{evalReport.total_cases} Passed)
                </strong>
                <span className="font-mono text-[11px] text-emerald-800">
                  Correctness: {Math.round(evalReport.answer_correctness_rate * 100)}% · Precision: {Math.round(evalReport.retrieval_precision * 100)}% · Recall: {Math.round(evalReport.retrieval_recall * 100)}% · Hallucinations: {Math.round(evalReport.hallucination_rate * 100)}% · Avg Latency: {evalReport.avg_latency_ms}ms
                </span>
              </div>
            </PanelCard>
          )}

          {((dashboard?.top_questions?.length || 0) > 0 || (dashboard?.top_sources?.length || 0) > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              <PanelCard className="p-4 space-y-2">
                <h4 className="font-semibold text-slate-900">Top Questions</h4>
                {(dashboard?.top_questions || []).map((q, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 last:border-0">
                    <span className="truncate text-slate-700">{q.content}</span>
                    <span className="font-mono text-slate-500">{q.count}x</span>
                  </div>
                ))}
              </PanelCard>
              <PanelCard className="p-4 space-y-2">
                <h4 className="font-semibold text-slate-900">Top Cited Knowledge Sources</h4>
                {(dashboard?.top_sources || []).map((s, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 last:border-0">
                    <span className="truncate text-slate-700">{s.source_label}</span>
                    <span className="font-mono text-slate-500">{s.count} citations</span>
                  </div>
                ))}
              </PanelCard>
            </div>
          )}

          {dashboard?.needs_attention && dashboard.needs_attention.length > 0 && (
            <PanelCard className="p-4 space-y-2">
              <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                <span>Records Needing Verification or Review</span>
              </h3>
              <div className="divide-y divide-slate-100 text-xs">
                {dashboard.needs_attention.map((art) => (
                  <div key={art.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <button
                        type="button"
                        onClick={() => setSelectedArticleSlug(art.slug)}
                        className="font-semibold text-slate-900 hover:text-[#0062E3]"
                      >
                        {art.title}
                      </button>
                      <span className="text-[11px] text-slate-500 block">
                        {art.product_slug_display || 'General'} &bull; Updated {new Date(art.updated_at).toLocaleDateString()}
                      </span>
                    </div>
                    <StatusBadge status={art.status} />
                  </div>
                ))}
              </div>
            </PanelCard>
          )}
        </div>
      )}

      {/* SECTION 2: PRODUCT-BASED KNOWLEDGE ORGANIZATION */}
      {!isCreatingNew && !editingArticle && !selectedArticleSlug && section === 'articles' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <PanelCard className="lg:col-span-3 p-2.5 space-y-1">
            <span className="px-2 text-[10px] font-mono uppercase text-slate-400 block mb-1">
              Product Knowledge Groups
            </span>
            {PRODUCT_GROUPS.map((pg) => {
              const active = selectedProduct === pg.key;
              const count =
                pg.key === 'all'
                  ? articles.length
                  : articles.filter((a) => (a.product_slug || 'corporate') === pg.key).length;
              return (
                <button
                  key={pg.key}
                  type="button"
                  onClick={() => setSelectedProduct(pg.key)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium ${
                    active ? 'bg-blue-50 text-[#0062E3]' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span>{pg.label}</span>
                  <span className="text-[10px] font-mono text-slate-400">{count}</span>
                </button>
              );
            })}
          </PanelCard>

          <PanelCard className="lg:col-span-9 divide-y divide-slate-100">
            {filteredArticles.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No knowledge documents in this product category yet.
              </div>
            ) : (
              filteredArticles.map((art) => (
                <div key={art.id} className="p-3.5 hover:bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedArticleSlug(art.slug)}
                        className="text-xs font-bold text-slate-900 hover:text-[#0062E3] text-left"
                      >
                        {art.title}
                      </button>
                      <StatusBadge status={art.status} />
                      {art.is_verified && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                          Verified
                        </span>
                      )}
                      {art.is_stale && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-semibold">
                          Outdated Review
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">{art.summary}</p>
                    <p className="text-[10px] font-mono text-slate-400">
                      {art.product_slug_display || 'General'} &bull; {art.record_type_display} &bull; v{art.version} &bull; Updated{' '}
                      {new Date(art.updated_at).toLocaleDateString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedArticleSlug(art.slug)}
                      className="p-1.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
                      title="View Document"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    {can('km.edit') && (
                      <button
                        type="button"
                        onClick={() => setEditingArticle(art)}
                        className="p-1.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
                        title="Edit Document"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </PanelCard>
        </div>
      )}

      {/* SECTION 3: DOCUMENT UPLOAD & REVIEW BEFORE PUBLISHING */}
      {!isCreatingNew && !editingArticle && !selectedArticleSlug && section === 'upload' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <PanelCard className="lg:col-span-5 p-4 space-y-3 text-xs">
            <h3 className="text-sm font-semibold text-slate-900">Upload Knowledge Document</h3>
            <p className="text-[11px] text-slate-500">
              Upload PDF, DOCX, TXT, Markdown, CSV, or XLSX files. Extracted text is staged for your review and never auto-published without explicit approval.
            </p>

            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">Select Document</label>
              <input
                type="file"
                accept=".pdf,.docx,.txt,.md,.csv,.xlsx,.html,.htm"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  setUploadFile(f);
                  if (f) extractDocMutation.mutate(f);
                }}
                className="w-full text-xs"
              />
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-1.5">
              <label className="block text-[11px] font-medium text-slate-700 flex items-center gap-1">
                <Globe className="w-3.5 h-3.5 text-[#0062E3]" />
                <span>Or Ingest Public Website URL (Draft Review Only)</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={ingestUrlInput}
                  onChange={(e) => setIngestUrlInput(e.target.value)}
                  placeholder="https://kdrsoftwares.in/products/cardflow/"
                  className="flex-1 px-2.5 py-1.5 rounded border border-slate-200"
                />
                <PanelButton
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={!ingestUrlInput.trim() || ingestUrlMutation.isPending}
                  onClick={() => ingestUrlMutation.mutate(ingestUrlInput.trim())}
                >
                  {ingestUrlMutation.isPending ? 'Fetching...' : 'Fetch URL'}
                </PanelButton>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">Document Title</label>
              <input
                type="text"
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                placeholder="e.g. CardFlow Desktop Sync Guide"
                className="w-full px-2.5 py-1.5 rounded border border-slate-200"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">Assign Product</label>
                <select
                  value={uploadProduct}
                  onChange={(e) => setUploadProduct(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                >
                  <option value="corporate">Company / General</option>
                  <option value="cardflow">CardFlow</option>
                  <option value="vidyaflow">VidyaFlow</option>
                  <option value="printflow">PrintFlow</option>
                  <option value="eazeflow">EazeFlow</option>
                  <option value="web_services">Web Services</option>
                  <option value="infrastructure">Infrastructure</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">Category</label>
                <select
                  value={uploadRecordType}
                  onChange={(e) => setUploadRecordType(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                >
                  <option value="product_overview">Product Overview</option>
                  <option value="tech_doc">Technical Documentation</option>
                  <option value="sop">User Guide / SOP</option>
                  <option value="troubleshooting">Troubleshooting</option>
                  <option value="faq">FAQs</option>
                </select>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-1.5">
              <span className="text-[10px] font-mono uppercase text-slate-400 block">
                Pending / Staged Uploads ({documents.length})
              </span>
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-100">
                {documents.slice(0, 12).map((d) => (
                  <div key={d.id} className="py-1.5 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPendingUploadDocId(d.id);
                        setUploadTitle(d.title);
                        setUploadProduct(d.product_slug || 'corporate');
                        setExtractedPreview(d.extracted_text || '');
                      }}
                      className="text-left truncate font-medium text-slate-700 hover:text-[#0062E3]"
                    >
                      {d.title}
                    </button>
                    <StatusBadge status={d.approval_status || 'in_review'} />
                  </div>
                ))}
              </div>
            </div>
          </PanelCard>

          <PanelCard className="lg:col-span-7 p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900">Review &amp; Edit Extracted Content</span>
              {pendingUploadDocId && (can('km.publish') || can('km.approve')) && (
                <PanelButton
                  type="button"
                  size="sm"
                  disabled={!extractedPreview.trim() || approveDocToArticleMutation.isPending}
                  onClick={() => approveDocToArticleMutation.mutate()}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {approveDocToArticleMutation.isPending
                      ? 'Publishing & Indexing...'
                      : 'Approve & Publish to Knowledge Base'}
                  </span>
                </PanelButton>
              )}
            </div>

            {extractWarnings.length > 0 && (
              <div className="p-2.5 rounded bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
                {extractWarnings.join(' ')}
              </div>
            )}

            <textarea
              rows={16}
              value={extractedPreview}
              onChange={(e) => setExtractedPreview(e.target.value)}
              placeholder={
                extractDocMutation.isPending
                  ? 'Extracting document text...'
                  : 'Upload a file or click a staged document to review/edit its extracted text before publishing...'
              }
              className="w-full p-3 rounded-lg border border-slate-200 font-mono text-xs bg-slate-50 focus:bg-white"
            />
          </PanelCard>
        </div>
      )}

      {!isCreatingNew && !editingArticle && !selectedArticleSlug && section === 'pricing' && <KMPricingTab />}
      {!isCreatingNew && !editingArticle && !selectedArticleSlug && section === 'features' && <KMFeaturesTab />}
      {!isCreatingNew && !editingArticle && !selectedArticleSlug && section === 'playbooks' && <KMPlaybooksTab />}
      {!isCreatingNew && !editingArticle && !selectedArticleSlug && section === 'faqs' && <KMFAQsAndUseCasesTab />}

      {/* SECTION 4: UNANSWERED QUESTIONS & FEEDBACK REVIEW */}
      {!isCreatingNew && !editingArticle && !selectedArticleSlug && section === 'gaps' && (
        <PanelCard className="p-4 space-y-3 text-xs">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Unanswered Questions &amp; Knowledge Gaps</h3>
            <p className="text-[11px] text-slate-500">
              Questions where users rated responses Not Helpful or the assistant lacked verified documentation. Never auto-published without review.
            </p>
          </div>
          {gaps.length === 0 ? (
            <div className="p-6 text-center text-slate-500">No open knowledge gaps recorded.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {gaps.map((g) => (
                <div key={g.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{g.question}</span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px]">
                        {g.product_context} &bull; asked {g.occurrence_count}x
                      </span>
                    </div>
                    {g.notes && <p className="text-[11px] text-slate-500">{g.notes}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <PanelButton
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={draftQaFromGapMutation.isPending}
                      onClick={() => draftQaFromGapMutation.mutate(g)}
                    >
                      Draft Q&amp;A (Approval Gate)
                    </PanelButton>
                    <PanelButton
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setPrefillDraft({
                          title: g.question.slice(0, 120),
                          product_slug: (g.product_context === 'all' ? 'corporate' : g.product_context) as KMArticle['product_slug'],
                          record_type: 'faq',
                          draft_content: `# ${g.question}\n\nProvide verified answer here...`,
                        });
                        setIsCreatingNew(true);
                      }}
                    >
                      Draft Article
                    </PanelButton>
                    {g.status === 'open' && (
                      <PanelButton
                        type="button"
                        size="sm"
                        onClick={() => updateGapMutation.mutate({ id: g.id, status: 'addressed' })}
                      >
                        Mark Addressed
                      </PanelButton>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </PanelCard>
      )}

      {/* SECTION 5: BACKEND AI MODEL & RAG CONFIGURATION */}
      {!isCreatingNew && !editingArticle && !selectedArticleSlug && section === 'ai-settings' && can('km.manage') && (
        <PanelCard className="p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#0062E3]" />
                <span>AI Provider &amp; Generation Settings</span>
              </h3>
              <p className="text-[11px] text-slate-500">
                API keys are encrypted and stored strictly on the Django backend.
              </p>
            </div>
            <PanelButton
              type="button"
              size="sm"
              disabled={saveAiConfigMutation.isPending}
              onClick={() => saveAiConfigMutation.mutate()}
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saveAiConfigMutation.isPending ? 'Saving...' : 'Save AI Config'}</span>
            </PanelButton>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">AI Provider</label>
              <select
                value={aiForm.provider || 'rag_synthesizer'}
                onChange={(e) =>
                  setAiForm({ ...aiForm, provider: e.target.value as KMAIConfig['provider'] })
                }
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white"
              >
                <option value="rag_synthesizer">KDR Grounded RAG Synthesizer (Built-In)</option>
                <option value="gemini">Google Gemini API</option>
                <option value="openai">OpenAI Compatible API</option>
                <option value="anthropic">Anthropic Claude API</option>
                <option value="ollama">Local Ollama / Self-Hosted LLM</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Model Identifier</label>
              <input
                type="text"
                value={aiForm.model_name || ''}
                onChange={(e) => setAiForm({ ...aiForm, model_name: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Backend API Key {aiConfig?.has_api_key ? '(Encrypted Key Saved)' : '(Optional)'}
              </label>
              <input
                type="password"
                value={newApiKey}
                onChange={(e) => setNewApiKey(e.target.value)}
                placeholder="Paste new API key to update..."
                className="w-full px-2.5 py-1.5 rounded border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Temperature (0.0 – 1.0)</label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={1}
                value={aiForm.temperature ?? 0.2}
                onChange={(e) => setAiForm({ ...aiForm, temperature: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Max Response Tokens</label>
              <input
                type="number"
                value={aiForm.max_tokens ?? 1800}
                onChange={(e) => setAiForm({ ...aiForm, max_tokens: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Timeout (Seconds)</label>
              <input
                type="number"
                value={aiForm.timeout_seconds ?? 25}
                onChange={(e) => setAiForm({ ...aiForm, timeout_seconds: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Confidence Threshold (0.1 – 0.9)</label>
              <input
                type="number"
                step="0.05"
                min={0.1}
                max={0.9}
                value={aiForm.confidence_threshold ?? 0.42}
                onChange={(e) => setAiForm({ ...aiForm, confidence_threshold: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200"
              />
            </div>
            <div className="flex items-center gap-2 pt-5">
              <input
                id="km-enable-hinglish"
                type="checkbox"
                checked={aiForm.enable_hinglish ?? true}
                onChange={(e) => setAiForm({ ...aiForm, enable_hinglish: e.target.checked })}
              />
              <label htmlFor="km-enable-hinglish" className="text-[11px] font-medium text-slate-700">
                Enable Hinglish Query Normalization
              </label>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">System Instructions</label>
            <textarea
              rows={3}
              value={aiForm.system_instructions || ''}
              onChange={(e) => setAiForm({ ...aiForm, system_instructions: e.target.value })}
              className="w-full px-3 py-2 rounded border border-slate-200"
            />
          </div>

          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap gap-6 text-[11px] text-slate-600">
            <span>
              Total Assistant Requests: <strong className="text-slate-900">{aiConfig?.total_requests ?? 0}</strong>
            </span>
            <span>
              Total Tokens Tracked: <strong className="text-slate-900">{aiConfig?.total_tokens_used ?? 0}</strong>
            </span>
            <span>
              Indexed Chunks: <strong className="text-slate-900">{aiConfig?.total_chunks_indexed ?? 0}</strong>
            </span>
            {aiConfig?.last_error && (
              <span className="text-rose-600 font-mono">Last error: {aiConfig.last_error}</span>
            )}
          </div>
        </PanelCard>
      )}

      {!isCreatingNew && !editingArticle && !selectedArticleSlug && section === 'qa-bank' && (
        <KMQABankTab onNotify={(m) => setBannerMsg(m)} />
      )}
      {!isCreatingNew && !editingArticle && !selectedArticleSlug && section === 'templates' && (
        <KMTemplatesTab />
      )}
      {!isCreatingNew && !editingArticle && !selectedArticleSlug && section === 'conflicts' && (
        <KMConflictsTab onNotify={(m) => setBannerMsg(m)} />
      )}
    </div>
  );
};

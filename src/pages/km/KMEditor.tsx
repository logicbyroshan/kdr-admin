import React, { useState } from 'react';
import {
  Check,
  Code,
  History,
  List,
  Save,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { KMArticle, KMCollection, KMProductSlug, KMRecordType } from './types';
import { KMMessageMarkdown } from './KMMessageMarkdown';
import { AlertBanner, PanelButton, PanelCard } from '../../components/ui/Primitives';

interface KMEditorProps {
  initialArticle?: KMArticle | null;
  collections: KMCollection[];
  onSave: (payload: Partial<KMArticle> & { change_summary?: string }, andPublish?: boolean) => Promise<void>;
  onCancel: () => void;
}

export const KMEditor: React.FC<KMEditorProps> = ({
  initialArticle,
  collections,
  onSave,
  onCancel,
}) => {
  const [title, setTitle] = useState(initialArticle?.title || '');
  const [slug, setSlug] = useState(initialArticle?.slug || '');
  const [summary, setSummary] = useState(initialArticle?.summary || '');
  const [collection, setCollection] = useState<number | null>(initialArticle?.collection || null);
  const [recordType, setRecordType] = useState<KMRecordType>(initialArticle?.record_type || 'tech_doc');
  const [productSlug, setProductSlug] = useState<KMProductSlug | ''>(initialArticle?.product_slug || '');
  const [visibility, setVisibility] = useState(initialArticle?.visibility || 'company_wide');
  const [tagsInput, setTagsInput] = useState((initialArticle?.tags || []).join(', '));
  const [content, setContent] = useState(
    initialArticle?.draft_content || initialArticle?.published_content || ''
  );
  const [changeSummary, setChangeSummary] = useState('');
  const [isPinned, setIsPinned] = useState(initialArticle?.is_pinned || false);

  // Type-specific metadata fields
  const [metaApiMethod, setMetaApiMethod] = useState(String(initialArticle?.metadata?.http_method || 'GET'));
  const [metaApiEndpoint, setMetaApiEndpoint] = useState(String(initialArticle?.metadata?.endpoint || ''));
  const [metaAdrStatus, setMetaAdrStatus] = useState(String(initialArticle?.metadata?.adr_status || 'Accepted'));
  const [metaSeverity, setMetaSeverity] = useState(String(initialArticle?.metadata?.severity || 'Medium'));

  const [viewMode, setViewMode] = useState<'write' | 'preview' | 'split'>('write');
  const [isSaving, setIsSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showRevisions, setShowRevisions] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Auto-slug on title change if slug is empty or matches previous slug pattern
  const handleTitleChange = (newTitle: string) => {
    setTitle(newTitle);
    setHasUnsavedChanges(true);
    if (!initialArticle || !slug) {
      setSlug(
        newTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)+/g, '')
      );
    }
  };

  const insertSnippet = (snippet: string) => {
    setContent((prev) => prev + '\n' + snippet + '\n');
    setHasUnsavedChanges(true);
  };

  const handleSaveAction = async (andPublish = false) => {
    if (!title.trim()) {
      setValidationError('Error: Article title is required before saving.');
      return;
    }
    setValidationError(null);
    setIsSaving(true);
    try {
      const tags = tagsInput
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);

      const metadata: Record<string, unknown> = {
        ...(initialArticle?.metadata),
      };

      if (recordType === 'api_ref') {
        metadata.http_method = metaApiMethod;
        metadata.endpoint = metaApiEndpoint;
      } else if (recordType === 'decision') {
        metadata.adr_status = metaAdrStatus;
      } else if (recordType === 'incident') {
        metadata.severity = metaSeverity;
      }

      await onSave(
        {
          title,
          slug: slug || title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          summary,
          collection,
          record_type: recordType,
          product_slug: productSlug,
          visibility: visibility as any,
          tags,
          draft_content: content,
          is_pinned: isPinned,
          metadata,
          change_summary: changeSummary || (initialArticle ? 'Updated via KM Editor' : 'Initial creation'),
        },
        andPublish
      );
      setHasUnsavedChanges(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {validationError && (
        <AlertBanner message={validationError} variant="error" onDismiss={() => setValidationError(null)} />
      )}
      {/* Top Action Bar */}
      {showRevisions && initialArticle && (
        <PanelCard className="p-4 space-y-2 bg-slate-50 border-slate-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900">
              Revision History ({initialArticle.revisions?.length || 0})
            </span>
            <button
              type="button"
              onClick={() => setShowRevisions(false)}
              className="text-[11px] text-[#0062E3] hover:underline"
            >
              Close
            </button>
          </div>
          <div className="divide-y divide-slate-200 max-h-48 overflow-y-auto bg-white rounded border border-slate-200">
            {(initialArticle.revisions || []).map((rev) => (
              <div key={rev.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-mono font-semibold text-[#0062E3] mr-2">v{rev.version}</span>
                  <span className="font-medium text-slate-800">{rev.title}</span>
                  {rev.change_summary && <span className="text-slate-500 ml-2">— {rev.change_summary}</span>}
                </div>
                <span className="text-[11px] text-slate-400 shrink-0">
                  {rev.created_at ? rev.created_at.slice(0, 16).replace('T', ' ') : ''}
                </span>
              </div>
            ))}
          </div>
        </PanelCard>
      )}

      <PanelCard className="p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="p-1.5 rounded-md hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
            <div>
              <div className="text-xs font-mono uppercase text-[#0062E3]">
                {initialArticle ? `Editing v${initialArticle.version}` : 'New Knowledge Record'}
              </div>
              <h2 className="text-sm sm:text-base font-semibold text-slate-900 truncate max-w-md">
                {title || 'Untitled Knowledge Record'}
              </h2>
            </div>
            {hasUnsavedChanges ? (
              <span className="text-[11px] font-mono text-amber-600 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                Unsaved edits
              </span>
            ) : (
              <span className="text-[11px] font-mono text-emerald-600 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded flex items-center gap-1">
                <Check className="w-3 h-3" /> Saved
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {initialArticle && (
              <PanelButton
                variant="secondary"
                size="sm"
                onClick={() => setShowRevisions(!showRevisions)}
              >
                <History className="w-3.5 h-3.5" />
                <span>Revisions ({initialArticle.revisions?.length || 1})</span>
              </PanelButton>
            )}

            <PanelButton
              variant="secondary"
              size="sm"
              disabled={isSaving}
              onClick={() => handleSaveAction(false)}
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving...' : 'Save Draft'}</span>
            </PanelButton>

            <PanelButton
              variant="primary"
              size="sm"
              disabled={isSaving}
              onClick={() => handleSaveAction(true)}
            >
              <Send className="w-3.5 h-3.5" />
              <span>Publish Version</span>
            </PanelButton>
          </div>
        </div>
      </PanelCard>

      {/* Primary Editor Form */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Left Column: Form Details & Content Area */}
        <div className="lg:col-span-3 space-y-5">
          {/* Metadata Card */}
          <PanelCard className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-medium text-slate-700">Article Title *</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="e.g. CardFlow Multi-Tenant Architecture & Data Flow"
                  className="w-full text-sm font-semibold rounded-md border border-slate-200 px-3 py-2 text-slate-900 focus:outline-none focus:border-[#0062E3]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">URL Slug</label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => {
                    setSlug(e.target.value);
                    setHasUnsavedChanges(true);
                  }}
                  placeholder="cardflow-multi-tenant-architecture"
                  className="w-full text-xs font-mono rounded-md border border-slate-200 px-3 py-2 text-slate-700 focus:outline-none focus:border-[#0062E3]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Collection / Category</label>
                <select
                  value={collection || ''}
                  onChange={(e) => {
                    setCollection(e.target.value ? Number(e.target.value) : null);
                    setHasUnsavedChanges(true);
                  }}
                  className="w-full text-xs rounded-md border border-slate-200 px-3 py-2 bg-white text-slate-700"
                >
                  <option value="">No Collection (Root)</option>
                  {collections.map((col) => (
                    <option key={col.id} value={col.id}>
                      {col.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-medium text-slate-700">Executive Summary / Purpose</label>
                <textarea
                  rows={2}
                  value={summary}
                  onChange={(e) => {
                    setSummary(e.target.value);
                    setHasUnsavedChanges(true);
                  }}
                  placeholder="Concise 1-2 sentence overview explaining the problem or system documented..."
                  className="w-full text-xs rounded-md border border-slate-200 p-3 text-slate-700 focus:outline-none focus:border-[#0062E3]"
                />
              </div>
            </div>
          </PanelCard>

          {/* Content Editor Card */}
          <PanelCard className="p-5 space-y-3">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div className="flex flex-wrap items-center gap-1 text-slate-600">
                <button
                  type="button"
                  onClick={() => insertSnippet('## Section Heading')}
                  className="p-1.5 hover:bg-slate-100 rounded text-xs font-semibold"
                  title="Heading 2"
                >
                  H2
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet('### Subheading')}
                  className="p-1.5 hover:bg-slate-100 rounded text-xs font-semibold"
                  title="Heading 3"
                >
                  H3
                </button>
                <div className="h-4 w-px bg-slate-200 mx-1" />
                <button
                  type="button"
                  onClick={() => insertSnippet('- Bullet list item')}
                  className="p-1.5 hover:bg-slate-100 rounded"
                  title="Bullet List"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet('```python\n# Code snippet\ndef handle():\n    pass\n```')}
                  className="p-1.5 hover:bg-slate-100 rounded"
                  title="Python Code Block"
                >
                  <Code className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertSnippet(
                      '```mermaid\ngraph TD\n    A[Client Request] --> B[Django REST API]\n    B --> C[(PostgreSQL)]\n```'
                    )
                  }
                  className="p-1.5 hover:bg-blue-50 text-[#0062E3] rounded flex items-center gap-1 text-xs font-medium"
                  title="Mermaid Diagram"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Mermaid</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertSnippet(
                      '| Property | Type | Description |\n| :--- | :--- | :--- |\n| id | UUID | Primary identifier |\n| status | String | Active state |'
                    )
                  }
                  className="p-1.5 hover:bg-slate-100 rounded text-xs"
                  title="Markdown Table"
                >
                  Table
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet('> [!NOTE]\n> Operational detail or configuration guideline.')}
                  className="p-1.5 hover:bg-slate-100 rounded text-xs text-blue-600"
                  title="Callout Note"
                >
                  Callout
                </button>
              </div>

              {/* View mode toggle */}
              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md text-xs">
                <button
                  type="button"
                  onClick={() => setViewMode('write')}
                  className={`px-2.5 py-1 rounded transition-colors ${
                    viewMode === 'write' ? 'bg-white shadow-2xs font-semibold text-slate-900' : 'text-slate-600'
                  }`}
                >
                  Write
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('split')}
                  className={`px-2.5 py-1 rounded transition-colors ${
                    viewMode === 'split' ? 'bg-white shadow-2xs font-semibold text-slate-900' : 'text-slate-600'
                  }`}
                >
                  Split
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('preview')}
                  className={`px-2.5 py-1 rounded transition-colors ${
                    viewMode === 'preview' ? 'bg-white shadow-2xs font-semibold text-slate-900' : 'text-slate-600'
                  }`}
                >
                  Preview
                </button>
              </div>
            </div>

            {/* Editor Body */}
            <div className={`grid ${viewMode === 'split' ? 'grid-cols-2 gap-4' : 'grid-cols-1'}`}>
              {(viewMode === 'write' || viewMode === 'split') && (
                <div className="space-y-1">
                  <textarea
                    rows={22}
                    value={content}
                    onChange={(e) => {
                      setContent(e.target.value);
                      setHasUnsavedChanges(true);
                    }}
                    placeholder="# Article Heading&#10;&#10;Document technical specifications, architecture diagrams, APIs, or operational SOPs..."
                    className="w-full text-xs font-mono rounded-md border border-slate-200 p-3.5 leading-relaxed text-slate-800 focus:outline-none focus:border-[#0062E3]"
                  />
                  <div className="text-[11px] text-slate-400 flex items-center justify-between px-1">
                    <span>Supports GitHub-flavored Markdown &amp; Mermaid diagrams</span>
                    <span>{content.split(/\s+/).filter(Boolean).length} words</span>
                  </div>
                </div>
              )}

              {(viewMode === 'preview' || viewMode === 'split') && (
                <div className="border border-slate-200 rounded-md p-4 bg-slate-50/50 max-h-[550px] overflow-y-auto prose prose-slate text-xs leading-relaxed">
                  <div className="text-[10px] font-mono uppercase text-slate-400 mb-2 border-b pb-1">
                    Live Document Preview
                  </div>
                  <KMMessageMarkdown content={content || '*Nothing written yet.*'} />
                </div>
              )}
            </div>

            {/* Change Summary */}
            <div className="pt-2 border-t border-slate-100">
              <label className="text-[11px] font-medium text-slate-600 block mb-1">
                Version Change Description (Recorded in immutable revision log)
              </label>
              <input
                type="text"
                value={changeSummary}
                onChange={(e) => setChangeSummary(e.target.value)}
                placeholder="e.g. Added section on CorelDRAW XML print bundle export constraints"
                className="w-full text-xs rounded border border-slate-200 px-3 py-1.5 text-slate-800"
              />
            </div>
          </PanelCard>
        </div>

        {/* Right Column: Taxonomy, Type Properties & Options */}
        <div className="space-y-5">
          <PanelCard className="p-5 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Classification</h3>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">Record Type</label>
              <select
                value={recordType}
                onChange={(e) => {
                  setRecordType(e.target.value as KMRecordType);
                  setHasUnsavedChanges(true);
                }}
                className="w-full text-xs rounded border border-slate-200 p-2 bg-white"
              >
                <option value="tech_doc">Technical Documentation</option>
                <option value="architecture">Architecture &amp; Design</option>
                <option value="api_ref">API Reference</option>
                <option value="db_model">Database &amp; Data Model</option>
                <option value="infrastructure">Infrastructure &amp; Server</option>
                <option value="deployment">Deployment &amp; Release</option>
                <option value="sop">Standard Operating Procedure (SOP)</option>
                <option value="troubleshooting">Troubleshooting Runbook</option>
                <option value="incident">Incident Report &amp; Postmortem</option>
                <option value="decision">Architecture Decision Record (ADR)</option>
                <option value="project">Project Specification</option>
                <option value="config">Configuration Registry</option>
                <option value="article">General Article</option>
                <option value="glossary">Glossary Entry</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">Target Product</label>
              <select
                value={productSlug}
                onChange={(e) => {
                  setProductSlug(e.target.value as KMProductSlug);
                  setHasUnsavedChanges(true);
                }}
                className="w-full text-xs rounded border border-slate-200 p-2 bg-white"
              >
                <option value="">No Product (Corporate/Core)</option>
                <option value="cardflow">CardFlow</option>
                <option value="vidyaflow">VidyaFlow</option>
                <option value="printflow">PrintFlow</option>
                <option value="eazeflow">EazeFlow</option>
                <option value="web_services">Web Services</option>
                <option value="infrastructure">Core Infrastructure</option>
                <option value="corporate">Corporate Operations</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">Visibility</label>
              <select
                value={visibility}
                onChange={(e) => {
                  setVisibility(e.target.value as any);
                  setHasUnsavedChanges(true);
                }}
                className="w-full text-xs rounded border border-slate-200 p-2 bg-white"
              >
                <option value="company_wide">Company Wide (All internal users)</option>
                <option value="team_only">Team Only</option>
                <option value="restricted">Restricted (Privileged Operations only)</option>
                <option value="private">Private (Author only)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">Tags (comma-separated)</label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => {
                  setTagsInput(e.target.value);
                  setHasUnsavedChanges(true);
                }}
                placeholder="django, postgres, api, security"
                className="w-full text-xs rounded border border-slate-200 px-3 py-1.5"
              />
            </div>

            <div className="pt-2">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => {
                    setIsPinned(e.target.checked);
                    setHasUnsavedChanges(true);
                  }}
                  className="rounded border-slate-300 text-[#0062E3]"
                />
                <span>Pin to top of knowledge explorer</span>
              </label>
            </div>
          </PanelCard>

          {/* Type-Specific Properties */}
          {recordType === 'api_ref' && (
            <PanelCard className="p-5 space-y-3 bg-blue-50/40 border-blue-200">
              <h4 className="text-xs font-semibold uppercase text-blue-900">API Endpoint Properties</h4>
              <div className="space-y-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-700">HTTP Method</label>
                  <select
                    value={metaApiMethod}
                    onChange={(e) => setMetaApiMethod(e.target.value)}
                    className="w-full text-xs rounded border border-slate-200 p-1.5 bg-white font-mono"
                  >
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                    <option value="PATCH">PATCH</option>
                    <option value="PUT">PUT</option>
                    <option value="DELETE">DELETE</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-700">URL Route</label>
                  <input
                    type="text"
                    value={metaApiEndpoint}
                    onChange={(e) => setMetaApiEndpoint(e.target.value)}
                    placeholder="/api/v1/products/"
                    className="w-full text-xs font-mono rounded border border-slate-200 px-2 py-1 bg-white"
                  />
                </div>
              </div>
            </PanelCard>
          )}

          {recordType === 'decision' && (
            <PanelCard className="p-5 space-y-3 bg-indigo-50/40 border-indigo-200">
              <h4 className="text-xs font-semibold uppercase text-indigo-900">ADR Properties</h4>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-700">Decision Status</label>
                <select
                  value={metaAdrStatus}
                  onChange={(e) => setMetaAdrStatus(e.target.value)}
                  className="w-full text-xs rounded border border-slate-200 p-1.5 bg-white"
                >
                  <option value="Proposed">Proposed</option>
                  <option value="Accepted">Accepted</option>
                  <option value="Rejected">Rejected</option>
                  <option value="Superseded">Superseded</option>
                  <option value="Deprecated">Deprecated</option>
                </select>
              </div>
            </PanelCard>
          )}

          {recordType === 'incident' && (
            <PanelCard className="p-5 space-y-3 bg-rose-50/40 border-rose-200">
              <h4 className="text-xs font-semibold uppercase text-rose-900">Incident Severity</h4>
              <div className="space-y-1">
                <select
                  value={metaSeverity}
                  onChange={(e) => setMetaSeverity(e.target.value)}
                  className="w-full text-xs rounded border border-slate-200 p-1.5 bg-white"
                >
                  <option value="Critical">Critical (Production Service Down)</option>
                  <option value="High">High (Core Feature Impaired)</option>
                  <option value="Medium">Medium (Partial Non-Critical Bug)</option>
                  <option value="Low">Low (Cosmetic / Minor Glitch)</option>
                </select>
              </div>
            </PanelCard>
          )}
        </div>
      </div>
    </div>
  );
};

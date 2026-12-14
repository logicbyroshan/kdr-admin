import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  History,
  Layers,
  Paperclip,
  ShieldAlert,
  ShieldCheck,
  Star,
  Tag,
  User,
} from 'lucide-react';
import { KMArticle, KMRevision } from './types';
import { PanelButton, PanelCard, StatusBadge } from '../../components/ui/Primitives';

let mermaidInitialized = false;

interface KMReaderProps {
  article: KMArticle;
  onEdit: () => void;
  onPublish: () => void;
  onUnpublish: () => void;
  onVerify: (days: number) => void;
  onToggleFavorite: () => void;
  onSelectRelated: (slug: string) => void;
  onRestoreRevision: (revId: number) => void | Promise<void>;
  onCompareRevisions: (v1: number, v2: number) => void | Promise<{ v1: KMRevision; v2: KMRevision } | void>;
}

export const KMReader: React.FC<KMReaderProps> = ({
  article,
  onEdit,
  onPublish,
  onUnpublish,
  onVerify,
  onToggleFavorite,
  onSelectRelated,
  onRestoreRevision,
  onCompareRevisions,
}) => {
  const [activeTab, setActiveTab] = useState<'content' | 'revisions' | 'relationships'>('content');
  const [copiedCodeIdx, setCopiedCodeIdx] = useState<number | null>(null);
  const [verifyDays, setVerifyDays] = useState(90);
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [selectedV1, setSelectedV1] = useState<number | null>(null);
  const [selectedV2, setSelectedV2] = useState<number | null>(null);
  const [compareData, setCompareData] = useState<{ v1: KMRevision; v2: KMRevision } | null>(null);

  const contentToRender = article.published_content || article.draft_content || '';

  const copyCode = (code: string, idx: number) => {
    navigator.clipboard.writeText(code);
    setCopiedCodeIdx(idx);
    setTimeout(() => setCopiedCodeIdx(null), 2000);
  };

  // Helper to render markdown blocks
  const renderMarkdownBlocks = (text: string) => {
    const lines = text.split('\n');
    const elements: React.ReactNode[] = [];
    let inCodeBlock = false;
    let codeLanguage = '';
    let codeBuffer: string[] = [];
    let codeBlockIdx = 0;

    let inTable = false;
    let tableBuffer: string[] = [];

    const flushCodeBlock = () => {
      const codeString = codeBuffer.join('\n');
      const idx = codeBlockIdx++;
      if (codeLanguage === 'mermaid') {
        elements.push(
          <MermaidDiagram key={`mermaid-${idx}`} code={codeString} />
        );
      } else {
        elements.push(
          <div key={`code-${idx}`} className="my-4 rounded-lg overflow-hidden border border-slate-800 bg-[#0B1120] text-slate-100 shadow-sm">
            <div className="flex items-center justify-between px-4 py-1.5 bg-[#030712] border-b border-slate-800 text-[11px] font-mono text-slate-400">
              <span className="uppercase">{codeLanguage || 'text'}</span>
              <button
                type="button"
                onClick={() => copyCode(codeString, idx)}
                className="flex items-center gap-1 hover:text-white transition-colors"
              >
                {copiedCodeIdx === idx ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCodeIdx === idx ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <pre className="p-4 text-xs font-mono overflow-x-auto leading-relaxed">
              <code>{codeString}</code>
            </pre>
          </div>
        );
      }
      codeBuffer = [];
      inCodeBlock = false;
      codeLanguage = '';
    };

    const flushTable = () => {
      if (tableBuffer.length < 2) {
        tableBuffer = [];
        inTable = false;
        return;
      }
      const headerLine = tableBuffer[0];
      const rowLines = tableBuffer.slice(2);
      const headers = headerLine
        .split('|')
        .map((h) => h.trim())
        .filter(Boolean);

      elements.push(
        <div key={`table-${elements.length}`} className="my-5 overflow-x-auto border border-slate-200 rounded-lg shadow-2xs">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                {headers.map((h, i) => (
                  <th key={i} className="py-2.5 px-3.5 border-r border-slate-200 last:border-r-0">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rowLines.map((row, rIdx) => {
                const cells = row
                  .split('|')
                  .map((c) => c.trim())
                  .filter(Boolean);
                return (
                  <tr key={rIdx} className="hover:bg-slate-50/50 transition-colors">
                    {cells.map((cell, cIdx) => (
                      <td key={cIdx} className="py-2.5 px-3.5 text-slate-700 border-r border-slate-200 last:border-r-0">
                        {cell}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      );
      tableBuffer = [];
      inTable = false;
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // Code blocks
      if (line.trim().startsWith('```')) {
        if (inCodeBlock) {
          flushCodeBlock();
        } else {
          inCodeBlock = true;
          codeLanguage = line.trim().replace(/^```/, '').trim();
        }
        continue;
      }

      if (inCodeBlock) {
        codeBuffer.push(line);
        continue;
      }

      // Tables
      if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
        inTable = true;
        tableBuffer.push(line);
        continue;
      } else if (inTable) {
        flushTable();
      }

      // Callouts [!NOTE], [!WARNING], [!IMPORTANT], [!TIP]
      if (line.trim().startsWith('> [!NOTE]') || line.trim().startsWith('> [!TIP]')) {
        const textContent = line.replace(/^>\s*\[!(NOTE|TIP)\]\s*/, '');
        elements.push(
          <div key={`callout-${i}`} className="my-4 p-4 rounded-lg bg-blue-50/80 border border-blue-200/90 text-blue-900 text-xs sm:text-sm flex items-start gap-3">
            <BookOpen className="w-5 h-5 text-[#0062E3] shrink-0 mt-0.5" />
            <div className="leading-relaxed">{textContent}</div>
          </div>
        );
        continue;
      }
      if (line.trim().startsWith('> [!WARNING]') || line.trim().startsWith('> [!CAUTION]')) {
        const textContent = line.replace(/^>\s*\[!(WARNING|CAUTION)\]\s*/, '');
        elements.push(
          <div key={`callout-${i}`} className="my-4 p-4 rounded-lg bg-amber-50/80 border border-amber-200/90 text-amber-900 text-xs sm:text-sm flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="leading-relaxed">{textContent}</div>
          </div>
        );
        continue;
      }
      if (line.trim().startsWith('> [!IMPORTANT]')) {
        const textContent = line.replace(/^>\s*\[!IMPORTANT\]\s*/, '');
        elements.push(
          <div key={`callout-${i}`} className="my-4 p-4 rounded-lg bg-rose-50/80 border border-rose-200/90 text-rose-900 text-xs sm:text-sm flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="leading-relaxed font-medium">{textContent}</div>
          </div>
        );
        continue;
      }

      // Headings
      if (line.startsWith('# ')) {
        elements.push(
          <h1 key={`h1-${i}`} className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-7 mb-3 border-b border-slate-200 pb-2">
            {line.replace('# ', '')}
          </h1>
        );
        continue;
      }
      if (line.startsWith('## ')) {
        elements.push(
          <h2 key={`h2-${i}`} className="text-lg sm:text-xl font-semibold text-slate-900 tracking-tight mt-6 mb-2.5">
            {line.replace('## ', '')}
          </h2>
        );
        continue;
      }
      if (line.startsWith('### ')) {
        elements.push(
          <h3 key={`h3-${i}`} className="text-sm sm:text-base font-semibold text-slate-900 mt-5 mb-2">
            {line.replace('### ', '')}
          </h3>
        );
        continue;
      }

      // Blockquotes
      if (line.startsWith('> ')) {
        elements.push(
          <blockquote key={`quote-${i}`} className="border-l-4 border-slate-300 pl-4 py-1 my-3 text-slate-600 italic text-xs sm:text-sm leading-relaxed">
            {line.replace('> ', '')}
          </blockquote>
        );
        continue;
      }

      // Bullet lists
      if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
        elements.push(
          <li key={`li-${i}`} className="ml-5 list-disc text-xs sm:text-sm text-slate-700 leading-relaxed my-1">
            {line.trim().replace(/^[-*]\s+/, '')}
          </li>
        );
        continue;
      }

      // Paragraphs
      if (line.trim().length > 0) {
        elements.push(
          <p key={`p-${i}`} className="text-xs sm:text-sm text-slate-700 leading-relaxed my-2.5">
            {line}
          </p>
        );
      }
    }

    if (inCodeBlock) flushCodeBlock();
    if (inTable) flushTable();

    return elements;
  };

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <PanelCard className="p-6">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
          <div className="space-y-2.5 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded text-[11px] font-mono uppercase tracking-wider bg-blue-50 text-[#0062E3] border border-blue-200">
                {article.record_type_display || article.record_type}
              </span>
              {article.product_slug && (
                <span className="px-2.5 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200 capitalize">
                  {article.product_slug.replace(/_/g, ' ')}
                </span>
              )}
              <StatusBadge status={article.status} />
              {article.is_verified ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                  <Clock className="w-3.5 h-3.5" />
                  Review Pending
                </span>
              )}
              <span className="px-2 py-0.5 rounded text-[11px] font-mono text-slate-500 bg-slate-50 border border-slate-200">
                v{article.version}
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug">
              {article.title}
            </h1>

            {article.summary && (
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {article.summary}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-slate-400" />
                Author: {article.author_username || 'Admin'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                Updated {article.updated_at ? article.updated_at.slice(0, 10) : 'Recent'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-slate-400" />
                {article.view_count || 1} views
              </span>
              <span className="inline-flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                {article.word_count || 0} words
              </span>
            </div>
          </div>

          {/* Action Button Strip */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <PanelButton
              variant="secondary"
              size="sm"
              onClick={onToggleFavorite}
              title="Bookmark Article"
            >
              <Star className={`w-3.5 h-3.5 ${article.is_favorited ? 'fill-amber-400 text-amber-400' : ''}`} />
              <span>{article.is_favorited ? 'Favorited' : 'Favorite'}</span>
            </PanelButton>

            <PanelButton
              variant="secondary"
              size="sm"
              onClick={() => setShowVerifyModal(true)}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Verify</span>
            </PanelButton>

            {article.status === 'published' ? (
              <PanelButton variant="secondary" size="sm" onClick={onUnpublish}>
                Unpublish
              </PanelButton>
            ) : (
              <PanelButton variant="primary" size="sm" onClick={onPublish}>
                Publish
              </PanelButton>
            )}

            <PanelButton variant="primary" size="sm" onClick={onEdit}>
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Draft</span>
            </PanelButton>
          </div>
        </div>

        {/* Tab switcher */}
        <div className="flex items-center gap-2 border-t border-slate-100 pt-4 mt-5">
          <button
            type="button"
            onClick={() => setActiveTab('content')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              activeTab === 'content'
                ? 'bg-[#0062E3] text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            Article Body
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('revisions')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5 ${
              activeTab === 'revisions'
                ? 'bg-[#0062E3] text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Revisions ({article.revisions?.length || 1})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('relationships')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5 ${
              activeTab === 'relationships'
                ? 'bg-[#0062E3] text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>
              Relationships ({(article.outgoing_relationships?.length || 0) + (article.incoming_relationships?.length || 0)})
            </span>
          </button>
        </div>
      </PanelCard>

      {/* Main Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3">
          {activeTab === 'content' && (
            <PanelCard className="p-7 sm:p-9 prose prose-slate max-w-none">
              {article.status === 'draft' && (
                <div className="mb-6 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-600" />
                    Viewing unpublished draft. Click Publish when approved.
                  </span>
                  <PanelButton variant="primary" size="sm" onClick={onPublish}>
                    Publish Version
                  </PanelButton>
                </div>
              )}
              <div className="article-rendered-body">
                {renderMarkdownBlocks(contentToRender)}
              </div>
            </PanelCard>
          )}

          {activeTab === 'revisions' && (
            <PanelCard className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Immutable Version History</h3>
                  <p className="text-xs text-slate-500">Every change snapshot is preserved. You can compare any two versions or restore an older snapshot.</p>
                </div>
                {selectedV1 && selectedV2 && (
                  <PanelButton
                    variant="primary"
                    size="sm"
                    onClick={async () => {
                      const res = await onCompareRevisions(selectedV1, selectedV2);
                      if (res) setCompareData(res);
                    }}
                  >
                    Compare v{selectedV1} vs v{selectedV2}
                  </PanelButton>
                )}
              </div>

              {compareData && (
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">
                      Diff Comparison: v{compareData.v1.version} vs v{compareData.v2.version}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCompareData(null)}
                      className="text-[11px] text-[#0062E3] hover:underline"
                    >
                      Close Comparison
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="bg-white p-3 rounded border border-slate-200 space-y-1">
                      <div className="text-[11px] font-mono font-semibold text-slate-700">
                        v{compareData.v1.version} — {compareData.v1.title}
                      </div>
                      <pre className="text-[11px] font-mono whitespace-pre-wrap text-slate-600 max-h-64 overflow-y-auto">
                        {compareData.v1.content}
                      </pre>
                    </div>
                    <div className="bg-white p-3 rounded border border-slate-200 space-y-1">
                      <div className="text-[11px] font-mono font-semibold text-[#0062E3]">
                        v{compareData.v2.version} — {compareData.v2.title}
                      </div>
                      <pre className="text-[11px] font-mono whitespace-pre-wrap text-slate-600 max-h-64 overflow-y-auto">
                        {compareData.v2.content}
                      </pre>
                    </div>
                  </div>
                </div>
              )}

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                {(article.revisions || []).map((rev) => (
                  <div key={rev.id} className="p-4 bg-white hover:bg-slate-50/60 transition-colors flex items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[#0062E3] bg-blue-50 px-2 py-0.5 rounded">
                          v{rev.version}
                        </span>
                        <span className="text-xs font-medium text-slate-900">{rev.title}</span>
                        {rev.version === article.version && (
                          <span className="text-[10px] uppercase font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded">
                            Current Active
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        {rev.change_summary || 'No change description provided'}
                      </p>
                      <div className="text-[11px] text-slate-400">
                        Recorded on {rev.created_at ? rev.created_at.slice(0, 16).replace('T', ' ') : 'N/A'} by {rev.created_by_username || 'System'}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!selectedV1) setSelectedV1(rev.version);
                          else if (!selectedV2 && selectedV1 !== rev.version) setSelectedV2(rev.version);
                          else {
                            setSelectedV1(rev.version);
                            setSelectedV2(null);
                          }
                        }}
                        className={`text-xs px-2.5 py-1 rounded border transition-colors ${
                          selectedV1 === rev.version || selectedV2 === rev.version
                            ? 'bg-blue-50 border-[#0062E3] text-[#0062E3]'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {selectedV1 === rev.version ? 'Select V1 ✓' : selectedV2 === rev.version ? 'Select V2 ✓' : 'Select Diff'}
                      </button>

                      {rev.version !== article.version && (
                        <PanelButton
                          variant="secondary"
                          size="sm"
                          onClick={() => onRestoreRevision(rev.id)}
                        >
                          Restore
                        </PanelButton>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </PanelCard>
          )}

          {activeTab === 'relationships' && (
            <PanelCard className="p-6 space-y-6">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Semantic Knowledge Graph</h3>
                <p className="text-xs text-slate-500">Connected technical records, dependent APIs, database models, and deployment runbooks.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                  <h4 className="text-xs font-semibold uppercase text-slate-500 tracking-wider">Outgoing Dependencies</h4>
                  {article.outgoing_relationships && article.outgoing_relationships.length > 0 ? (
                    <div className="space-y-2">
                      {article.outgoing_relationships.map((rel) => (
                        <div
                          key={rel.id}
                          onClick={() => rel.source_slug && onSelectRelated(rel.source_slug)}
                          className="p-3 bg-white rounded border border-slate-200 hover:border-blue-400 cursor-pointer transition-all space-y-1"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono text-[10px] text-[#0062E3] uppercase bg-blue-50 px-1.5 py-0.5 rounded">
                              {rel.relationship_type.replace(/_/g, ' ')}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                          </div>
                          <div className="text-xs font-semibold text-slate-900">{rel.target_article_title}</div>
                          {rel.notes && <p className="text-[11px] text-slate-500">{rel.notes}</p>}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-400 italic py-4 text-center">No outgoing relationships linked.</div>
                  )}
                </div>

                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                  <h4 className="text-xs font-semibold uppercase text-slate-500 tracking-wider">Incoming References</h4>
                  {article.incoming_relationships && article.incoming_relationships.length > 0 ? (
                    <div className="space-y-2">
                      {article.incoming_relationships.map((rel) => (
                        <div
                          key={rel.id}
                          onClick={() => rel.source_slug && onSelectRelated(rel.source_slug)}
                          className="p-3 bg-white rounded border border-slate-200 hover:border-blue-400 cursor-pointer transition-all space-y-1"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono text-[10px] text-emerald-700 uppercase bg-emerald-50 px-1.5 py-0.5 rounded">
                              Referenced by
                            </span>
                            <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                          </div>
                          <div className="text-xs font-semibold text-slate-900">{rel.source_article_title}</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-400 italic py-4 text-center">No incoming references linked.</div>
                  )}
                </div>
              </div>
            </PanelCard>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-5">
          {/* Metadata Card */}
          <PanelCard className="p-5 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Record Details</h3>
            <div className="space-y-3 text-xs">
              <div>
                <span className="text-slate-400 block text-[11px]">Collection</span>
                <span className="text-slate-900 font-medium">{article.collection_name || 'Root Collection'}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Visibility</span>
                <span className="text-slate-900 capitalize font-medium">{article.visibility.replace(/_/g, ' ')}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Verified Schedule</span>
                <span className="text-slate-900 font-medium">
                  {article.next_review_at ? `Next review: ${article.next_review_at.slice(0, 10)}` : 'Periodic check'}
                </span>
              </div>
              {article.tags && article.tags.length > 0 && (
                <div>
                  <span className="text-slate-400 block text-[11px] mb-1.5">Tags</span>
                  <div className="flex flex-wrap gap-1.5">
                    {article.tags.map((t, i) => (
                      <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] bg-slate-100 text-slate-700">
                        <Tag className="w-3 h-3 text-slate-400" />
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </PanelCard>

          {/* Attachments Card */}
          <PanelCard className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Attached Files</h3>
              <Paperclip className="w-3.5 h-3.5 text-slate-400" />
            </div>
            {article.attachments && article.attachments.length > 0 ? (
              <div className="space-y-2">
                {article.attachments.map((doc) => (
                  <a
                    key={doc.id}
                    href={doc.file}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2.5 rounded bg-slate-50 hover:bg-slate-100 border border-slate-200 block text-xs space-y-0.5 transition-colors"
                  >
                    <div className="font-medium text-slate-900 truncate">{doc.title}</div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      {doc.file_type.toUpperCase()} • {(doc.file_size / 1024).toFixed(1)} KB
                    </div>
                  </a>
                ))}
              </div>
            ) : (
              <div className="text-xs text-slate-400 italic">No file attachments linked.</div>
            )}
          </PanelCard>
        </div>
      </div>

      {/* Verification Modal */}
      {showVerifyModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-sm w-full p-6 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Verify Technical Accuracy
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Confirm that you have reviewed this record against actual production code or configuration. Choose the interval for next scheduled review reminder.
            </p>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">Next Review In</label>
              <select
                value={verifyDays}
                onChange={(e) => setVerifyDays(Number(e.target.value))}
                className="w-full text-xs rounded border border-slate-200 p-2 bg-white"
              >
                <option value={30}>30 Days (Active Sprint)</option>
                <option value={60}>60 Days (Bi-monthly)</option>
                <option value={90}>90 Days (Quarterly Standard)</option>
                <option value={180}>180 Days (Semi-annual)</option>
                <option value={365}>1 Year (Annual Architecture)</option>
              </select>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <PanelButton variant="secondary" size="sm" onClick={() => setShowVerifyModal(false)}>
                Cancel
              </PanelButton>
              <PanelButton
                variant="primary"
                size="sm"
                onClick={() => {
                  onVerify(verifyDays);
                  setShowVerifyModal(false);
                }}
              >
                Confirm Verification
              </PanelButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Sub-component for rendering Mermaid diagrams with React error boundary
const MermaidDiagram: React.FC<{ code: string }> = ({ code }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const id = `mermaid-${Math.random().toString(36).substring(2, 9)}`;

    import('mermaid')
      .then(({ default: mermaid }) => {
        if (!mermaidInitialized) {
          mermaid.initialize({
            startOnLoad: false,
            theme: 'neutral',
            securityLevel: 'strict',
            fontFamily: '"Space Grotesk", system-ui, sans-serif',
          });
          mermaidInitialized = true;
        }
        return mermaid.render(id, code);
      })
      .then(({ svg }) => {
        if (mounted) {
          setSvg(svg);
          setError(null);
        }
      })
      .catch((err) => {
        if (mounted) {
          console.warn('Mermaid render error:', err);
          setError('Failed to render diagram syntax.');
        }
      });

    return () => {
      mounted = false;
    };
  }, [code]);

  if (error) {
    return (
      <div className="my-4 p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-mono">
        <div className="font-semibold mb-1">Diagram Syntax Error</div>
        <pre className="overflow-x-auto">{code}</pre>
      </div>
    );
  }

  return (
    <div className="my-5 p-5 rounded-lg border border-slate-200 bg-white shadow-2xs overflow-x-auto text-center">
      <div
        ref={containerRef}
        dangerouslySetInnerHTML={{ __html: svg }}
        className="inline-block max-w-full [&_svg]:max-w-full [&_svg]:h-auto"
      />
    </div>
  );
};

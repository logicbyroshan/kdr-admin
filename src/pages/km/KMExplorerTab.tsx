import React, { useState } from 'react';
import {
  BookOpen,
  Clock,
  Copy,
  Edit3,
  Folder,
  Grid,
  List as ListIcon,
  Pin,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { KMArticle, KMCollection } from './types';
import { EmptyState, PanelButton, PanelCard, StatusBadge } from '../../components/ui/Primitives';

interface KMExplorerTabProps {
  articles: KMArticle[];
  collections: KMCollection[];
  loading?: boolean;
  selectedCollection: number | null;
  onSelectCollection: (id: number | null) => void;
  onOpenArticle: (slug: string) => void;
  onEditArticle: (article: KMArticle) => void;
  onDuplicateArticle: (id: number) => void;
  onDeleteArticle: (id: number) => void;
  onNewArticle: () => void;
}

export const KMExplorerTab: React.FC<KMExplorerTabProps> = ({
  articles,
  collections,
  selectedCollection,
  onSelectCollection,
  onOpenArticle,
  onEditArticle,
  onDuplicateArticle,
  onDeleteArticle,
  onNewArticle,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [recordTypeFilter, setRecordTypeFilter] = useState<string>('all');
  const [productFilter, setProductFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [verifiedFilter, setVerifiedFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  const filteredArticles = articles.filter((art) => {
    if (selectedCollection && art.collection !== selectedCollection) return false;
    if (recordTypeFilter !== 'all' && art.record_type !== recordTypeFilter) return false;
    if (productFilter !== 'all' && art.product_slug !== productFilter) return false;
    if (statusFilter !== 'all' && art.status !== statusFilter) return false;
    if (verifiedFilter === 'verified' && !art.is_verified) return false;
    if (verifiedFilter === 'unverified' && art.is_verified) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = art.title.toLowerCase().includes(q);
      const matchSummary = art.summary.toLowerCase().includes(q);
      const matchTag = art.tags.some((t) => t.toLowerCase().includes(q));
      if (!matchTitle && !matchSummary && !matchTag) return false;
    }
    return true;
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
      {/* Left Sidebar: Collections & Hierarchies */}
      <div className="space-y-4">
        <PanelCard className="p-4 space-y-2">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Knowledge Spaces
            </span>
            <span className="text-[11px] font-mono text-slate-400">{collections.length} categories</span>
          </div>

          <div className="space-y-1">
            <button
              type="button"
              onClick={() => onSelectCollection(null)}
              className={`w-full text-left px-3 py-2 rounded-md text-xs font-medium flex items-center justify-between transition-colors ${
                selectedCollection === null
                  ? 'bg-[#0062E3] text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center gap-2">
                <BookOpen className="w-3.5 h-3.5" />
                <span>All Knowledge Records</span>
              </div>
              <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded ${
                selectedCollection === null ? 'bg-blue-700 text-white' : 'bg-slate-200 text-slate-700'
              }`}>
                {articles.length}
              </span>
            </button>

            {collections.map((col) => (
              <button
                key={col.id}
                type="button"
                onClick={() => onSelectCollection(col.id)}
                className={`w-full text-left px-3 py-2 rounded-md text-xs font-medium flex items-center justify-between transition-colors ${
                  selectedCollection === col.id
                    ? 'bg-[#0062E3] text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  <Folder className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{col.name}</span>
                </div>
                <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded ${
                  selectedCollection === col.id ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600'
                }`}>
                  {col.articles_count}
                </span>
              </button>
            ))}
          </div>
        </PanelCard>
      </div>

      {/* Main Content Area */}
      <div className="lg:col-span-3 space-y-4">
        {/* Filtering Toolbar */}
        <PanelCard className="p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by title, summary, or tag (e.g. CardFlow, Nginx, PostgreSQL)..."
                className="w-full text-xs pl-9 pr-3 py-2 rounded-md border border-slate-200 focus:outline-none focus:border-[#0062E3]"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-1 border border-slate-200 rounded p-0.5 bg-slate-50">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 rounded ${viewMode === 'grid' ? 'bg-white shadow-2xs text-[#0062E3]' : 'text-slate-500'}`}
                  title="Grid View"
                >
                  <Grid className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`p-1.5 rounded ${viewMode === 'table' ? 'bg-white shadow-2xs text-[#0062E3]' : 'text-slate-500'}`}
                  title="Table View"
                >
                  <ListIcon className="w-3.5 h-3.5" />
                </button>
              </div>

              <PanelButton variant="primary" size="sm" onClick={onNewArticle}>
                <Plus className="w-3.5 h-3.5" />
                <span>New Record</span>
              </PanelButton>
            </div>
          </div>

          {/* Sub-Filters Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-slate-100 text-xs">
            <select
              value={recordTypeFilter}
              onChange={(e) => setRecordTypeFilter(e.target.value)}
              className="text-xs rounded border border-slate-200 p-1.5 bg-white text-slate-700"
            >
              <option value="all">All Record Types</option>
              <option value="tech_doc">Technical Docs</option>
              <option value="architecture">Architecture Specs</option>
              <option value="api_ref">API References</option>
              <option value="infrastructure">Infrastructure</option>
              <option value="deployment">Deployments</option>
              <option value="sop">SOPs</option>
              <option value="troubleshooting">Troubleshooting</option>
              <option value="incident">Incidents</option>
              <option value="decision">ADRs</option>
              <option value="config">Config Registry</option>
            </select>

            <select
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value)}
              className="text-xs rounded border border-slate-200 p-1.5 bg-white text-slate-700"
            >
              <option value="all">All Products</option>
              <option value="cardflow">CardFlow</option>
              <option value="vidyaflow">VidyaFlow</option>
              <option value="printflow">PrintFlow</option>
              <option value="eazeflow">EazeFlow</option>
              <option value="infrastructure">Infrastructure</option>
              <option value="corporate">Corporate</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs rounded border border-slate-200 p-1.5 bg-white text-slate-700"
            >
              <option value="all">All Statuses</option>
              <option value="published">Published</option>
              <option value="draft">Drafts</option>
              <option value="in_review">In Review</option>
            </select>

            <select
              value={verifiedFilter}
              onChange={(e) => setVerifiedFilter(e.target.value)}
              className="text-xs rounded border border-slate-200 p-1.5 bg-white text-slate-700"
            >
              <option value="all">Verification: All</option>
              <option value="verified">Verified Only</option>
              <option value="unverified">Unverified Only</option>
            </select>
          </div>
        </PanelCard>

        {/* Article Cards Grid */}
        {filteredArticles.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="w-5 h-5 text-slate-400" />}
            title="No Knowledge Records Found"
            description="No articles match your selected collection or filter criteria. Create a new record or adjust your filters."
            action={
              <PanelButton variant="primary" size="sm" onClick={onNewArticle}>
                <Plus className="w-3.5 h-3.5" />
                Create New Knowledge Record
              </PanelButton>
            }
          />
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredArticles.map((art) => (
              <PanelCard
                key={art.id}
                className="p-5 hover:border-blue-300 hover:shadow-xs transition-all flex flex-col justify-between group space-y-3 cursor-pointer"
                onClick={() => onOpenArticle(art.slug)}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[10px] uppercase font-semibold px-2 py-0.5 rounded bg-blue-50 text-[#0062E3]">
                        {art.record_type_display}
                      </span>
                      {art.product_slug && (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700 capitalize">
                          {art.product_slug.replace(/_/g, ' ')}
                        </span>
                      )}
                      {art.is_pinned && <Pin className="w-3 h-3 text-[#0062E3]" fill="#0062E3" />}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] text-slate-400">v{art.version}</span>
                      <StatusBadge status={art.status} />
                    </div>
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 group-hover:text-[#0062E3] transition-colors line-clamp-1">
                    {art.title}
                  </h3>

                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                    {art.summary || 'Detailed technical documentation and implementation specification.'}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                  <div className="flex items-center gap-2">
                    {art.is_verified ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <ShieldCheck className="w-3 h-3" />
                        Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                        <Clock className="w-3 h-3" />
                        Needs Review
                      </span>
                    )}
                    <span>•</span>
                    <span>{art.word_count || 0} words</span>
                  </div>

                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => onEditArticle(art)}
                      className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-slate-800"
                      title="Edit Draft"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateArticle(art.id)}
                      className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-slate-800"
                      title="Duplicate"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`Are you sure you want to delete "${art.title}"?`)) {
                          onDeleteArticle(art.id);
                        }
                      }}
                      className="p-1 hover:bg-rose-50 rounded text-slate-400 hover:text-rose-600"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </PanelCard>
            ))}
          </div>
        ) : (
          /* Table View */
          <PanelCard className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                    <th className="py-2.5 px-4">Title</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Product</th>
                    <th className="py-2.5 px-3">Version</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Verification</th>
                    <th className="py-2.5 px-3">Updated</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredArticles.map((art) => (
                    <tr
                      key={art.id}
                      onClick={() => onOpenArticle(art.slug)}
                      className="hover:bg-slate-50/70 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 hover:text-[#0062E3] truncate max-w-xs">
                          {art.title}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate max-w-xs">{art.summary}</div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] uppercase text-[#0062E3]">
                        {art.record_type_display}
                      </td>
                      <td className="py-3 px-3 text-slate-600 capitalize">
                        {art.product_slug ? art.product_slug.replace(/_/g, ' ') : '-'}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-500">v{art.version}</td>
                      <td className="py-3 px-3">
                        <StatusBadge status={art.status} />
                      </td>
                      <td className="py-3 px-3">
                        {art.is_verified ? (
                          <span className="text-emerald-700 flex items-center gap-1 font-medium text-[11px]">
                            <ShieldCheck className="w-3.5 h-3.5" /> Verified
                          </span>
                        ) : (
                          <span className="text-amber-700 flex items-center gap-1 font-medium text-[11px]">
                            <Clock className="w-3.5 h-3.5" /> Pending
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-400">
                        {art.updated_at ? art.updated_at.slice(0, 10) : 'Recent'}
                      </td>
                      <td className="py-3 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onEditArticle(art)}
                            className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-slate-800"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicateArticle(art.id)}
                            className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-slate-800"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </PanelCard>
        )}
      </div>
    </div>
  );
};

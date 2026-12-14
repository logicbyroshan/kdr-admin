import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Image as ImageIcon, RefreshCw, Search, Trash2, Upload } from 'lucide-react';
import { panelApi } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { KDRConfirmDialog, KDRInput, KDRSelect } from '../components/ui/FormControls';
import { AlertBanner, EmptyState, PageHeader, PanelButton, PanelCard } from '../components/ui/Primitives';

interface MediaItem {
  id: number;
  title: string;
  slug: string;
  public_url: string;
  media_type: string;
  mime_type: string;
  alt_text: string;
  description: string;
  width: number | null;
  height: number | null;
  file_size: number;
  reference_count: number;
}

export const MediaLibraryPage: React.FC = () => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [unusedOnly, setUnusedOnly] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadAlt, setUploadAlt] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [deleteDialog, setDeleteDialog] = useState<{
    asset: MediaItem;
    force: boolean;
    refsText?: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { data: assets = [], isLoading } = useQuery({
    queryKey: ['panel-media', search, typeFilter, unusedOnly],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (search) p.set('q', search);
      if (typeFilter) p.set('media_type', typeFilter);
      if (unusedOnly) p.set('unused', 'true');
      return (await panelApi.get<MediaItem[]>(`/media/?${p.toString()}`)).data;
    },
  });

  const uploadMedia = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Select a file first.');
      const fd = new FormData();
      const baseSlug =
        (uploadTitle || file.name.split('.')[0])
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') +
        '-' +
        Date.now().toString().slice(-4);
      fd.append('title', uploadTitle || file.name);
      fd.append('slug', baseSlug);
      fd.append('alt_text', uploadAlt);
      fd.append('file', file);
      return panelApi.post('/media/', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
    },
    onSuccess: () => {
      setFile(null);
      setUploadTitle('');
      setUploadAlt('');
      setFeedback('Media asset validated and uploaded.');
      qc.invalidateQueries({ queryKey: ['panel-media'] });
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      setFeedback(`Upload rejected: ${JSON.stringify(e.response?.data || e.message || 'Invalid file')}`);
    },
  });

  const confirmDelete = async () => {
    if (!deleteDialog) return;
    setDeleting(true);
    try {
      const url = deleteDialog.force
        ? `/media/${deleteDialog.asset.id}/?force=true`
        : `/media/${deleteDialog.asset.id}/`;
      await panelApi.delete(url);
      setDeleteDialog(null);
      setFeedback(`Deleted asset "${deleteDialog.asset.title}".`);
      qc.invalidateQueries({ queryKey: ['panel-media'] });
    } catch (err: unknown) {
      const e = err as {
        response?: { status?: number; data?: { references?: Array<{ type: string; label: string }>; detail?: string } };
        message?: string;
      };
      if (e.response?.status === 409 && !deleteDialog.force) {
        const refs = (e.response.data?.references || []).map((r) => `${r.type}: ${r.label}`).join(', ');
        setDeleteDialog({
          asset: deleteDialog.asset,
          force: true,
          refsText: refs || 'existing CMS content',
        });
      } else {
        setDeleteDialog(null);
        setFeedback(`Delete error: ${e.response?.data?.detail || e.message}`);
      }
    } finally {
      setDeleting(false);
    }
  };

  const handleReplace = async (id: number, newFile: File) => {
    const fd = new FormData();
    fd.append('file', newFile);
    try {
      await panelApi.post(`/media/${id}/replace/`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setFeedback('Replaced underlying media file safely.');
      qc.invalidateQueries({ queryKey: ['panel-media'] });
    } catch (err: unknown) {
      const e = err as { response?: { data?: { detail?: string } }; message?: string };
      setFeedback(`Replace error: ${e.response?.data?.detail || e.message}`);
    }
  };

  const copyUrl = async (asset: MediaItem) => {
    try {
      await navigator.clipboard?.writeText(asset.public_url);
      setCopiedId(asset.id);
      setTimeout(() => setCopiedId((prev) => (prev === asset.id ? null : prev)), 1800);
    } catch {
      setFeedback(`Public URL: ${asset.public_url}`);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Media Library"
        badge={
          <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700">
            {assets.length} assets
          </span>
        }
      />

      {feedback && <AlertBanner message={feedback} onDismiss={() => setFeedback(null)} />}

      {can('media.manage') && (
        <PanelCard className="p-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-3">
              <KDRInput
                label="Asset Title"
                placeholder="Product screenshot / OG image"
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
              />
            </div>
            <div className="md:col-span-4">
              <KDRInput
                label="Alt Text"
                placeholder="Accessibility / SEO description"
                value={uploadAlt}
                onChange={(e) => setUploadAlt(e.target.value)}
              />
            </div>
            <div className="md:col-span-3 space-y-1">
              <label className="block text-[11px] font-medium text-slate-700">Image / Sanitized SVG</label>
              <input
                type="file"
                accept=".webp,.avif,.png,.jpg,.jpeg,.svg"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="w-full text-[11px] file:mr-2 file:py-1.5 file:px-2.5 file:rounded file:border-0 file:text-xs file:font-medium file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200"
              />
            </div>
            <div className="md:col-span-2">
              <PanelButton
                type="button"
                size="sm"
                className="w-full h-9"
                loading={uploadMedia.isPending}
                disabled={!file}
                onClick={() => uploadMedia.mutate()}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload</span>
              </PanelButton>
            </div>
          </div>
        </PanelCard>
      )}

      {/* Search & Filter */}
      <PanelCard className="p-3.5 flex flex-wrap items-center gap-3 text-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search media by title or alt text..."
            className="w-full h-9 pl-8 pr-3 rounded-md border border-slate-200 text-xs bg-white"
          />
        </div>
        <div className="w-44">
          <KDRSelect value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="">All Formats</option>
            <option value="image">Raster Images</option>
            <option value="svg">Sanitized SVGs</option>
          </KDRSelect>
        </div>
        <label className="inline-flex items-center gap-2 cursor-pointer px-2">
          <input type="checkbox" checked={unusedOnly} onChange={(e) => setUnusedOnly(e.target.checked)} />
          <span className="font-medium text-slate-700">Unused Only</span>
        </label>
      </PanelCard>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-6 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-52 bg-white border border-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : assets.length === 0 ? (
        <PanelCard>
          <EmptyState
            icon={<ImageIcon className="w-4 h-4" />}
            title="No matching media assets"
            description="Adjust filters or upload a new WebP, PNG, JPEG, AVIF, or SVG asset above."
          />
        </PanelCard>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-6 gap-4">
          {assets.map((asset) => (
            <PanelCard key={asset.id} className="overflow-hidden flex flex-col justify-between text-xs">
              <div className="h-36 bg-slate-100/80 border-b border-slate-100 flex items-center justify-center p-3 overflow-hidden">
                {asset.public_url ? (
                  <img
                    src={asset.public_url}
                    alt={asset.alt_text || asset.title}
                    className="max-h-full max-w-full object-contain"
                    loading="lazy"
                  />
                ) : (
                  <ImageIcon className="w-8 h-8 text-slate-300" />
                )}
              </div>
              <div className="p-3.5 space-y-2">
                <p className="font-semibold text-slate-900 truncate" title={asset.title}>
                  {asset.title}
                </p>
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                  <span>{asset.width && asset.height ? `${asset.width}×${asset.height}` : asset.media_type}</span>
                  <span>{Math.max(1, Math.round(asset.file_size / 1024))} KB</span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <span className="text-[11px] text-slate-500 tabular-nums">{asset.reference_count} refs</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => copyUrl(asset)}
                      className="p-1.5 rounded text-slate-500 hover:text-[#0062E3] hover:bg-blue-50"
                      title={copiedId === asset.id ? 'Copied URL' : 'Copy Public URL'}
                      aria-label="Copy Public URL"
                    >
                      {copiedId === asset.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {can('media.manage') && (
                      <label
                        className="p-1.5 rounded text-slate-500 hover:text-[#0062E3] hover:bg-blue-50 cursor-pointer"
                        title="Replace Asset File"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <input
                          type="file"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleReplace(asset.id, f);
                          }}
                        />
                      </label>
                    )}
                    {can('media.delete') && (
                      <button
                        type="button"
                        onClick={() => setDeleteDialog({ asset, force: false })}
                        className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        title="Delete Asset"
                        aria-label={`Delete ${asset.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </PanelCard>
          ))}
        </div>
      )}

      <KDRConfirmDialog
        isOpen={Boolean(deleteDialog)}
        title={deleteDialog?.force ? 'Asset Currently Referenced' : 'Delete Media Asset'}
        message={
          deleteDialog?.force
            ? `"${deleteDialog.asset.title}" is referenced by (${deleteDialog.refsText}). Deleting it may break live image embeds. Delete anyway?`
            : `Delete "${deleteDialog?.asset.title}" from Media Library?`
        }
        confirmLabel={deleteDialog?.force ? 'Force Delete' : 'Delete Asset'}
        danger
        loading={deleting}
        onCancel={() => setDeleteDialog(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
};

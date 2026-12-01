import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Image as ImageIcon, RefreshCw, Search, Trash2, Upload } from 'lucide-react';
import { panelApi } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PanelButton, PanelCard } from '../components/ui/Primitives';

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
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data: assets = [] } = useQuery({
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
      const baseSlug = (uploadTitle || file.name.split('.')[0])
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') + '-' + Date.now().toString().slice(-4);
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
      const e = err as { response?: { data?: unknown } };
      setFeedback(`Upload rejected: ${JSON.stringify(e.response?.data || 'Invalid file')}`);
    },
  });

  const handleDelete = async (asset: MediaItem) => {
    try {
      await panelApi.delete(`/media/${asset.id}/`);
      qc.invalidateQueries({ queryKey: ['panel-media'] });
    } catch (err: unknown) {
      const e = err as { response?: { status?: number; data?: { references?: Array<{ type: string; label: string }> } } };
      if (e.response?.status === 409) {
        const refs = (e.response.data?.references || []).map((r) => `${r.type}: ${r.label}`).join(', ');
        if (window.confirm(`Warning: "${asset.title}" is referenced by (${refs}). Delete anyway?`)) {
          await panelApi.delete(`/media/${asset.id}/?force=true`);
          qc.invalidateQueries({ queryKey: ['panel-media'] });
        }
      }
    }
  };

  const handleReplace = async (id: number, newFile: File) => {
    const fd = new FormData();
    fd.append('file', newFile);
    await panelApi.post(`/media/${id}/replace/`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
    setFeedback('Replaced underlying media file safely.');
    qc.invalidateQueries({ queryKey: ['panel-media'] });
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Media Library</h2>
        <p className="text-xs text-slate-500">
          Upload WebP, AVIF, PNG, JPEG, or sanitized SVGs with automatic dimension verification and reference-safe deletion.
        </p>
      </div>

      {can('media.manage') && (
        <PanelCard className="p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              placeholder="Asset Title"
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              className="px-3 py-1.5 rounded border border-slate-200 flex-1 min-w-[160px]"
            />
            <input
              type="text"
              placeholder="Alt Text (Accessibility / SEO)"
              value={uploadAlt}
              onChange={(e) => setUploadAlt(e.target.value)}
              className="px-3 py-1.5 rounded border border-slate-200 flex-1 min-w-[180px]"
            />
            <input
              type="file"
              accept=".webp,.avif,.png,.jpg,.jpeg,.svg"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="text-xs"
            />
            <PanelButton type="button" size="sm" disabled={!file || uploadMedia.isPending} onClick={() => uploadMedia.mutate()}>
              <Upload className="w-3.5 h-3.5" /> {uploadMedia.isPending ? 'Uploading...' : 'Upload Asset'}
            </PanelButton>
          </div>
          {feedback && <p className="text-[#0062E3] font-medium">{feedback}</p>}
        </PanelCard>
      )}

      {/* Search & Filter */}
      <PanelCard className="p-3.5 flex flex-wrap items-center gap-3 text-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search media by title or alt text..."
            className="w-full pl-8 pr-3 py-1.5 rounded border border-slate-200"
          />
        </div>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="px-3 py-1.5 rounded border border-slate-200 bg-white">
          <option value="">All Formats</option>
          <option value="image">Raster Images</option>
          <option value="svg">Sanitized SVGs</option>
        </select>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={unusedOnly} onChange={(e) => setUnusedOnly(e.target.checked)} />
          <span>Unused Only</span>
        </label>
      </PanelCard>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {assets.map((asset) => (
          <PanelCard key={asset.id} className="overflow-hidden flex flex-col justify-between text-xs">
            <div className="h-36 bg-slate-100 border-b border-slate-100 flex items-center justify-center p-3 overflow-hidden">
              {asset.public_url ? (
                <img src={asset.public_url} alt={asset.alt_text || asset.title} className="max-h-full max-w-full object-contain" />
              ) : (
                <ImageIcon className="w-8 h-8 text-slate-300" />
              )}
            </div>
            <div className="p-3.5 space-y-2">
              <p className="font-semibold text-slate-900 truncate" title={asset.title}>{asset.title}</p>
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                <span>{asset.width && asset.height ? `${asset.width}×${asset.height}` : asset.media_type}</span>
                <span>{Math.round(asset.file_size / 1024)} KB</span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-[11px] text-slate-500">{asset.reference_count} refs</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(asset.public_url)}
                    className="p-1 text-slate-500 hover:text-[#0062E3]"
                    title="Copy Public URL"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {can('media.manage') && (
                    <label className="p-1 text-slate-500 hover:text-[#0062E3] cursor-pointer" title="Replace Asset File">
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
                      onClick={() => handleDelete(asset)}
                      className="p-1 text-slate-400 hover:text-rose-600"
                      title="Delete Asset"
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
    </div>
  );
};


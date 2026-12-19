import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ColumnDef } from '@tanstack/react-table';
import { Check, ChevronDown, ChevronRight, Code2, Eye, EyeOff, Film, History, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { panelApi, PUBLIC_SITE_URL } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { KDRInput, KDRSwitch, KDRTextarea } from '../components/ui/FormControls';
import {
  AlertBanner,
  DataTable,
  PageHeader,
  PanelButton,
  PanelCard,
  StatusBadge,
} from '../components/ui/Primitives';

interface HomepageSectionRecord {
  id: number;
  section_key: string;
  title: string;
  draft_payload: Record<string, unknown>;
  published_payload: Record<string, unknown>;
  draft_visible: boolean;
  is_visible: boolean;
  status: string;
  display_order: number;
  updated_at: string;
}

interface RevisionRecord {
  id: number;
  revision_number: number;
  status_label: string;
  note: string;
  created_by_username: string | null;
  created_at: string;
}

const formatFieldLabel = (key: string) =>
  key
    .replace(/_/g, ' ')
    .replace(/\bcta\b/gi, 'CTA')
    .replace(/\burl\b/gi, 'URL')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());

export const HomepagePage: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [sectionKey, setSectionKey] = useState('');
  const [draftJson, setDraftJson] = useState('{}');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftVisible, setDraftVisible] = useState(true);
  const [displayOrder, setDisplayOrder] = useState(0);
  const [showAdvancedJson, setShowAdvancedJson] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const { data: sections = [], isLoading } = useQuery({
    queryKey: ['panel-homepage-sections'],
    queryFn: async () => (await panelApi.get<HomepageSectionRecord[]>('/homepage-sections/')).data,
  });

  useEffect(() => {
    if (!isCreating && selectedId === null && sections.length > 0) {
      const sec = sections[0];
      setSelectedId(sec.id);
      setSectionKey(sec.section_key);
      setDraftTitle(sec.title);
      setDraftVisible(sec.draft_visible);
      setDisplayOrder(sec.display_order || 0);
      setDraftJson(JSON.stringify(sec.draft_payload || {}, null, 2));
    }
  }, [sections, selectedId, isCreating]);

  const selected = useMemo(
    () => (isCreating ? null : sections.find((s) => s.id === selectedId) || null),
    [sections, selectedId, isCreating]
  );

  const { data: revisions = [] } = useQuery({
    queryKey: ['homepage-revisions', selectedId],
    enabled: Boolean(selectedId && !isCreating),
    queryFn: async () => (await panelApi.get<RevisionRecord[]>(`/homepage-sections/${selectedId}/revisions/`)).data,
  });

  const openSection = (sec: HomepageSectionRecord) => {
    setIsCreating(false);
    setSelectedId(sec.id);
    setSectionKey(sec.section_key);
    setDraftTitle(sec.title);
    setDraftVisible(sec.draft_visible);
    setDisplayOrder(sec.display_order || 0);
    setDraftJson(JSON.stringify(sec.draft_payload || {}, null, 2));
    setFeedback(null);
    setPreviewUrl(null);
  };

  const startNewSection = () => {
    setIsCreating(true);
    setSelectedId(null);
    setSectionKey('');
    setDraftTitle('');
    setDraftVisible(true);
    setDisplayOrder(sections.length + 1);
    setDraftJson(JSON.stringify({ headline: '', subheadline: '', cta_label: '', cta_url: '/' }, null, 2));
    setFeedback(null);
    setPreviewUrl(null);
  };

  const saveDraft = useMutation({
    mutationFn: async () => {
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(draftJson || '{}');
      } catch {
        throw new Error('Structured Payload contains invalid JSON syntax.');
      }
      if (isCreating) {
        return (
          await panelApi.post<HomepageSectionRecord>('/homepage-sections/', {
            section_key: sectionKey.trim(),
            title: draftTitle.trim(),
            display_order: Number(displayOrder || 0),
            draft_visible: draftVisible,
            draft_payload: parsed,
          })
        ).data;
      }
      return (
        await panelApi.patch<HomepageSectionRecord>(`/homepage-sections/${selectedId}/`, {
          title: draftTitle,
          display_order: Number(displayOrder || 0),
          draft_visible: draftVisible,
          draft_payload: parsed,
        })
      ).data;
    },
    onSuccess: (saved) => {
      openSection(saved);
      setFeedback('Draft saved. Public website remains unchanged until published.');
      qc.invalidateQueries({ queryKey: ['panel-homepage-sections'] });
      qc.invalidateQueries({ queryKey: ['homepage-revisions', saved.id] });
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      setFeedback(`Error saving draft: ${e.response?.data ? JSON.stringify(e.response.data) : e.message}`);
    },
  });

  const publishSection = useMutation({
    mutationFn: async () =>
      (await panelApi.post<HomepageSectionRecord>(`/homepage-sections/${selectedId}/publish/`)).data,
    onSuccess: () => {
      setFeedback('Published live to homepage.');
      qc.invalidateQueries({ queryKey: ['panel-homepage-sections'] });
      qc.invalidateQueries({ queryKey: ['homepage-revisions', selectedId] });
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      setFeedback(`Publish error: ${e.response?.data ? JSON.stringify(e.response.data) : e.message}`);
    },
  });

  const unpublishSection = useMutation({
    mutationFn: async () =>
      (await panelApi.post<HomepageSectionRecord>(`/homepage-sections/${selectedId}/unpublish/`)).data,
    onSuccess: () => {
      setFeedback('Section hidden from public homepage.');
      qc.invalidateQueries({ queryKey: ['panel-homepage-sections'] });
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      setFeedback(`Unpublish error: ${e.response?.data ? JSON.stringify(e.response.data) : e.message}`);
    },
  });

  const restoreRevision = useMutation({
    mutationFn: async (revisionId: number) =>
      (
        await panelApi.post<HomepageSectionRecord>(`/homepage-sections/${selectedId}/restore/`, {
          revision_id: revisionId,
        })
      ).data,
    onSuccess: (restored) => {
      openSection(restored);
      setFeedback('Revision restored into draft. Review and publish when ready.');
      qc.invalidateQueries({ queryKey: ['panel-homepage-sections'] });
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      setFeedback(`Restore error: ${e.response?.data ? JSON.stringify(e.response.data) : e.message}`);
    },
  });

  const generatePreview = async () => {
    if (!selectedId) return;
    try {
      const res = await panelApi.post<{ token: string }>(`/homepage-sections/${selectedId}/preview-token/`);
      setPreviewUrl(`${PUBLIC_SITE_URL}/?preview_token=${encodeURIComponent(res.data.token)}`);
    } catch (err: unknown) {
      const e = err as { response?: { data?: unknown }; message?: string };
      setFeedback(`Preview error: ${e.response?.data ? JSON.stringify(e.response.data) : e.message}`);
    }
  };

  const updatePayloadFields = (updates: Record<string, string | boolean>) => {
    try {
      const parsed = JSON.parse(draftJson || '{}');
      Object.assign(parsed, updates);
      setDraftJson(JSON.stringify(parsed, null, 2));
    } catch {
      // Preserve raw buffer if user is mid-edit
    }
  };

  const updatePayloadField = (key: string, value: string | boolean) => {
    updatePayloadFields({ [key]: value });
  };

  const parsedDraft = useMemo(() => {
    try {
      return JSON.parse(draftJson || '{}') as Record<string, unknown>;
    } catch {
      return null;
    }
  }, [draftJson]);

  const columns: ColumnDef<HomepageSectionRecord, unknown>[] = [
    {
      accessorKey: 'display_order',
      header: '#',
      cell: (info) => <span className="font-mono text-slate-400 tabular-nums">{String(info.getValue())}</span>,
    },
    {
      accessorKey: 'title',
      header: 'Section',
      cell: ({ row }) => (
        <div>
          <p className="font-medium text-slate-900">{row.original.title}</p>
          <span className="text-[11px] font-mono text-slate-400">{row.original.section_key}</span>
        </div>
      ),
    },
    {
      accessorKey: 'status',
      header: 'Workflow',
      cell: (info) => <StatusBadge status={String(info.getValue())} />,
    },
    {
      accessorKey: 'is_visible',
      header: 'Visibility',
      cell: (info) => (
        <StatusBadge status={info.getValue() ? 'active' : 'inactive'} />
      ),
    },
  ];

  const showEditor = isCreating || Boolean(selected);

  return (
    <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden flex flex-col gap-4">
      {!embedded ? (
        <PageHeader
          title="Homepage Sections"
          badge={
            <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700">
              {sections.length} blocks
            </span>
          }
          actions={
            can('cms.edit') && (
              <PanelButton type="button" size="sm" onClick={startNewSection}>
                <Plus className="w-3.5 h-3.5" />
                <span>New Section</span>
              </PanelButton>
            )
          }
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600">
            Configure ordered homepage blocks ({sections.length} blocks)
          </span>
          {can('cms.edit') && (
            <PanelButton type="button" size="sm" onClick={startNewSection}>
              <Plus className="w-3.5 h-3.5" />
              <span>New Section</span>
            </PanelButton>
          )}
        </div>
      )}

      {feedback && <AlertBanner message={feedback} onDismiss={() => setFeedback(null)} />}

      <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] gap-5 items-stretch">
        <PanelCard className={showEditor ? 'lg:col-span-5 lg:h-full lg:min-h-0 lg:overflow-y-auto' : 'lg:col-span-12 lg:h-full lg:min-h-0 lg:overflow-y-auto'}>
          <DataTable data={sections} columns={columns} isLoading={isLoading} onRowClick={openSection} pageSize={15} />
        </PanelCard>

        {showEditor && (
          <PanelCard className="lg:col-span-7 lg:h-full lg:min-h-0 lg:overflow-y-auto p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <span className="font-mono text-[11px] uppercase text-[#0062E3]">
                  {isCreating ? 'New Section Block' : selected?.section_key}
                </span>
                <h3 className="text-sm font-semibold text-slate-900">
                  {isCreating ? 'Create Homepage Section' : selected?.title}
                </h3>
              </div>
              {!isCreating && selected && (
                <div className="flex flex-wrap items-center gap-2">
                  <PanelButton type="button" variant="secondary" size="sm" onClick={generatePreview}>
                    <Eye className="w-3.5 h-3.5" />
                    <span>Preview Draft</span>
                  </PanelButton>
                  {can('cms.publish') && (
                    <>
                      <PanelButton
                        type="button"
                        size="sm"
                        loading={publishSection.isPending}
                        onClick={() => publishSection.mutate()}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Publish Live</span>
                      </PanelButton>
                      {selected.is_visible && (
                        <PanelButton
                          type="button"
                          variant="secondary"
                          size="sm"
                          loading={unpublishSection.isPending}
                          onClick={() => unpublishSection.mutate()}
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Hide</span>
                        </PanelButton>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {previewUrl && (
              <div className="p-2.5 rounded-md bg-amber-50 border border-amber-200 text-xs flex items-center justify-between gap-2">
                <span className="text-amber-900">Temporary draft preview link ready:</span>
                <a href={previewUrl} target="_blank" rel="noreferrer" className="font-medium text-[#0062E3] hover:underline">
                  Open Preview
                </a>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              {isCreating && (
                <KDRInput
                  label="Section Key"
                  placeholder="custom_banner"
                  value={sectionKey}
                  onChange={(e) => setSectionKey(e.target.value)}
                  className="font-mono"
                />
              )}
              <div className={isCreating ? '' : 'sm:col-span-2'}>
                <KDRInput
                  label="Section Title"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                />
              </div>
              <KDRInput
                label="Display Order"
                type="number"
                value={displayOrder}
                onChange={(e) => setDisplayOrder(Number(e.target.value))}
              />
            </div>

            <KDRSwitch
              checked={draftVisible}
              onChange={setDraftVisible}
              label="Visible on live homepage when published"
            />

            {parsedDraft && !isCreating && selected?.section_key === 'hero' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-md bg-slate-50 border border-slate-200/80">
                  <div className="sm:col-span-2">
                    <KDRInput
                      label="Eyebrow Badge"
                      placeholder="KDR Softwares • Products, Services & Tools"
                      value={String(parsedDraft.badge ?? '')}
                      onChange={(e) => updatePayloadField('badge', e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <KDRInput
                      label="Main Hero Headline"
                      placeholder="Software Built for Real Operations."
                      value={String(parsedDraft.headline ?? '')}
                      onChange={(e) => updatePayloadField('headline', e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <KDRTextarea
                      label="Hero Subheadline"
                      rows={3}
                      placeholder="Describe your value proposition..."
                      value={String(parsedDraft.subheadline ?? '')}
                      onChange={(e) => updatePayloadField('subheadline', e.target.value)}
                    />
                  </div>
                  <KDRInput
                    label="Primary Button Label"
                    placeholder="Explore Products"
                    value={String(parsedDraft.primary_cta_label ?? '')}
                    onChange={(e) => updatePayloadField('primary_cta_label', e.target.value)}
                  />
                  <KDRInput
                    label="Primary Button URL"
                    placeholder="/#products"
                    value={String(parsedDraft.primary_cta_url ?? '')}
                    onChange={(e) => updatePayloadField('primary_cta_url', e.target.value)}
                  />
                  <KDRInput
                    label="Secondary Button Label"
                    placeholder="Get in Touch"
                    value={String(parsedDraft.secondary_cta_label ?? '')}
                    onChange={(e) => updatePayloadField('secondary_cta_label', e.target.value)}
                  />
                  <KDRInput
                    label="Secondary Button URL"
                    placeholder="/#contact"
                    value={String(parsedDraft.secondary_cta_url ?? '')}
                    onChange={(e) => updatePayloadField('secondary_cta_url', e.target.value)}
                  />
                </div>

                {/* Dedicated Hero Background Video & Poster Controls */}
                <div className="p-4 rounded-md bg-slate-50 border border-slate-200/80 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      <Film className="w-3.5 h-3.5 text-[#0062E3]" />
                      <span>Hero Background Media</span>
                    </span>
                    <div className="flex items-center gap-2">
                      {(String(parsedDraft.video_url ?? '').trim() !== '' || parsedDraft.show_video !== false) && (
                        <PanelButton
                          type="button"
                          variant="outline"
                          size="xs"
                          className="text-rose-600 border-rose-200 hover:bg-rose-50"
                          onClick={() => updatePayloadFields({ show_video: false, video_url: '' })}
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove Video</span>
                        </PanelButton>
                      )}
                      {String(parsedDraft.poster_url ?? '').trim() !== '' && (
                        <PanelButton
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => updatePayloadField('poster_url', '')}
                        >
                          <span>Clear Poster</span>
                        </PanelButton>
                      )}
                    </div>
                  </div>

                  <KDRSwitch
                    checked={
                      parsedDraft.show_video !== false &&
                      String(parsedDraft.video_url ?? '').trim() !== ''
                    }
                    onChange={(enabled) => {
                      if (enabled) {
                        const existing = String(parsedDraft.video_url ?? '').trim();
                        updatePayloadFields({
                          show_video: true,
                          video_url: existing || '/hero-bg.mp4',
                        });
                      } else {
                        updatePayloadFields({ show_video: false, video_url: '' });
                      }
                    }}
                    label="Show background video on homepage hero"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <KDRInput
                      label="Hero Video URL (leave blank to disable video)"
                      placeholder="/hero-bg.mp4 or https://..."
                      value={String(parsedDraft.video_url ?? '')}
                      onChange={(e) => {
                        const v = e.target.value;
                        updatePayloadFields({
                          video_url: v,
                          show_video: v.trim() !== '',
                        });
                      }}
                    />
                    <KDRInput
                      label="Poster Image URL (optional fallback image)"
                      placeholder="/hero-poster.webp or leave blank"
                      value={String(parsedDraft.poster_url ?? '')}
                      onChange={(e) => updatePayloadField('poster_url', e.target.value)}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Click <strong>Save Draft</strong> and then <strong>Publish Live</strong> to apply changes to the public homepage.
                  </p>
                </div>
              </div>
            ) : parsedDraft ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-md bg-slate-50 border border-slate-200/80">
                {Object.entries(parsedDraft).map(([k, val]) =>
                  typeof val === 'boolean' ? (
                    <div key={k} className="sm:col-span-2 pt-1">
                      <KDRSwitch
                        checked={val}
                        onChange={(checked) => updatePayloadField(k, checked)}
                        label={formatFieldLabel(k)}
                      />
                    </div>
                  ) : typeof val === 'string' ? (
                    <div key={k} className={val.length > 70 || k.includes('description') || k.includes('text') ? 'sm:col-span-2' : ''}>
                      {val.length > 70 || k.includes('description') || k.includes('text') ? (
                        <KDRTextarea
                          label={formatFieldLabel(k)}
                          rows={2}
                          value={val}
                          onChange={(e) => updatePayloadField(k, e.target.value)}
                        />
                      ) : (
                        <KDRInput
                          label={formatFieldLabel(k)}
                          value={val}
                          onChange={(e) => updatePayloadField(k, e.target.value)}
                        />
                      )}
                    </div>
                  ) : null
                )}
              </div>
            ) : null}

            <div className="border border-slate-200 rounded-md overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAdvancedJson((v) => !v)}
                className="w-full px-3 py-2 bg-slate-50 hover:bg-slate-100/80 flex items-center justify-between text-xs font-medium text-slate-600 transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Code2 className="w-3.5 h-3.5 text-slate-400" />
                  <span>Advanced JSON Payload</span>
                </span>
                {showAdvancedJson ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              </button>
              {showAdvancedJson && (
                <div className="p-3 bg-white border-t border-slate-200">
                  <KDRTextarea
                    rows={6}
                    value={draftJson}
                    onChange={(e) => setDraftJson(e.target.value)}
                    className="font-mono text-[11px] bg-slate-50"
                  />
                </div>
              )}
            </div>

            {can('cms.edit') && (
              <div className="flex items-center gap-2">
                <PanelButton
                  type="button"
                  size="sm"
                  loading={saveDraft.isPending}
                  disabled={!draftTitle.trim() || (isCreating && !sectionKey.trim())}
                  onClick={() => saveDraft.mutate()}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isCreating ? 'Create Section' : 'Save Draft'}</span>
                </PanelButton>
                {isCreating && sections[0] && (
                  <PanelButton type="button" variant="secondary" size="sm" onClick={() => openSection(sections[0])}>
                    Cancel
                  </PanelButton>
                )}
              </div>
            )}

            {!isCreating && (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <h4 className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-slate-400" />
                  <span>Revision History ({revisions.length})</span>
                </h4>
                <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-md">
                  {revisions.length === 0 ? (
                    <div className="p-3 text-xs text-slate-500">No revisions recorded yet.</div>
                  ) : (
                    revisions.map((rev) => (
                      <div key={rev.id} className="px-3 py-2 flex items-center justify-between text-xs gap-2">
                        <div className="min-w-0">
                          <span className="font-mono font-semibold text-slate-700">v{rev.revision_number}</span>{' '}
                          <span className="text-slate-500">({rev.status_label}) — {rev.note}</span>
                          <p className="text-[10px] text-slate-400">
                            {rev.created_by_username || 'system'} · {new Date(rev.created_at).toLocaleString()}
                          </p>
                        </div>
                        {can('cms.edit') && (
                          <PanelButton
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() => restoreRevision.mutate(rev.id)}
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Restore</span>
                          </PanelButton>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </PanelCard>
        )}
      </div>
    </div>
  );
};

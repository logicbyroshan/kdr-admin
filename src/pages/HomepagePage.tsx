import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ColumnDef } from '@tanstack/react-table';
import { History, RotateCcw, Eye, Check, EyeOff, Save } from 'lucide-react';
import { panelApi, PUBLIC_SITE_URL } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { DataTable, PanelButton, PanelCard, StatusBadge } from '../components/ui/Primitives';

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

export const HomepagePage: React.FC = () => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [draftJson, setDraftJson] = useState('');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftVisible, setDraftVisible] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const { data: sections = [], isLoading } = useQuery({
    queryKey: ['panel-homepage-sections'],
    queryFn: async () => (await panelApi.get<HomepageSectionRecord[]>('/homepage-sections/')).data,
  });

  useEffect(() => {
    if (selectedId === null && sections.length > 0) {
      const sec = sections[0];
      setSelectedId(sec.id);
      setDraftTitle(sec.title);
      setDraftVisible(sec.draft_visible);
      setDraftJson(JSON.stringify(sec.draft_payload, null, 2));
    }
  }, [sections, selectedId]);

  const selected = useMemo(
    () => sections.find((s) => s.id === selectedId) || null,
    [sections, selectedId]
  );

  const { data: revisions = [] } = useQuery({
    queryKey: ['homepage-revisions', selectedId],
    enabled: Boolean(selectedId),
    queryFn: async () => (await panelApi.get<RevisionRecord[]>(`/homepage-sections/${selectedId}/revisions/`)).data,
  });

  const openSection = (sec: HomepageSectionRecord) => {
    setSelectedId(sec.id);
    setDraftTitle(sec.title);
    setDraftVisible(sec.draft_visible);
    setDraftJson(JSON.stringify(sec.draft_payload, null, 2));
    setFeedback(null);
    setPreviewUrl(null);
  };

  const saveDraft = useMutation({
    mutationFn: async () => {
      const parsed = JSON.parse(draftJson);
      return (
        await panelApi.patch<HomepageSectionRecord>(`/homepage-sections/${selectedId}/`, {
          title: draftTitle,
          draft_visible: draftVisible,
          draft_payload: parsed,
        })
      ).data;
    },
    onSuccess: () => {
      setFeedback('Draft saved safely. Live public website remains untouched until you click Publish.');
      qc.invalidateQueries({ queryKey: ['panel-homepage-sections'] });
      qc.invalidateQueries({ queryKey: ['homepage-revisions', selectedId] });
    },
    onError: (e: Error) => setFeedback(`Error: ${e.message}`),
  });

  const publishSection = useMutation({
    mutationFn: async () =>
      (await panelApi.post<HomepageSectionRecord>(`/homepage-sections/${selectedId}/publish/`)).data,
    onSuccess: () => {
      setFeedback('Published live to homepage.');
      qc.invalidateQueries({ queryKey: ['panel-homepage-sections'] });
      qc.invalidateQueries({ queryKey: ['homepage-revisions', selectedId] });
    },
  });

  const unpublishSection = useMutation({
    mutationFn: async () =>
      (await panelApi.post<HomepageSectionRecord>(`/homepage-sections/${selectedId}/unpublish/`)).data,
    onSuccess: () => {
      setFeedback('Section hidden from public homepage.');
      qc.invalidateQueries({ queryKey: ['panel-homepage-sections'] });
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
      setFeedback('Revision restored into Draft. Review and click Publish when ready.');
      qc.invalidateQueries({ queryKey: ['panel-homepage-sections'] });
    },
  });

  const generatePreview = async () => {
    if (!selectedId) return;
    const res = await panelApi.post<{ token: string }>(`/homepage-sections/${selectedId}/preview-token/`);
    setPreviewUrl(`${PUBLIC_SITE_URL}/?preview_token=${encodeURIComponent(res.data.token)}`);
  };

  const updatePayloadField = (key: string, value: string | boolean) => {
    try {
      const parsed = JSON.parse(draftJson || '{}');
      parsed[key] = value;
      setDraftJson(JSON.stringify(parsed, null, 2));
    } catch {
      // Keep raw JSON if user is mid-edit
    }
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
      cell: (info) => <span className="font-mono text-slate-400">{String(info.getValue())}</span>,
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
      header: 'Live Visibility',
      cell: (info) => (
        <span className={`text-xs font-medium ${info.getValue() ? 'text-emerald-600' : 'text-slate-400'}`}>
          {info.getValue() ? 'Visible' : 'Hidden'}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Homepage Sections Manager</h2>
        <p className="text-xs text-slate-500">
          Edit hero headlines, about text, CTAs, visibility, and footer configuration using Draft → Preview → Publish.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <PanelCard className={selected ? 'xl:col-span-5 overflow-hidden' : 'xl:col-span-12 overflow-hidden'}>
          {isLoading ? (
            <div className="p-6 text-xs text-slate-500">Loading homepage sections...</div>
          ) : (
            <DataTable data={sections} columns={columns} onRowClick={openSection} />
          )}
        </PanelCard>

        {selected && (
          <PanelCard className="xl:col-span-7 xl:sticky xl:top-20 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <span className="font-mono text-[11px] uppercase text-[#0062E3]">{selected.section_key}</span>
                <h3 className="text-sm font-semibold text-slate-900">{selected.title}</h3>
              </div>
              <div className="flex items-center gap-2">
                <PanelButton type="button" variant="secondary" size="sm" onClick={generatePreview}>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Preview Draft</span>
                </PanelButton>
                {can('cms.publish') && (
                  <>
                    <PanelButton
                      type="button"
                      size="sm"
                      onClick={() => publishSection.mutate()}
                      disabled={publishSection.isPending}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Publish Live</span>
                    </PanelButton>
                    {selected.is_visible && (
                      <PanelButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => unpublishSection.mutate()}
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Hide</span>
                      </PanelButton>
                    )}
                  </>
                )}
              </div>
            </div>

            {feedback && (
              <div className="p-2.5 rounded bg-blue-50 border border-blue-200 text-xs text-slate-800">{feedback}</div>
            )}

            {previewUrl && (
              <div className="p-2.5 rounded bg-amber-50 border border-amber-200 text-xs flex items-center justify-between gap-2">
                <span className="text-amber-900">Expiring Preview Link Ready:</span>
                <a href={previewUrl} target="_blank" rel="noreferrer" className="font-medium text-[#0062E3] hover:underline">
                  Open Live Draft Preview ↗
                </a>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Section Title</label>
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-md border border-slate-200 text-xs"
                />
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftVisible}
                    onChange={(e) => setDraftVisible(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Visible when published</span>
                </label>
              </div>
            </div>

            {/* Structured Friendly Field Inputs for Section Keys */}
            {parsedDraft && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-md bg-slate-50 border border-slate-200/80">
                {Object.entries(parsedDraft).map(([k, val]) =>
                  typeof val === 'string' ? (
                    <div key={k} className={val.length > 70 ? 'sm:col-span-2' : ''}>
                      <label className="block text-[11px] font-mono text-slate-500 mb-1">{k}</label>
                      {val.length > 70 ? (
                        <textarea
                          rows={2}
                          value={val}
                          onChange={(e) => updatePayloadField(k, e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded border border-slate-200 text-xs bg-white"
                        />
                      ) : (
                        <input
                          type="text"
                          value={val}
                          onChange={(e) => updatePayloadField(k, e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded border border-slate-200 text-xs bg-white"
                        />
                      )}
                    </div>
                  ) : null
                )}
              </div>
            )}

            <div>
              <label className="block text-[11px] font-mono text-slate-500 mb-1">Structured Payload (JSON)</label>
              <textarea
                rows={6}
                value={draftJson}
                onChange={(e) => setDraftJson(e.target.value)}
                className="w-full px-3 py-2 rounded-md border border-slate-200 font-mono text-[11px] bg-slate-50"
              />
            </div>

            {can('cms.edit') && (
              <PanelButton type="button" onClick={() => saveDraft.mutate()} disabled={saveDraft.isPending}>
                <Save className="w-3.5 h-3.5" />
                <span>{saveDraft.isPending ? 'Saving Draft...' : 'Save Draft'}</span>
              </PanelButton>
            )}

            {/* Revision History */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <h4 className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-slate-400" />
                <span>Revision History ({revisions.length})</span>
              </h4>
              <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-md">
                {revisions.map((rev) => (
                  <div key={rev.id} className="px-3 py-2 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-mono font-semibold text-slate-700">v{rev.revision_number}</span>{' '}
                      <span className="text-slate-500">({rev.status_label}) — {rev.note}</span>
                      <p className="text-[10px] text-slate-400">
                        {rev.created_by_username || 'system'} • {new Date(rev.created_at).toLocaleString()}
                      </p>
                    </div>
                    {can('cms.edit') && (
                      <button
                        type="button"
                        onClick={() => restoreRevision.mutate(rev.id)}
                        className="inline-flex items-center gap-1 text-[11px] text-[#0062E3] hover:underline"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restore</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </PanelCard>
        )}
      </div>
    </div>
  );
};


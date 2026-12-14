import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Code2, EyeOff, MousePointerClick, Save } from 'lucide-react';
import { panelApi } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { KDRDateTimePicker } from '../components/ui/CalendarSystem';
import { KDRInput, KDRSwitch, KDRTextarea } from '../components/ui/FormControls';
import { AlertBanner, EmptyState, PageHeader, PanelButton, PanelCard, StatusBadge } from '../components/ui/Primitives';

interface WidgetItem {
  id: number;
  key: string;
  widget_type: string;
  title: string;
  draft_config: Record<string, unknown>;
  published_config: Record<string, unknown>;
  is_active: boolean;
  status: string;
  scheduled_start: string | null;
  scheduled_end: string | null;
}

export const ConversionPage: React.FC = () => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<WidgetItem | null>(null);
  const [cfgJson, setCfgJson] = useState('{}');
  const [isActive, setIsActive] = useState(true);
  const [scheduledStart, setScheduledStart] = useState<string | null>(null);
  const [scheduledEnd, setScheduledEnd] = useState<string | null>(null);
  const [showRawJson, setShowRawJson] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data: widgets = [] } = useQuery({
    queryKey: ['panel-conversion-widgets'],
    queryFn: async () => (await panelApi.get<WidgetItem[]>('/conversion-widgets/')).data,
  });

  useEffect(() => {
    if (!selected && widgets.length > 0) {
      const w = widgets[0];
      setSelected(w);
      setIsActive(w.is_active);
      setScheduledStart(w.scheduled_start);
      setScheduledEnd(w.scheduled_end);
      setCfgJson(JSON.stringify(w.draft_config || {}, null, 2));
    }
  }, [widgets, selected]);

  const selectWidget = (w: WidgetItem) => {
    setSelected(w);
    setIsActive(w.is_active);
    setScheduledStart(w.scheduled_start);
    setScheduledEnd(w.scheduled_end);
    setCfgJson(JSON.stringify(w.draft_config || {}, null, 2));
    setFeedback(null);
  };

  let parsedCfg: Record<string, unknown> | null = null;
  try {
    parsedCfg = JSON.parse(cfgJson || '{}');
  } catch {
    parsedCfg = null;
  }

  const updateCfgField = (key: string, val: unknown) => {
    try {
      const next = { ...(JSON.parse(cfgJson || '{}') as Record<string, unknown>), [key]: val };
      setCfgJson(JSON.stringify(next, null, 2));
    } catch {
      // Ignore if raw JSON mid-edit
    }
  };

  const saveDraft = useMutation({
    mutationFn: async () => {
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(cfgJson);
      } catch {
        throw new Error('Widget configuration JSON is invalid.');
      }
      return (
        await panelApi.patch<WidgetItem>(`/conversion-widgets/${selected!.id}/`, {
          is_active: isActive,
          scheduled_start: scheduledStart || null,
          scheduled_end: scheduledEnd || null,
          draft_config: parsed,
        })
      ).data;
    },
    onSuccess: (saved) => {
      selectWidget(saved);
      setFeedback('Widget draft saved cleanly.');
      qc.invalidateQueries({ queryKey: ['panel-conversion-widgets'] });
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      setFeedback(`Save error: ${JSON.stringify(e.response?.data || e.message)}`);
    },
  });

  const publishWidget = useMutation({
    mutationFn: async () =>
      (await panelApi.post<WidgetItem>(`/conversion-widgets/${selected!.id}/publish/`)).data,
    onSuccess: (saved) => {
      selectWidget(saved);
      setFeedback('Published widget configuration live.');
      qc.invalidateQueries({ queryKey: ['panel-conversion-widgets'] });
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      setFeedback(`Publish error: ${JSON.stringify(e.response?.data || e.message)}`);
    },
  });

  const disableWidget = useMutation({
    mutationFn: async () =>
      (await panelApi.post<WidgetItem>(`/conversion-widgets/${selected!.id}/unpublish/`)).data,
    onSuccess: (saved) => {
      selectWidget(saved);
      setFeedback('Widget disabled on public site.');
      qc.invalidateQueries({ queryKey: ['panel-conversion-widgets'] });
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      setFeedback(`Disable error: ${JSON.stringify(e.response?.data || e.message)}`);
    },
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Popups & CTAs"
        badge={
          <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700">
            {widgets.length} widgets
          </span>
        }
      />

      {feedback && <AlertBanner message={feedback} onDismiss={() => setFeedback(null)} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <PanelCard className="lg:col-span-4 divide-y divide-slate-100 overflow-hidden">
          {widgets.length === 0 ? (
            <EmptyState
              icon={<MousePointerClick className="w-4 h-4" />}
              title="No conversion widgets found"
              description="Announcement bars and popup prompts appear here."
            />
          ) : (
            widgets.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => selectWidget(w)}
                className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 hover:bg-slate-50 transition-colors ${
                  selected?.id === w.id ? 'bg-blue-50/70 border-l-2 border-l-[#0062E3]' : ''
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 truncate">{w.title}</p>
                  <span className="font-mono text-[11px] text-slate-400">{w.widget_type}</span>
                </div>
                <StatusBadge status={w.is_active ? w.status : 'draft'} />
              </button>
            ))
          )}
        </PanelCard>

        {selected && (
          <PanelCard className="lg:col-span-8 p-5 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <span className="font-mono text-[10px] uppercase text-[#0062E3]">{selected.key}</span>
                <h3 className="text-sm font-semibold text-slate-900">{selected.title}</h3>
              </div>
              {can('marketing.manage') && (
                <div className="flex items-center gap-2">
                  <PanelButton
                    type="button"
                    size="sm"
                    loading={publishWidget.isPending}
                    onClick={() => publishWidget.mutate()}
                  >
                    <Check className="w-3.5 h-3.5" /> Publish
                  </PanelButton>
                  {selected.is_active && (
                    <PanelButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={disableWidget.isPending}
                      onClick={() => disableWidget.mutate()}
                    >
                      <EyeOff className="w-3.5 h-3.5" /> Disable
                    </PanelButton>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <KDRSwitch
                  checked={isActive}
                  onChange={setIsActive}
                  label="Widget Active on Public Site"
                  description="Respects dismissible=true and minimum 1-hour frequency cap."
                />
              </div>
              <KDRDateTimePicker
                label="Scheduled Start (Optional)"
                value={scheduledStart}
                onChange={setScheduledStart}
              />
              <KDRDateTimePicker
                label="Scheduled End (Optional)"
                value={scheduledEnd}
                onChange={setScheduledEnd}
              />
            </div>

            {parsedCfg && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200/80">
                {Object.entries(parsedCfg).map(([k, v]) => {
                  if (typeof v === 'boolean') {
                    return (
                      <div key={k} className="sm:col-span-2">
                        <KDRSwitch
                          checked={v}
                          onChange={(next) => updateCfgField(k, next)}
                          label={k.replace(/_/g, ' ')}
                        />
                      </div>
                    );
                  }
                  if (typeof v === 'number') {
                    return (
                      <KDRInput
                        key={k}
                        label={k.replace(/_/g, ' ')}
                        type="number"
                        value={v}
                        onChange={(e) => updateCfgField(k, Number(e.target.value))}
                      />
                    );
                  }
                  if (typeof v === 'string') {
                    return (
                      <div key={k} className={v.length > 60 ? 'sm:col-span-2' : ''}>
                        {v.length > 60 ? (
                          <KDRTextarea
                            label={k.replace(/_/g, ' ')}
                            rows={2}
                            value={v}
                            onChange={(e) => updateCfgField(k, e.target.value)}
                          />
                        ) : (
                          <KDRInput
                            label={k.replace(/_/g, ' ')}
                            value={v}
                            onChange={(e) => updateCfgField(k, e.target.value)}
                          />
                        )}
                      </div>
                    );
                  }
                  return null;
                })}
              </div>
            )}

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowRawJson((s) => !s)}
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 hover:text-slate-900"
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>{showRawJson ? 'Hide Raw JSON Config' : 'Edit Raw JSON Config'}</span>
              </button>
              {showRawJson && (
                <KDRTextarea
                  rows={8}
                  value={cfgJson}
                  onChange={(e) => setCfgJson(e.target.value)}
                  className="font-mono text-[11px] bg-slate-50"
                />
              )}
            </div>

            {can('marketing.manage') && (
              <PanelButton type="button" size="sm" loading={saveDraft.isPending} onClick={() => saveDraft.mutate()}>
                <Save className="w-3.5 h-3.5" /> Save Draft Config
              </PanelButton>
            )}
          </PanelCard>
        )}
      </div>
    </div>
  );
};

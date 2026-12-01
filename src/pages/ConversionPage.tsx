import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, EyeOff, Save } from 'lucide-react';
import { panelApi } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PanelButton, PanelCard, StatusBadge } from '../components/ui/Primitives';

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
      setCfgJson(JSON.stringify(w.draft_config || {}, null, 2));
    }
  }, [widgets, selected]);

  const selectWidget = (w: WidgetItem) => {
    setSelected(w);
    setIsActive(w.is_active);
    setCfgJson(JSON.stringify(w.draft_config || {}, null, 2));
    setFeedback(null);
  };

  const saveDraft = useMutation({
    mutationFn: async () => {
      const parsed = JSON.parse(cfgJson);
      return (
        await panelApi.patch<WidgetItem>(`/conversion-widgets/${selected!.id}/`, {
          is_active: isActive,
          draft_config: parsed,
        })
      ).data;
    },
    onSuccess: (saved) => {
      selectWidget(saved);
      setFeedback('Draft configuration saved with non-deceptive popup safeguards.');
      qc.invalidateQueries({ queryKey: ['panel-conversion-widgets'] });
    },
    onError: (e: unknown) => setFeedback(`Error: ${(e as Error).message}`),
  });

  const publishWidget = useMutation({
    mutationFn: async () =>
      (await panelApi.post<WidgetItem>(`/conversion-widgets/${selected!.id}/publish/`)).data,
    onSuccess: (saved) => {
      selectWidget(saved);
      setFeedback('Published widget configuration live.');
      qc.invalidateQueries({ queryKey: ['panel-conversion-widgets'] });
    },
  });

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Popups, Announcement Bars &amp; CTAs</h2>
        <p className="text-xs text-slate-500">
          Configure WhatsApp desk CTA, exit-intent walkthrough prompt, scroll-depth CTA, and frequency limits safely.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <PanelCard className="lg:col-span-4 divide-y divide-slate-100">
          {widgets.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => selectWidget(w)}
              className={`w-full text-left px-4 py-3 flex items-center justify-between hover:bg-slate-50 ${
                selected?.id === w.id ? 'bg-blue-50/70' : ''
              }`}
            >
              <div>
                <p className="text-xs font-semibold text-slate-900">{w.title}</p>
                <span className="font-mono text-[11px] text-slate-400">{w.widget_type}</span>
              </div>
              <StatusBadge status={w.is_active ? w.status : 'draft'} />
            </button>
          ))}
        </PanelCard>

        {selected && (
          <PanelCard className="lg:col-span-8 p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-semibold text-slate-900">{selected.title}</h3>
              {can('marketing.manage') && (
                <div className="flex items-center gap-2">
                  <PanelButton type="button" size="sm" onClick={() => publishWidget.mutate()}>
                    <Check className="w-3.5 h-3.5" /> Publish
                  </PanelButton>
                  {selected.is_active && (
                    <PanelButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        const res = (await panelApi.post<WidgetItem>(`/conversion-widgets/${selected.id}/unpublish/`)).data;
                        selectWidget(res);
                        qc.invalidateQueries({ queryKey: ['panel-conversion-widgets'] });
                      }}
                    >
                      <EyeOff className="w-3.5 h-3.5" /> Disable
                    </PanelButton>
                  )}
                </div>
              )}
            </div>

            {feedback && <div className="p-2.5 rounded bg-blue-50 border border-blue-200">{feedback}</div>}

            <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
              <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
              <span>Widget Active on Public Site</span>
            </label>

            <div>
              <label className="block font-mono text-[11px] text-slate-500 mb-1">
                Widget Configuration (JSON — dismissible=true &amp; frequency_cap_hours≥1 enforced)
              </label>
              <textarea
                rows={10}
                value={cfgJson}
                onChange={(e) => setCfgJson(e.target.value)}
                className="w-full px-3 py-2 rounded-md border border-slate-200 font-mono text-[11px] bg-slate-50"
              />
            </div>

            {can('marketing.manage') && (
              <PanelButton type="button" onClick={() => saveDraft.mutate()} disabled={saveDraft.isPending}>
                <Save className="w-3.5 h-3.5" /> Save Draft Config
              </PanelButton>
            )}
          </PanelCard>
        )}
      </div>
    </div>
  );
};


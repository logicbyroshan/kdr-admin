import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Menu, Plus, Trash2 } from 'lucide-react';
import { panelApi } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { KDRConfirmDialog, KDRInput } from '../components/ui/FormControls';
import { AlertBanner, EmptyState, PanelButton, PanelCard, StatusBadge } from '../components/ui/Primitives';

interface NavItem {
  id: number;
  location: string;
  label: string;
  url: string;
  description: string;
  is_external: boolean;
  is_visible: boolean;
  is_published: boolean;
  display_order: number;
}

const LOCATIONS = [
  ['header', 'Header Primary Navigation'],
  ['header_products', 'Header Products Dropdown'],
  ['header_services', 'Header Services Dropdown'],
  ['header_tools', 'Header Tools Dropdown'],
  ['footer_products', 'Footer — Products'],
  ['footer_services', 'Footer — Services'],
  ['footer_tools', 'Footer — Tools'],
  ['footer_company', 'Footer — Company & Legal'],
];

export const NavigationPage: React.FC = () => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [loc, setLoc] = useState('header');
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('/');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<NavItem | null>(null);

  const { data: items = [] } = useQuery({
    queryKey: ['panel-navigation'],
    queryFn: async () => (await panelApi.get<NavItem[]>('/navigation/')).data,
  });

  const locItems = items
    .filter((i) => i.location === loc)
    .sort((a, b) => a.display_order - b.display_order || a.id - b.id);

  const addItem = useMutation({
    mutationFn: async () =>
      panelApi.post('/navigation/', {
        location: loc,
        label,
        url,
        is_external: url.startsWith('http'),
        is_visible: true,
        is_published: true,
        display_order: locItems.length + 1,
      }),
    onSuccess: () => {
      setLabel('');
      setUrl('/');
      setFeedback('Navigation link added.');
      qc.invalidateQueries({ queryKey: ['panel-navigation'] });
    },
    onError: (e: unknown) => {
      const errObj = e as { response?: { data?: { url?: string[]; detail?: string } }; message?: string };
      setFeedback(`Error: ${errObj.response?.data?.url?.[0] || errObj.response?.data?.detail || errObj.message}`);
    },
  });

  const moveItem = async (index: number, dir: -1 | 1) => {
    const swapIdx = index + dir;
    if (swapIdx < 0 || swapIdx >= locItems.length) return;
    const copy = [...locItems];
    [copy[index], copy[swapIdx]] = [copy[swapIdx], copy[index]];
    const updates = copy.map((it, i) => ({ id: it.id, display_order: i + 1 }));
    try {
      await panelApi.post('/navigation/reorder/', { items: updates });
      qc.invalidateQueries({ queryKey: ['panel-navigation'] });
    } catch (err: unknown) {
      const e = err as { response?: { data?: unknown }; message?: string };
      setFeedback(`Reorder error: ${JSON.stringify(e.response?.data || e.message)}`);
    }
  };

  const toggleVisible = useMutation({
    mutationFn: async (item: NavItem) =>
      panelApi.patch(`/navigation/${item.id}/`, { is_visible: !item.is_visible }),
    onSuccess: () => {
      setFeedback('Navigation item visibility updated.');
      qc.invalidateQueries({ queryKey: ['panel-navigation'] });
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      setFeedback(`Update error: ${JSON.stringify(e.response?.data || e.message)}`);
    },
  });

  const removeItem = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/navigation/${id}/`),
    onSuccess: () => {
      setConfirmDeleteItem(null);
      setFeedback('Navigation item removed.');
      qc.invalidateQueries({ queryKey: ['panel-navigation'] });
    },
    onError: (err: unknown) => {
      setConfirmDeleteItem(null);
      const e = err as { response?: { data?: unknown }; message?: string };
      setFeedback(`Delete error: ${JSON.stringify(e.response?.data || e.message)}`);
    },
  });

  return (
    <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden flex flex-col gap-4">
      {feedback && <AlertBanner message={feedback} onDismiss={() => setFeedback(null)} />}

      <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] gap-4 items-stretch">
        <PanelCard className="lg:col-span-4 lg:h-full lg:min-h-0 lg:overflow-y-auto divide-y divide-slate-100">
          {LOCATIONS.map(([key, title]) => (
            <button
              key={key}
              type="button"
              onClick={() => setLoc(key)}
              className={`w-full text-left px-4 py-3 text-xs font-medium flex items-center justify-between hover:bg-slate-50 transition-colors ${
                loc === key ? 'bg-blue-50/70 text-[#0062E3] border-l-2 border-l-[#0062E3]' : 'text-slate-700'
              }`}
            >
              <span>{title}</span>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                {items.filter((i) => i.location === key).length}
              </span>
            </button>
          ))}
        </PanelCard>

        <PanelCard className="lg:col-span-8 lg:h-full lg:min-h-0 lg:overflow-y-auto p-5 space-y-4 text-xs">
          {can('cms.edit') && (
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
              <span className="font-semibold text-slate-800 block">Add Link to {loc}</span>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                <div className="sm:col-span-5">
                  <KDRInput
                    placeholder="Link Label"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-5">
                  <KDRInput
                    placeholder="/products/officeflow or https://..."
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    className="font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <PanelButton
                    type="button"
                    size="sm"
                    className="w-full h-9"
                    loading={addItem.isPending}
                    disabled={!label.trim() || !url.trim()}
                    onClick={() => addItem.mutate()}
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </PanelButton>
                </div>
              </div>
            </div>
          )}

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
            {locItems.length === 0 ? (
              <EmptyState
                icon={<Menu className="w-4 h-4" />}
                title="No navigation links in this menu"
                description="Add a link above to populate this navigation slot."
              />
            ) : (
              locItems.map((item, idx) => (
                <div key={item.id} className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 truncate">{item.label}</p>
                    <span className="font-mono text-[11px] text-slate-400 truncate block">{item.url}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <StatusBadge status={item.is_visible ? 'active' : 'inactive'} />
                    {can('cms.edit') && (
                      <>
                        <PanelButton
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => moveItem(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Move link up"
                          title="Move Up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </PanelButton>
                        <PanelButton
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => moveItem(idx, 1)}
                          disabled={idx === locItems.length - 1}
                          aria-label="Move link down"
                          title="Move Down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </PanelButton>
                        <PanelButton
                          type="button"
                          variant="secondary"
                          size="xs"
                          onClick={() => toggleVisible.mutate(item)}
                        >
                          {item.is_visible ? 'Hide' : 'Show'}
                        </PanelButton>
                      </>
                    )}
                    {can('cms.delete') && (
                      <PanelButton
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        onClick={() => setConfirmDeleteItem(item)}
                        aria-label={`Delete ${item.label}`}
                        title="Delete link"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </PanelButton>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </PanelCard>
      </div>

      <KDRConfirmDialog
        isOpen={Boolean(confirmDeleteItem)}
        title="Delete Navigation Link"
        message={`Remove "${confirmDeleteItem?.label}" (${confirmDeleteItem?.url}) from "${loc}"?`}
        confirmLabel="Remove Link"
        danger
        loading={removeItem.isPending}
        onCancel={() => setConfirmDeleteItem(null)}
        onConfirm={() => confirmDeleteItem && removeItem.mutate(confirmDeleteItem.id)}
      />
    </div>
  );
};

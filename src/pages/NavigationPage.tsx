import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { panelApi } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PanelButton, PanelCard } from '../components/ui/Primitives';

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
  ['footer_products', 'Footer — Products'],
  ['footer_services', 'Footer — Services'],
  ['footer_company', 'Footer — Company & Legal'],
];

export const NavigationPage: React.FC = () => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [loc, setLoc] = useState('header');
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('/');
  const [err, setErr] = useState<string | null>(null);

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
      setErr(null);
      qc.invalidateQueries({ queryKey: ['panel-navigation'] });
    },
    onError: (e: unknown) => {
      const errObj = e as { response?: { data?: { url?: string[] } } };
      setErr(errObj.response?.data?.url?.[0] || 'Invalid navigation URL.');
    },
  });

  const moveItem = async (index: number, dir: -1 | 1) => {
    const swapIdx = index + dir;
    if (swapIdx < 0 || swapIdx >= locItems.length) return;
    const copy = [...locItems];
    [copy[index], copy[swapIdx]] = [copy[swapIdx], copy[index]];
    const updates = copy.map((it, i) => ({ id: it.id, display_order: i + 1 }));
    await panelApi.post('/navigation/reorder/', { items: updates });
    qc.invalidateQueries({ queryKey: ['panel-navigation'] });
  };

  const toggleVisible = useMutation({
    mutationFn: async (item: NavItem) =>
      panelApi.patch(`/navigation/${item.id}/`, { is_visible: !item.is_visible }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['panel-navigation'] }),
  });

  const removeItem = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/navigation/${id}/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['panel-navigation'] }),
  });

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Navigation Editor</h2>
        <p className="text-xs text-slate-500">
          Add, reorder, toggle visibility, or remove header dropdown and footer navigation items cleanly.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <PanelCard className="lg:col-span-4 divide-y divide-slate-100">
          {LOCATIONS.map(([key, title]) => (
            <button
              key={key}
              type="button"
              onClick={() => setLoc(key)}
              className={`w-full text-left px-4 py-3 text-xs font-medium flex justify-between hover:bg-slate-50 ${
                loc === key ? 'bg-blue-50/70 text-[#0062E3]' : 'text-slate-700'
              }`}
            >
              <span>{title}</span>
              <span className="font-mono text-slate-400">
                {items.filter((i) => i.location === key).length}
              </span>
            </button>
          ))}
        </PanelCard>

        <PanelCard className="lg:col-span-8 p-5 space-y-4 text-xs">
          {can('cms.edit') && (
            <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 space-y-2.5">
              <span className="font-semibold text-slate-800 block">Add Link to {loc}</span>
              {err && <p className="text-rose-600">{err}</p>}
              <div className="flex flex-wrap gap-2">
                <input
                  placeholder="Link Label"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className="px-3 py-1.5 rounded border border-slate-200 bg-white flex-1 min-w-[140px]"
                />
                <input
                  placeholder="/products/cardflow or https://..."
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  className="px-3 py-1.5 rounded border border-slate-200 bg-white font-mono flex-1 min-w-[180px]"
                />
                <PanelButton
                  type="button"
                  size="sm"
                  disabled={!label || !url}
                  onClick={() => addItem.mutate()}
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </PanelButton>
              </div>
            </div>
          )}

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
            {locItems.map((item, idx) => (
              <div key={item.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div>
                  <p className="font-medium text-slate-900">{item.label}</p>
                  <span className="font-mono text-[11px] text-slate-400">{item.url}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {can('cms.edit') && (
                    <>
                      <button
                        type="button"
                        onClick={() => moveItem(idx, -1)}
                        disabled={idx === 0}
                        className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                        title="Move Up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(idx, 1)}
                        disabled={idx === locItems.length - 1}
                        className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                        title="Move Down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <PanelButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => toggleVisible.mutate(item)}
                      >
                        {item.is_visible ? 'Visible' : 'Hidden'}
                      </PanelButton>
                    </>
                  )}
                  {can('cms.delete') && (
                    <button
                      type="button"
                      onClick={() => removeItem.mutate(item.id)}
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </PanelCard>
      </div>
    </div>
  );
};


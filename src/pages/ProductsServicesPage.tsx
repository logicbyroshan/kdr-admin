import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, Save } from 'lucide-react';
import { panelApi } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PanelButton, PanelCard, StatusBadge } from '../components/ui/Primitives';

interface ProductItem {
  id: number;
  name: string;
  slug: string;
  tagline: string;
  short_description: string;
  full_description: string;
  status: string;
  product_url: string;
  accent_color: string;
  is_featured: boolean;
  is_published: boolean;
  display_order: number;
  features: Array<{ id: number; title: string; description: string; icon_name: string; is_roadmap: boolean }>;
}

interface ServiceItem {
  id: number;
  name: string;
  slug: string;
  short_description: string;
  full_description: string;
  icon_name: string;
  display_order: number;
  is_active: boolean;
  benefits: Array<{ id: number; title: string; description: string }>;
}

export const ProductsPage: React.FC = () => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<ProductItem | null>(null);
  const [form, setForm] = useState<Partial<ProductItem>>({});
  const [newFeatTitle, setNewFeatTitle] = useState('');
  const [newFeatDesc, setNewFeatDesc] = useState('');
  const [isRoadmap, setIsRoadmap] = useState(false);

  const { data: products = [] } = useQuery({
    queryKey: ['panel-products'],
    queryFn: async () => (await panelApi.get<ProductItem[]>('/products/')).data,
  });

  useEffect(() => {
    if (!selected && products.length > 0) {
      setSelected(products[0]);
      setForm(products[0]);
    }
  }, [products, selected]);

  const saveProduct = useMutation({
    mutationFn: async () => {
      if (selected && selected.id > 0) {
        return (await panelApi.patch<ProductItem>(`/products/${selected.id}/`, form)).data;
      }
      return (await panelApi.post<ProductItem>('/products/', form)).data;
    },
    onSuccess: (saved) => {
      setSelected(saved);
      setForm(saved);
      qc.invalidateQueries({ queryKey: ['panel-products'] });
    },
  });

  const addFeature = useMutation({
    mutationFn: async () =>
      panelApi.post('/product-features/', {
        product: selected!.id,
        title: newFeatTitle,
        description: newFeatDesc,
        icon_name: 'Layers',
        is_roadmap: isRoadmap,
      }),
    onSuccess: async () => {
      setNewFeatTitle('');
      setNewFeatDesc('');
      const refreshed = (await panelApi.get<ProductItem>(`/products/${selected!.id}/`)).data;
      setSelected(refreshed);
      qc.invalidateQueries({ queryKey: ['panel-products'] });
    },
  });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Products Manager</h2>
          <p className="text-xs text-slate-500">Manage CardFlow, VidyaFlow, PrintFlow, EazeFlow, and add new software products.</p>
        </div>
        {can('cms.edit') && (
          <PanelButton
            type="button"
            size="sm"
            onClick={() => {
              const blank: ProductItem = { id: 0, name: '', slug: '', tagline: '', short_description: '', full_description: '', status: 'active', product_url: '', accent_color: '#0062E3', is_featured: true, is_published: true, display_order: products.length + 1, features: [] };
              setSelected(blank);
              setForm(blank);
            }}
          >
            <Plus className="w-3.5 h-3.5" /> New Product
          </PanelButton>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <PanelCard className="lg:col-span-4 divide-y divide-slate-100">
          {products.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setSelected(p);
                setForm(p);
              }}
              className={`w-full text-left px-4 py-3 flex items-center justify-between hover:bg-slate-50 ${
                selected?.id === p.id ? 'bg-blue-50/70' : ''
              }`}
            >
              <div>
                <p className="text-xs font-semibold text-slate-900">{p.name}</p>
                <span className="font-mono text-[11px] text-slate-400">/{p.slug} • {p.features.length} features</span>
              </div>
              <StatusBadge status={p.is_published ? p.status : 'draft'} />
            </button>
          ))}
        </PanelCard>

        {selected && (
          <PanelCard className="lg:col-span-8 p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-semibold text-slate-900">
                {selected.id > 0 ? selected.name : 'Create New Product'}
              </h3>
              {can('cms.publish') && selected.id > 0 && (
                <PanelButton
                  type="button"
                  size="sm"
                  onClick={async () => {
                    const pub = (await panelApi.post<ProductItem>(`/products/${selected.id}/publish/`)).data;
                    setSelected(pub);
                    setForm(pub);
                    qc.invalidateQueries({ queryKey: ['panel-products'] });
                  }}
                >
                  <Check className="w-3.5 h-3.5" /> Publish
                </PanelButton>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Product Name</label>
                <input
                  value={form.name || ''}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded-md border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Slug</label>
                <input
                  value={form.slug || ''}
                  onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded-md border border-slate-200 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Tagline</label>
                <input
                  value={form.tagline || ''}
                  onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded-md border border-slate-200"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Short Description</label>
                <textarea
                  rows={2}
                  value={form.short_description || ''}
                  onChange={(e) => setForm((f) => ({ ...f, short_description: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded-md border border-slate-200"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Full Architecture Narrative</label>
                <textarea
                  rows={4}
                  value={form.full_description || ''}
                  onChange={(e) => setForm((f) => ({ ...f, full_description: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded-md border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Lifecycle Status</label>
                <select
                  value={form.status || 'active'}
                  onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded-md border border-slate-200 bg-white"
                >
                  <option value="active">Active Product</option>
                  <option value="mvp">MVP / Production Testing</option>
                  <option value="in_development">In Development</option>
                </select>
              </div>
              <div className="flex items-end pb-1 gap-4">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.is_published)}
                    onChange={(e) => setForm((f) => ({ ...f, is_published: e.target.checked }))}
                  />
                  <span>Visible / Published</span>
                </label>
              </div>
            </div>

            {can('cms.edit') && (
              <PanelButton type="button" onClick={() => saveProduct.mutate()} disabled={saveProduct.isPending}>
                <Save className="w-3.5 h-3.5" /> {saveProduct.isPending ? 'Saving...' : 'Save Product Changes'}
              </PanelButton>
            )}

            {selected.id > 0 && (
              <div className="pt-4 border-t border-slate-100 space-y-3">
                <h4 className="font-semibold text-slate-800">Verified Capabilities & Roadmap Items</h4>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {selected.features.map((feat) => (
                    <div key={feat.id} className="p-2.5 rounded bg-slate-50 border border-slate-200 flex justify-between gap-2">
                      <div>
                        <p className="font-medium text-slate-900">
                          {feat.title}{' '}
                          {feat.is_roadmap && (
                            <span className="text-[10px] font-mono bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">Roadmap</span>
                          )}
                        </p>
                        <p className="text-slate-600">{feat.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
                {can('cms.edit') && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <input
                      placeholder="Feature title"
                      value={newFeatTitle}
                      onChange={(e) => setNewFeatTitle(e.target.value)}
                      className="px-2.5 py-1.5 rounded border border-slate-200 flex-1 min-w-[150px]"
                    />
                    <input
                      placeholder="Description"
                      value={newFeatDesc}
                      onChange={(e) => setNewFeatDesc(e.target.value)}
                      className="px-2.5 py-1.5 rounded border border-slate-200 flex-1 min-w-[200px]"
                    />
                    <label className="inline-flex items-center gap-1.5 text-[11px]">
                      <input type="checkbox" checked={isRoadmap} onChange={(e) => setIsRoadmap(e.target.checked)} />
                      Roadmap
                    </label>
                    <PanelButton type="button" variant="secondary" size="sm" onClick={() => addFeature.mutate()}>
                      Add Feature
                    </PanelButton>
                  </div>
                )}
              </div>
            )}
          </PanelCard>
        )}
      </div>
    </div>
  );
};

export const ServicesPage: React.FC = () => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<ServiceItem | null>(null);
  const [form, setForm] = useState<Partial<ServiceItem>>({});

  const { data: services = [] } = useQuery({
    queryKey: ['panel-services'],
    queryFn: async () => (await panelApi.get<ServiceItem[]>('/services/')).data,
  });

  useEffect(() => {
    if (!selected && services.length > 0) {
      setSelected(services[0]);
      setForm(services[0]);
    }
  }, [services, selected]);

  const saveService = useMutation({
    mutationFn: async () => {
      if (selected && selected.id > 0) {
        return (await panelApi.patch<ServiceItem>(`/services/${selected.id}/`, form)).data;
      }
      return (await panelApi.post<ServiceItem>('/services/', form)).data;
    },
    onSuccess: (saved) => {
      setSelected(saved);
      setForm(saved);
      qc.invalidateQueries({ queryKey: ['panel-services'] });
    },
  });

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Engineering Services Manager</h2>
        <p className="text-xs text-slate-500">Manage Website Development, Software Development, Business Tech Solutions, and Maintenance.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <PanelCard className="lg:col-span-4 divide-y divide-slate-100">
          {services.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setSelected(s);
                setForm(s);
              }}
              className={`w-full text-left px-4 py-3 flex items-center justify-between hover:bg-slate-50 ${
                selected?.id === s.id ? 'bg-blue-50/70' : ''
              }`}
            >
              <div>
                <p className="text-xs font-semibold text-slate-900">{s.name}</p>
                <span className="font-mono text-[11px] text-slate-400">/{s.slug}</span>
              </div>
              <StatusBadge status={s.is_active ? 'active' : 'draft'} />
            </button>
          ))}
        </PanelCard>

        {selected && (
          <PanelCard className="lg:col-span-8 p-5 space-y-4 text-xs">
            <h3 className="text-sm font-semibold text-slate-900 pb-2 border-b border-slate-100">{selected.name}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Service Name</label>
                <input
                  value={form.name || ''}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded-md border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Display Order</label>
                <input
                  type="number"
                  value={form.display_order || 0}
                  onChange={(e) => setForm((f) => ({ ...f, display_order: Number(e.target.value) }))}
                  className="w-full px-3 py-1.5 rounded-md border border-slate-200"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Short Description</label>
                <textarea
                  rows={2}
                  value={form.short_description || ''}
                  onChange={(e) => setForm((f) => ({ ...f, short_description: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded-md border border-slate-200"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Full Technical Narrative</label>
                <textarea
                  rows={4}
                  value={form.full_description || ''}
                  onChange={(e) => setForm((f) => ({ ...f, full_description: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded-md border border-slate-200"
                />
              </div>
            </div>
            {can('cms.edit') && (
              <PanelButton type="button" onClick={() => saveService.mutate()} disabled={saveService.isPending}>
                <Save className="w-3.5 h-3.5" /> {saveService.isPending ? 'Saving...' : 'Save Service'}
              </PanelButton>
            )}
          </PanelCard>
        )}
      </div>
    </div>
  );
};

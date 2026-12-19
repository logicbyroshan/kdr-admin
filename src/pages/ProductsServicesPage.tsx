import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Check, Eye, ImagePlus, Layers, Plus, RotateCcw, Save, ServerCog, Trash2, Wrench } from 'lucide-react';
import { panelApi, PUBLIC_SITE_URL } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { SectionFAQManager, SectionPricingManager } from '../components/cms/SectionCommerceBlocks';
import { KDRCheckbox, KDRConfirmDialog, KDRInput, KDRSelect, KDRSwitch, KDRTextarea } from '../components/ui/FormControls';
import { AlertBanner, EmptyState, PanelButton, PanelCard, StatusBadge } from '../components/ui/Primitives';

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
  screenshots?: Array<{ id: number; product: number; caption: string; image: string; display_order: number }>;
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

const slugify = (val: string) =>
  val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const extractError = (err: unknown, fallback: string) => {
  const e = err as { response?: { data?: unknown }; message?: string };
  return `${fallback}: ${e.response?.data ? JSON.stringify(e.response.data) : e.message}`;
};

const ProductsOverview: React.FC<{ tabStrip?: React.ReactNode }> = ({ tabStrip }) => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<ProductItem | null>(null);
  const [form, setForm] = useState<Partial<ProductItem>>({});
  const [slugLocked, setSlugLocked] = useState(false);
  const [newFeatTitle, setNewFeatTitle] = useState('');
  const [newFeatDesc, setNewFeatDesc] = useState('');
  const [isRoadmap, setIsRoadmap] = useState(false);
  const [shotCaption, setShotCaption] = useState('');
  const [shotFile, setShotFile] = useState<File | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'product' | 'feature' | 'screenshot';
    id: number;
    label: string;
  } | null>(null);

  const { data: products = [], isLoading } = useQuery({
    queryKey: ['panel-products'],
    queryFn: async () => (await panelApi.get<ProductItem[]>('/products/')).data,
  });

  useEffect(() => {
    if (!selected && products.length > 0) {
      setSelected(products[0]);
      setForm(products[0]);
      setSlugLocked(true);
    }
  }, [products, selected]);

  const selectProduct = (p: ProductItem, isNew = false) => {
    setSelected(p);
    setForm(p);
    setSlugLocked(!isNew);
    setFeedback(null);
  };

  const saveProduct = useMutation({
    mutationFn: async () => {
      const cleanPayload = {
        name: form.name || '',
        slug: form.slug || '',
        tagline: form.tagline || '',
        short_description: form.short_description || '',
        full_description: form.full_description || '',
        status: form.status || 'active',
        product_url: form.product_url || '',
        accent_color: form.accent_color || '#0062E3',
        is_featured: Boolean(form.is_featured),
        is_published: Boolean(form.is_published),
        display_order: Number(form.display_order || 0),
      };
      if (selected && selected.id > 0) {
        return (
          await panelApi.patch<ProductItem>(`/products/${selected.id}/`, {
            ...cleanPayload,
            draft_payload: cleanPayload,
          })
        ).data;
      }
      return (await panelApi.post<ProductItem>('/products/', cleanPayload)).data;
    },
    onSuccess: (saved) => {
      setSelected(saved);
      setForm(saved);
      setSlugLocked(true);
      setFeedback(`Saved product "${saved.name}".`);
      qc.invalidateQueries({ queryKey: ['panel-products'] });
    },
    onError: (err: unknown) => setFeedback(extractError(err, 'Error saving product')),
  });

  const publishProduct = useMutation({
    mutationFn: async (id: number) => (await panelApi.post<ProductItem>(`/products/${id}/publish/`)).data,
    onSuccess: (pub) => {
      setSelected(pub);
      setForm(pub);
      setFeedback(`Published product "${pub.name}".`);
      qc.invalidateQueries({ queryKey: ['panel-products'] });
    },
    onError: (err: unknown) => setFeedback(extractError(err, 'Publish error')),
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
      setIsRoadmap(false);
      const refreshed = (await panelApi.get<ProductItem>(`/products/${selected!.id}/`)).data;
      setSelected(refreshed);
      setForm(refreshed);
      setFeedback('Added product feature.');
      qc.invalidateQueries({ queryKey: ['panel-products'] });
    },
    onError: (err: unknown) => setFeedback(extractError(err, 'Error adding feature')),
  });

  const deleteProduct = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/products/${id}/`),
    onSuccess: () => {
      setSelected(null);
      setForm({});
      setConfirmDelete(null);
      setFeedback('Product deleted.');
      qc.invalidateQueries({ queryKey: ['panel-products'] });
    },
    onError: (err: unknown) => {
      setConfirmDelete(null);
      setFeedback(extractError(err, 'Error deleting product'));
    },
  });

  const deleteFeature = useMutation({
    mutationFn: async (featId: number) => panelApi.delete(`/product-features/${featId}/`),
    onSuccess: async () => {
      setConfirmDelete(null);
      if (selected && selected.id > 0) {
        const refreshed = (await panelApi.get<ProductItem>(`/products/${selected.id}/`)).data;
        setSelected(refreshed);
        setForm(refreshed);
      }
      setFeedback('Deleted product feature.');
      qc.invalidateQueries({ queryKey: ['panel-products'] });
    },
    onError: (err: unknown) => {
      setConfirmDelete(null);
      setFeedback(extractError(err, 'Error deleting feature'));
    },
  });

  const addScreenshot = useMutation({
    mutationFn: async () => {
      const fd = new FormData();
      fd.append('product', String(selected!.id));
      fd.append('caption', shotCaption || 'Product UI');
      fd.append('display_order', String((selected?.screenshots?.length || 0) + 1));
      if (shotFile) fd.append('image', shotFile);
      return panelApi.post('/product-screenshots/', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    },
    onSuccess: async () => {
      setShotCaption('');
      setShotFile(null);
      const refreshed = (await panelApi.get<ProductItem>(`/products/${selected!.id}/`)).data;
      setSelected(refreshed);
      setForm(refreshed);
      setFeedback('Uploaded product screenshot.');
      qc.invalidateQueries({ queryKey: ['panel-products'] });
    },
    onError: (err: unknown) => setFeedback(extractError(err, 'Screenshot upload error')),
  });

  const deleteScreenshot = useMutation({
    mutationFn: async (shotId: number) => panelApi.delete(`/product-screenshots/${shotId}/`),
    onSuccess: async () => {
      setConfirmDelete(null);
      if (selected && selected.id > 0) {
        const refreshed = (await panelApi.get<ProductItem>(`/products/${selected.id}/`)).data;
        setSelected(refreshed);
        setForm(refreshed);
      }
      setFeedback('Deleted product screenshot.');
      qc.invalidateQueries({ queryKey: ['panel-products'] });
    },
    onError: (err: unknown) => {
      setConfirmDelete(null);
      setFeedback(extractError(err, 'Error deleting screenshot'));
    },
  });

  const executeConfirm = () => {
    if (!confirmDelete) return;
    if (confirmDelete.kind === 'product') deleteProduct.mutate(confirmDelete.id);
    else if (confirmDelete.kind === 'feature') deleteFeature.mutate(confirmDelete.id);
    else deleteScreenshot.mutate(confirmDelete.id);
  };

  return (
    <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden flex flex-col gap-4">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
        {tabStrip}
        {can('cms.edit') && (
          <PanelButton
            type="button"
            size="sm"
            onClick={() =>
              selectProduct(
                {
                  id: 0,
                  name: '',
                  slug: '',
                  tagline: '',
                  short_description: '',
                  full_description: '',
                  status: 'active',
                  product_url: '',
                  accent_color: '#0062E3',
                  is_featured: true,
                  is_published: true,
                  display_order: products.length + 1,
                  features: [],
                },
                true
              )
            }
          >
            <Plus className="w-3.5 h-3.5" /> New Product
          </PanelButton>
        )}
      </div>

      {feedback && <AlertBanner message={feedback} onDismiss={() => setFeedback(null)} />}

      <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] gap-5 items-stretch">
        <PanelCard
          className={`${
            selected ? 'lg:col-span-4 xl:col-span-3' : 'lg:col-span-12'
          } lg:h-full lg:min-h-0 flex flex-col overflow-hidden`}
        >
          <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between shrink-0">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Products ({products.length})
            </span>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100">
            {isLoading ? (
              <div className="p-4 space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-11 bg-slate-100 rounded animate-pulse" />
                ))}
              </div>
            ) : products.length === 0 ? (
              <EmptyState
                icon={<Layers className="w-5 h-5" />}
                title="No products yet"
                description="Create your first software product to publish it on the landing site."
              />
            ) : (
              products.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => selectProduct(p)}
                  className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 transition-colors hover:bg-slate-50 ${
                    selected?.id === p.id ? 'bg-blue-50/70 border-l-2 border-l-[#0062E3]' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">{p.name}</p>
                    <span className="font-mono text-[11px] text-slate-400">
                      /{p.slug} • {p.features.length} features
                    </span>
                  </div>
                  <StatusBadge status={p.is_published ? p.status : 'draft'} />
                </button>
              ))
            )}
          </div>
        </PanelCard>

        {selected && (
          <PanelCard className="lg:col-span-8 xl:col-span-9 lg:h-full lg:min-h-0 lg:overflow-y-auto p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: form.accent_color || '#0062E3' }}
                />
                <h3 className="text-sm font-semibold text-slate-900 truncate">
                  {selected.id > 0 ? selected.name : 'Create New Product'}
                </h3>
                {selected.id > 0 && <StatusBadge status={selected.is_published ? selected.status : 'draft'} />}
              </div>
              {selected.id > 0 && (
                <div className="flex items-center gap-2">
                  {can('cms.publish') && (
                    <PanelButton
                      type="button"
                      size="sm"
                      loading={publishProduct.isPending}
                      onClick={() => publishProduct.mutate(selected.id)}
                    >
                      <Check className="w-3.5 h-3.5" /> Publish
                    </PanelButton>
                  )}
                  {can('cms.delete') && (
                    <PanelButton
                      type="button"
                      variant="danger"
                      size="sm"
                      loading={deleteProduct.isPending}
                      onClick={() =>
                        setConfirmDelete({ kind: 'product', id: selected.id, label: `product "${selected.name}"` })
                      }
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </PanelButton>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <KDRInput
                label="Product Name"
                required
                value={form.name || ''}
                onChange={(e) => {
                  const name = e.target.value;
                  setForm((f) => ({ ...f, name, ...(slugLocked ? {} : { slug: slugify(name) }) }));
                }}
                placeholder="OfficeFlow Pro"
              />
              <KDRInput
                label="Slug"
                required
                className="font-mono"
                value={form.slug || ''}
                onChange={(e) => {
                  setSlugLocked(true);
                  setForm((f) => ({ ...f, slug: e.target.value }));
                }}
                placeholder="officeflow"
              />
              <div className="sm:col-span-2">
                <KDRInput
                  label="Tagline"
                  value={form.tagline || ''}
                  onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))}
                  placeholder="High-volume automated ID card composition platform"
                />
              </div>
              <div className="sm:col-span-2">
                <KDRTextarea
                  label="Short Description"
                  rows={2}
                  value={form.short_description || ''}
                  onChange={(e) => setForm((f) => ({ ...f, short_description: e.target.value }))}
                />
              </div>
              <div className="sm:col-span-2">
                <KDRTextarea
                  label="Full Architecture Narrative"
                  rows={4}
                  value={form.full_description || ''}
                  onChange={(e) => setForm((f) => ({ ...f, full_description: e.target.value }))}
                />
              </div>
              <KDRSelect
                label="Lifecycle Status"
                value={form.status || 'active'}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
              >
                <option value="active">Active Product</option>
                <option value="mvp">MVP / Production Testing</option>
                <option value="in_development">In Development</option>
              </KDRSelect>
              <KDRInput
                label="Product URL"
                className="font-mono"
                value={form.product_url || ''}
                onChange={(e) => setForm((f) => ({ ...f, product_url: e.target.value }))}
                placeholder="https://kdrsoftwares.in/products/officeflow/"
              />
              <KDRInput
                label="Accent Color"
                className="font-mono"
                value={form.accent_color || '#0062E3'}
                onChange={(e) => setForm((f) => ({ ...f, accent_color: e.target.value }))}
              />
              <KDRInput
                label="Display Order"
                type="number"
                value={form.display_order || 0}
                onChange={(e) => setForm((f) => ({ ...f, display_order: Number(e.target.value) }))}
              />
              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <KDRSwitch
                  checked={Boolean(form.is_published)}
                  onChange={(val) => setForm((f) => ({ ...f, is_published: val }))}
                  label="Visible / Published"
                  description="Include this product in public storefront API responses."
                />
                <KDRSwitch
                  checked={Boolean(form.is_featured)}
                  onChange={(val) => setForm((f) => ({ ...f, is_featured: val }))}
                  label="Featured on Homepage"
                  description="Highlight in primary homepage showcase slots."
                />
              </div>
            </div>

            {can('cms.edit') && (
              <div className="pt-2 border-t border-slate-100">
                <PanelButton
                  type="button"
                  onClick={() => saveProduct.mutate()}
                  loading={saveProduct.isPending}
                  disabled={!form.name?.trim() || !form.slug?.trim()}
                >
                  <Save className="w-3.5 h-3.5" /> {saveProduct.isPending ? 'Saving...' : 'Save Product Changes'}
                </PanelButton>
              </div>
            )}

            {selected.id > 0 && (
              <div className="pt-4 border-t border-slate-100 space-y-3 text-xs">
                <h4 className="font-semibold text-slate-800">
                  Verified Capabilities &amp; Roadmap Items ({selected.features.length})
                </h4>
                {selected.features.length > 0 ? (
                  <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                    {selected.features.map((feat) => (
                      <div
                        key={feat.id}
                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex justify-between items-start gap-2"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-medium text-slate-900">{feat.title}</p>
                            {feat.is_roadmap && <StatusBadge status="scheduled" />}
                          </div>
                          {feat.description && <p className="text-slate-600 mt-0.5">{feat.description}</p>}
                        </div>
                        {can('cms.delete') && (
                          <PanelButton
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() =>
                              setConfirmDelete({ kind: 'feature', id: feat.id, label: `feature "${feat.title}"` })
                            }
                            aria-label={`Delete ${feat.title}`}
                            title="Delete feature"
                            className="text-slate-400 hover:text-rose-600 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </PanelButton>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-400">No features documented yet.</p>
                )}

                {can('cms.edit') && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <KDRInput
                      placeholder="Feature title"
                      value={newFeatTitle}
                      onChange={(e) => setNewFeatTitle(e.target.value)}
                      className="min-w-[160px]"
                    />
                    <KDRInput
                      placeholder="Description"
                      value={newFeatDesc}
                      onChange={(e) => setNewFeatDesc(e.target.value)}
                      className="min-w-[220px]"
                    />
                    <div className="px-2">
                      <KDRCheckbox
                        size="sm"
                        checked={isRoadmap}
                        onChange={setIsRoadmap}
                        label="Roadmap"
                      />
                    </div>
                    <PanelButton
                      type="button"
                      variant="secondary"
                      size="md"
                      loading={addFeature.isPending}
                      disabled={!newFeatTitle.trim()}
                      onClick={() => addFeature.mutate()}
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Feature
                    </PanelButton>
                  </div>
                )}
              </div>
            )}

            {selected.id > 0 && (
              <div className="pt-4 border-t border-slate-100 space-y-3 text-xs">
                <h4 className="font-semibold text-slate-800">
                  Product Screenshots ({selected.screenshots?.length || 0})
                </h4>
                {(selected.screenshots?.length || 0) > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                    {(selected.screenshots || []).map((shot) => (
                      <div
                        key={shot.id}
                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-800 truncate">{shot.caption || 'Screenshot'}</p>
                          <p className="text-[11px] font-mono text-slate-400 truncate">{shot.image}</p>
                        </div>
                        {can('cms.delete') && (
                          <PanelButton
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() =>
                              setConfirmDelete({
                                kind: 'screenshot',
                                id: shot.id,
                                label: `screenshot "${shot.caption || shot.id}"`,
                              })
                            }
                            aria-label="Delete screenshot"
                            title="Delete screenshot"
                            className="text-slate-400 hover:text-rose-600 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </PanelButton>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {can('cms.edit') && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <KDRInput
                      placeholder="Screenshot caption"
                      value={shotCaption}
                      onChange={(e) => setShotCaption(e.target.value)}
                      className="min-w-[160px]"
                    />
                    <label className="inline-flex items-center px-3 h-9 rounded-md border border-slate-200 bg-white text-xs text-slate-600 cursor-pointer hover:border-slate-300">
                      <span className="truncate max-w-[180px]">{shotFile ? shotFile.name : 'Choose image file...'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => setShotFile(e.target.files?.[0] || null)}
                        className="sr-only"
                      />
                    </label>
                    <PanelButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={addScreenshot.isPending}
                      disabled={!shotFile}
                      onClick={() => addScreenshot.mutate()}
                    >
                      <ImagePlus className="w-3.5 h-3.5" />{' '}
                      {addScreenshot.isPending ? 'Uploading...' : 'Upload Screenshot'}
                    </PanelButton>
                  </div>
                )}
              </div>
            )}
          </PanelCard>
        )}
      </div>

      <KDRConfirmDialog
        isOpen={Boolean(confirmDelete)}
        title={`Delete ${confirmDelete?.kind || 'item'}`}
        message={`Are you sure you want to permanently remove ${confirmDelete?.label}?`}
        confirmLabel="Delete"
        danger
        loading={deleteProduct.isPending || deleteFeature.isPending || deleteScreenshot.isPending}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={executeConfirm}
      />
    </div>
  );
};

const ServicesOverview: React.FC<{ tabStrip?: React.ReactNode }> = ({ tabStrip }) => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<ServiceItem | null>(null);
  const [form, setForm] = useState<Partial<ServiceItem>>({});
  const [slugLocked, setSlugLocked] = useState(false);
  const [newBenTitle, setNewBenTitle] = useState('');
  const [newBenDesc, setNewBenDesc] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'service' | 'benefit';
    id: number;
    label: string;
  } | null>(null);

  const { data: services = [], isLoading } = useQuery({
    queryKey: ['panel-services'],
    queryFn: async () => (await panelApi.get<ServiceItem[]>('/services/')).data,
  });

  useEffect(() => {
    if (!selected && services.length > 0) {
      setSelected(services[0]);
      setForm(services[0]);
      setSlugLocked(true);
    }
  }, [services, selected]);

  const selectService = (s: ServiceItem, isNew = false) => {
    setSelected(s);
    setForm(s);
    setSlugLocked(!isNew);
    setFeedback(null);
  };

  const saveService = useMutation({
    mutationFn: async () => {
      const cleanPayload = {
        name: form.name || '',
        slug: form.slug || '',
        short_description: form.short_description || '',
        full_description: form.full_description || '',
        icon_name: form.icon_name || 'Code2',
        display_order: Number(form.display_order || 0),
        is_active: Boolean(form.is_active),
      };
      if (selected && selected.id > 0) {
        return (
          await panelApi.patch<ServiceItem>(`/services/${selected.id}/`, {
            ...cleanPayload,
            draft_payload: cleanPayload,
          })
        ).data;
      }
      return (await panelApi.post<ServiceItem>('/services/', cleanPayload)).data;
    },
    onSuccess: (saved) => {
      setSelected(saved);
      setForm(saved);
      setSlugLocked(true);
      setFeedback(`Saved service "${saved.name}".`);
      qc.invalidateQueries({ queryKey: ['panel-services'] });
    },
    onError: (err: unknown) => setFeedback(extractError(err, 'Error saving service')),
  });

  const publishService = useMutation({
    mutationFn: async (id: number) => (await panelApi.post<ServiceItem>(`/services/${id}/publish/`)).data,
    onSuccess: (pub) => {
      setSelected(pub);
      setForm(pub);
      setFeedback(`Published service "${pub.name}".`);
      qc.invalidateQueries({ queryKey: ['panel-services'] });
    },
    onError: (err: unknown) => setFeedback(extractError(err, 'Publish error')),
  });

  const deleteService = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/services/${id}/`),
    onSuccess: () => {
      setSelected(null);
      setForm({});
      setConfirmDelete(null);
      setFeedback('Service deleted.');
      qc.invalidateQueries({ queryKey: ['panel-services'] });
    },
    onError: (err: unknown) => {
      setConfirmDelete(null);
      setFeedback(extractError(err, 'Error deleting service'));
    },
  });

  const addBenefit = useMutation({
    mutationFn: async () =>
      panelApi.post('/service-benefits/', {
        service: selected!.id,
        title: newBenTitle,
        description: newBenDesc,
        display_order: (selected?.benefits?.length || 0) + 1,
      }),
    onSuccess: async () => {
      setNewBenTitle('');
      setNewBenDesc('');
      const refreshed = (await panelApi.get<ServiceItem>(`/services/${selected!.id}/`)).data;
      setSelected(refreshed);
      setForm(refreshed);
      setFeedback('Added service benefit.');
      qc.invalidateQueries({ queryKey: ['panel-services'] });
    },
    onError: (err: unknown) => setFeedback(extractError(err, 'Error adding benefit')),
  });

  const deleteBenefit = useMutation({
    mutationFn: async (benefitId: number) => panelApi.delete(`/service-benefits/${benefitId}/`),
    onSuccess: async () => {
      setConfirmDelete(null);
      if (selected && selected.id > 0) {
        const refreshed = (await panelApi.get<ServiceItem>(`/services/${selected.id}/`)).data;
        setSelected(refreshed);
        setForm(refreshed);
      }
      setFeedback('Deleted service benefit.');
      qc.invalidateQueries({ queryKey: ['panel-services'] });
    },
    onError: (err: unknown) => {
      setConfirmDelete(null);
      setFeedback(extractError(err, 'Error deleting benefit'));
    },
  });

  return (
    <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden flex flex-col gap-4">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
        {tabStrip}
        {can('cms.edit') && (
          <PanelButton
            type="button"
            size="sm"
            onClick={() =>
              selectService(
                {
                  id: 0,
                  name: '',
                  slug: '',
                  short_description: '',
                  full_description: '',
                  icon_name: 'Code2',
                  display_order: services.length + 1,
                  is_active: true,
                  benefits: [],
                },
                true
              )
            }
          >
            <Plus className="w-3.5 h-3.5" /> New Service
          </PanelButton>
        )}
      </div>

      {feedback && <AlertBanner message={feedback} onDismiss={() => setFeedback(null)} />}

      <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] gap-5 items-stretch">
        <PanelCard
          className={`${
            selected ? 'lg:col-span-4 xl:col-span-3' : 'lg:col-span-12'
          } lg:h-full lg:min-h-0 flex flex-col overflow-hidden`}
        >
          <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-100 shrink-0">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Services ({services.length})
            </span>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100">
            {isLoading ? (
              <div className="p-4 space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-11 bg-slate-100 rounded animate-pulse" />
                ))}
              </div>
            ) : services.length === 0 ? (
              <EmptyState
                icon={<ServerCog className="w-5 h-5" />}
                title="No services yet"
                description="Add an engineering service to display on the website."
              />
            ) : (
              services.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => selectService(s)}
                  className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 transition-colors hover:bg-slate-50 ${
                    selected?.id === s.id ? 'bg-blue-50/70 border-l-2 border-l-[#0062E3]' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">{s.name}</p>
                    <span className="font-mono text-[11px] text-slate-400">/{s.slug}</span>
                  </div>
                  <StatusBadge status={s.is_active ? 'active' : 'draft'} />
                </button>
              ))
            )}
          </div>
        </PanelCard>

        {selected && (
          <PanelCard className="lg:col-span-8 xl:col-span-9 lg:h-full lg:min-h-0 lg:overflow-y-auto p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5 min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 truncate">
                  {selected.id > 0 ? selected.name : 'Create New Service'}
                </h3>
                {selected.id > 0 && <StatusBadge status={selected.is_active ? 'active' : 'draft'} />}
              </div>
              {selected.id > 0 && (
                <div className="flex items-center gap-2">
                  {can('cms.publish') && (
                    <PanelButton
                      type="button"
                      size="sm"
                      loading={publishService.isPending}
                      onClick={() => publishService.mutate(selected.id)}
                    >
                      <Check className="w-3.5 h-3.5" /> Publish
                    </PanelButton>
                  )}
                  {can('cms.delete') && (
                    <PanelButton
                      type="button"
                      variant="danger"
                      size="sm"
                      loading={deleteService.isPending}
                      onClick={() =>
                        setConfirmDelete({ kind: 'service', id: selected.id, label: `service "${selected.name}"` })
                      }
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </PanelButton>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <KDRInput
                label="Service Name"
                required
                value={form.name || ''}
                onChange={(e) => {
                  const name = e.target.value;
                  setForm((f) => ({ ...f, name, ...(slugLocked ? {} : { slug: slugify(name) }) }));
                }}
              />
              <KDRInput
                label="Slug"
                required
                className="font-mono"
                value={form.slug || ''}
                onChange={(e) => {
                  setSlugLocked(true);
                  setForm((f) => ({ ...f, slug: e.target.value }));
                }}
              />
              <KDRInput
                label="Display Order"
                type="number"
                value={form.display_order || 0}
                onChange={(e) => setForm((f) => ({ ...f, display_order: Number(e.target.value) }))}
              />
              <div className="flex items-end pb-0.5">
                <KDRSwitch
                  checked={Boolean(form.is_active)}
                  onChange={(val) => setForm((f) => ({ ...f, is_active: val }))}
                  label="Active / Visible on Public Site"
                />
              </div>
              <div className="sm:col-span-2">
                <KDRTextarea
                  label="Short Description"
                  rows={2}
                  value={form.short_description || ''}
                  onChange={(e) => setForm((f) => ({ ...f, short_description: e.target.value }))}
                />
              </div>
              <div className="sm:col-span-2">
                <KDRTextarea
                  label="Full Technical Narrative"
                  rows={4}
                  value={form.full_description || ''}
                  onChange={(e) => setForm((f) => ({ ...f, full_description: e.target.value }))}
                />
              </div>
            </div>

            {can('cms.edit') && (
              <div className="pt-2 border-t border-slate-100">
                <PanelButton
                  type="button"
                  onClick={() => saveService.mutate()}
                  loading={saveService.isPending}
                  disabled={!form.name?.trim() || !form.slug?.trim()}
                >
                  <Save className="w-3.5 h-3.5" /> {saveService.isPending ? 'Saving...' : 'Save Service'}
                </PanelButton>
              </div>
            )}

            {selected.id > 0 && (
              <div className="pt-4 border-t border-slate-100 space-y-3 text-xs">
                <h4 className="font-semibold text-slate-800">
                  Service Benefits ({selected.benefits?.length || 0})
                </h4>
                {(selected.benefits?.length || 0) > 0 ? (
                  <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                    {(selected.benefits || []).map((ben) => (
                      <div
                        key={ben.id}
                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex justify-between items-start gap-2"
                      >
                        <div>
                          <p className="font-medium text-slate-900">{ben.title}</p>
                          {ben.description && <p className="text-slate-600 mt-0.5">{ben.description}</p>}
                        </div>
                        {can('cms.delete') && (
                          <PanelButton
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() =>
                              setConfirmDelete({ kind: 'benefit', id: ben.id, label: `benefit "${ben.title}"` })
                            }
                            aria-label={`Delete ${ben.title}`}
                            title="Delete benefit"
                            className="text-slate-400 hover:text-rose-600 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </PanelButton>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-400">No service benefits added yet.</p>
                )}

                {can('cms.edit') && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <KDRInput
                      placeholder="Benefit title"
                      value={newBenTitle}
                      onChange={(e) => setNewBenTitle(e.target.value)}
                      className="min-w-[160px]"
                    />
                    <KDRInput
                      placeholder="Description"
                      value={newBenDesc}
                      onChange={(e) => setNewBenDesc(e.target.value)}
                      className="min-w-[220px]"
                    />
                    <PanelButton
                      type="button"
                      variant="secondary"
                      size="md"
                      loading={addBenefit.isPending}
                      disabled={!newBenTitle.trim()}
                      onClick={() => addBenefit.mutate()}
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Benefit
                    </PanelButton>
                  </div>
                )}
              </div>
            )}
          </PanelCard>
        )}
      </div>

      <KDRConfirmDialog
        isOpen={Boolean(confirmDelete)}
        title={`Delete ${confirmDelete?.kind || 'item'}`}
        message={`Are you sure you want to permanently remove ${confirmDelete?.label}?`}
        confirmLabel="Delete"
        danger
        loading={deleteService.isPending || deleteBenefit.isPending}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (!confirmDelete) return;
          if (confirmDelete.kind === 'service') deleteService.mutate(confirmDelete.id);
          else deleteBenefit.mutate(confirmDelete.id);
        }}
      />
    </div>
  );
};

type SectionSubTab = 'overview' | 'pricing' | 'faqs';

const SectionTabStrip: React.FC<{
  active: SectionSubTab;
  onChange: (tab: SectionSubTab) => void;
  mainLabel: string;
  bordered?: boolean;
}> = ({ active, onChange, mainLabel, bordered = false }) => (
  <div
    className={`shrink-0 flex flex-wrap items-center gap-1.5 text-xs ${
      bordered ? 'border-b border-slate-200 pb-2.5' : ''
    }`}
  >
    {[
      { key: 'overview' as const, label: mainLabel },
      { key: 'pricing' as const, label: 'Pricing Section' },
      { key: 'faqs' as const, label: 'FAQs Section' },
    ].map((t) => (
      <button
        key={t.key}
        type="button"
        onClick={() => onChange(t.key)}
        className={`h-8 px-3 rounded-md font-medium transition-colors ${
          active === t.key
            ? 'bg-[#0062E3] text-white shadow-xs'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        {t.label}
      </button>
    ))}
  </div>
);

const useSectionTab = (): [SectionSubTab, (t: SectionSubTab) => void] => {
  const [searchParams, setSearchParams] = useSearchParams();
  const raw = (searchParams.get('tab') || 'overview') as SectionSubTab;
  const tab: SectionSubTab = ['overview', 'pricing', 'faqs'].includes(raw) ? raw : 'overview';
  return [tab, (t) => setSearchParams(t === 'overview' ? {} : { tab: t }, { replace: true })];
};

export const ProductsPage: React.FC = () => {
  const [tab, setTab] = useSectionTab();
  const { data: products = [] } = useQuery({
    queryKey: ['panel-products'],
    queryFn: async () => (await panelApi.get<ProductItem[]>('/products/')).data,
  });
  if (tab === 'overview') {
    return <ProductsOverview tabStrip={<SectionTabStrip active={tab} onChange={setTab} mainLabel={`Products & Specs (${products.length})`} />} />;
  }
  return (
    <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden flex flex-col gap-3.5">
      <SectionTabStrip active={tab} onChange={setTab} mainLabel={`Products & Specs (${products.length})`} bordered />
      {tab === 'pricing' ? (
        <SectionPricingManager scope="products" products={products} title="Products Section Pricing" />
      ) : (
        <SectionFAQManager category="products" title="Products Section FAQs" />
      )}
    </div>
  );
};

export const ServicesPage: React.FC = () => {
  const [tab, setTab] = useSectionTab();
  const { data: services = [] } = useQuery({
    queryKey: ['panel-services'],
    queryFn: async () => (await panelApi.get<ServiceItem[]>('/services/')).data,
  });
  if (tab === 'overview') {
    return <ServicesOverview tabStrip={<SectionTabStrip active={tab} onChange={setTab} mainLabel={`Services & Benefits (${services.length})`} />} />;
  }
  return (
    <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden flex flex-col gap-3.5">
      <SectionTabStrip active={tab} onChange={setTab} mainLabel={`Services & Benefits (${services.length})`} bordered />
      {tab === 'pricing' ? (
        <SectionPricingManager scope="services" title="Services Section Pricing" />
      ) : (
        <SectionFAQManager category="services" title="Services Section FAQs" />
      )}
    </div>
  );
};

interface ToolRecord {
  id: number;
  name: string;
  slug: string;
  role: string;
  tagline: string;
  badge: string;
  status: string;
  accent_color: string;
  logo_url: string;
  starting_price: string;
  platform: string;
  audience: string;
  short_description: string;
  long_description: string;
  license_name: string;
  license_price: number;
  license_price_display: string;
  license_billing_period: string;
  license_tagline: string;
  license_features: string[];
  stats: Array<{ value: string; label: string; description: string }>;
  workflow_headline: string;
  workflow_subheadline: string;
  workflow_steps: Array<{ stepNumber: string; title: string; subtitle: string; detail: string; outcome: string }>;
  key_highlights: string[];
  features: Array<{ title: string; description: string; iconName?: string }>;
  system_requirements: string[];
  faqs: Array<{ question: string; answer: string }>;
  display_order: number;
  is_published: boolean;
  draft_payload?: Record<string, unknown> | null;
}

const ToolsOverview: React.FC<{ tabStrip?: React.ReactNode }> = ({ tabStrip }) => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<ToolRecord | null>(null);
  const [form, setForm] = useState<Partial<ToolRecord>>({});
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmDeleteTool, setConfirmDeleteTool] = useState<ToolRecord | null>(null);

  const { data: tools = [], isLoading } = useQuery({
    queryKey: ['panel-tools'],
    queryFn: async () => (await panelApi.get<ToolRecord[]>('/tools/')).data,
  });

  const openTool = (t: ToolRecord) => {
    const draft = (t.draft_payload && typeof t.draft_payload === 'object' ? t.draft_payload : {}) as Partial<ToolRecord>;
    setSelected(t);
    setForm({ ...t, ...draft });
    setPreviewUrl(null);
    setFeedback(null);
  };

  useEffect(() => {
    if (!selected && tools.length > 0) openTool(tools[0]);
  }, [tools, selected]);

  const { data: revisions = [] } = useQuery({
    queryKey: ['tool-revisions', selected?.id],
    enabled: Boolean(selected?.id),
    queryFn: async () =>
      (await panelApi.get<Array<{ id: number; revision_number: number }>>(`/tools/${selected!.id}/revisions/`)).data,
  });

  const startNewTool = (preset?: { name: string; slug: string }) => {
    const blank: ToolRecord = {
      id: 0,
      name: preset?.name || '',
      slug: preset?.slug || '',
      role: 'Desktop Productivity Utility',
      tagline: '',
      badge: 'Utility',
      status: 'Available',
      accent_color: '#0062E3',
      logo_url: '',
      starting_price: '₹199',
      platform: 'Windows Desktop (Offline)',
      audience: 'Print Bureaus, Schools & Offices',
      short_description: '',
      long_description: '',
      license_name: preset?.name ? `${preset.name} Lifetime License` : 'Lifetime License',
      license_price: 199,
      license_price_display: '₹199',
      license_billing_period: 'Lifetime',
      license_tagline: '',
      license_features: [],
      stats: [],
      workflow_headline: '',
      workflow_subheadline: '',
      workflow_steps: [],
      key_highlights: [],
      features: [],
      system_requirements: [],
      faqs: [],
      display_order: tools.length + 1,
      is_published: false,
    };
    openTool(blank);
  };

  const saveTool = useMutation({
    mutationFn: async () => {
      const cleanSlug = (form.slug || slugify(form.name || '')).replace(/^tool-/, '');
      const payload = {
        name: (form.name || '').trim(),
        slug: cleanSlug,
        role: form.role || '',
        tagline: form.tagline || '',
        badge: form.badge || 'Utility',
        status: form.status || 'Available',
        accent_color: form.accent_color || '#0062E3',
        logo_url: form.logo_url || '',
        starting_price: form.starting_price || '₹199',
        platform: form.platform || '',
        audience: form.audience || '',
        short_description: form.short_description || '',
        long_description: form.long_description || '',
        license_name: form.license_name || '',
        license_price: Number(form.license_price || 199),
        license_price_display: form.license_price_display || form.starting_price || '₹199',
        license_billing_period: form.license_billing_period || 'Lifetime',
        license_tagline: form.license_tagline || '',
        license_features: form.license_features || [],
        key_highlights: form.key_highlights || [],
        features: form.features || [],
        system_requirements: form.system_requirements || [],
        workflow_headline: form.workflow_headline || '',
        workflow_subheadline: form.workflow_subheadline || '',
        workflow_steps: form.workflow_steps || [],
        stats: form.stats || [],
        faqs: form.faqs || [],
        display_order: Number(form.display_order || 0),
        is_published: Boolean(form.is_published),
      };
      if (selected && selected.id > 0) {
        return (
          await panelApi.patch<ToolRecord>(`/tools/${selected.id}/`, {
            ...payload,
            draft_payload: payload,
          })
        ).data;
      }
      return (await panelApi.post<ToolRecord>('/tools/', payload)).data;
    },
    onSuccess: (saved) => {
      openTool(saved);
      setFeedback(`Saved tool "${saved.name}".`);
      qc.invalidateQueries({ queryKey: ['panel-tools'] });
    },
    onError: (err) => setFeedback(extractError(err, 'Save tool')),
  });

  const publishTool = useMutation({
    mutationFn: async (id: number) => (await panelApi.post<ToolRecord>(`/tools/${id}/publish/`, {})).data,
    onSuccess: (saved) => {
      openTool(saved);
      setFeedback(`Published tool "${saved.name}".`);
      qc.invalidateQueries({ queryKey: ['panel-tools'] });
    },
    onError: (err) => setFeedback(extractError(err, 'Publish tool')),
  });

  const deleteTool = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/tools/${id}/`),
    onSuccess: () => {
      setConfirmDeleteTool(null);
      setSelected(null);
      setFeedback('Tool deleted.');
      qc.invalidateQueries({ queryKey: ['panel-tools'] });
    },
    onError: (err) => {
      setConfirmDeleteTool(null);
      setFeedback(extractError(err, 'Delete tool'));
    },
  });

  const handlePreview = async () => {
    if (!selected || selected.id <= 0) return;
    try {
      const res = await panelApi.post<{ token: string }>(`/tools/${selected.id}/preview-token/`);
      setPreviewUrl(`${PUBLIC_SITE_URL}/tools/${selected.slug}?preview_token=${encodeURIComponent(res.data.token)}`);
    } catch (err) {
      setFeedback(extractError(err, 'Preview error'));
    }
  };

  return (
    <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden flex flex-col gap-4">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
        {tabStrip}
        {can('cms.edit') && (
          <PanelButton type="button" size="sm" onClick={() => startNewTool()}>
            <Plus className="w-3.5 h-3.5" /> New Tool
          </PanelButton>
        )}
      </div>
      {feedback && <AlertBanner message={feedback} onDismiss={() => setFeedback(null)} />}

      <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] gap-5 items-stretch">
        <PanelCard
          className={`${selected ? 'lg:col-span-4 xl:col-span-3' : 'lg:col-span-12'} lg:h-full lg:min-h-0 flex flex-col overflow-hidden`}
        >
          <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-100 shrink-0">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Tools ({tools.length})
            </span>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100">
            {isLoading ? (
              <div className="p-4 text-xs text-slate-500">Loading tools...</div>
            ) : tools.length === 0 ? (
              <EmptyState
                icon={<Wrench className="w-5 h-5" />}
                title="No tools created yet"
                description="Add utility tools like CorelMate, PDFsMate, TaskMate, or FolderMate."
                action={
                  can('cms.edit') ? (
                    <div className="flex flex-wrap justify-center gap-2">
                      {[
                        ['CorelMate', 'corelmate'],
                        ['PDFsMate', 'pdfsmate'],
                        ['TaskMate', 'taskmate'],
                        ['FolderMate', 'foldermate'],
                      ].map(([n, s]) => (
                        <PanelButton
                          key={s}
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => startNewTool({ name: n, slug: s })}
                        >
                          + {n}
                        </PanelButton>
                      ))}
                    </div>
                  ) : undefined
                }
              />
            ) : (
              tools.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => openTool(t)}
                  className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 hover:bg-slate-50 transition-colors ${
                    selected?.id === t.id ? 'bg-blue-50/70 border-l-2 border-l-[#0062E3]' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">{t.name}</p>
                    <span className="font-mono text-[11px] text-slate-400">/tools/{t.slug}/</span>
                  </div>
                  <StatusBadge status={t.is_published ? 'published' : 'draft'} />
                </button>
              ))
            )}
          </div>
        </PanelCard>

        {selected && (
          <PanelCard className="lg:col-span-8 xl:col-span-9 lg:h-full lg:min-h-0 lg:overflow-y-auto p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <h3 className="text-sm font-semibold text-slate-900">
                {selected.id > 0 ? selected.name : 'Create New Tool'}
              </h3>
              {selected.id > 0 && (
                <div className="flex items-center gap-2">
                  <PanelButton type="button" variant="secondary" size="sm" onClick={handlePreview}>
                    <Eye className="w-3.5 h-3.5" /> Preview
                  </PanelButton>
                  {can('cms.publish') && (
                    <PanelButton
                      type="button"
                      size="sm"
                      loading={publishTool.isPending}
                      onClick={() => publishTool.mutate(selected.id)}
                    >
                      <Check className="w-3.5 h-3.5" /> Publish
                    </PanelButton>
                  )}
                  {can('cms.delete') && (
                    <PanelButton type="button" variant="danger" size="sm" onClick={() => setConfirmDeleteTool(selected)}>
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </PanelButton>
                  )}
                </div>
              )}
            </div>

            {previewUrl && (
              <div className="p-2.5 rounded-md bg-amber-50 border border-amber-200 text-xs flex justify-between">
                <span>Draft preview link ready:</span>
                <a href={previewUrl} target="_blank" rel="noreferrer" className="text-[#0062E3] font-medium hover:underline">
                  Open Preview
                </a>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <KDRInput
                label="Tool Name"
                required
                value={form.name || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((f) => ({ ...f, name: val, ...(selected.id === 0 ? { slug: slugify(val) } : {}) }));
                }}
              />
              <KDRInput
                label="Slug"
                required
                className="font-mono"
                value={form.slug || ''}
                onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
              />
              <KDRInput
                label="Role / Category"
                value={form.role || ''}
                onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
              />
              <div className="sm:col-span-2">
                <KDRInput label="Tagline" value={form.tagline || ''} onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))} />
              </div>
              <KDRInput label="Badge" value={form.badge || ''} onChange={(e) => setForm((f) => ({ ...f, badge: e.target.value }))} />
              <KDRSelect
                label="Status"
                value={form.status || 'Available'}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
              >
                <option value="Available">Available</option>
                <option value="Popular">Popular</option>
                <option value="New">New</option>
              </KDRSelect>
              <KDRInput label="Starting Price" value={form.starting_price || ''} onChange={(e) => setForm((f) => ({ ...f, starting_price: e.target.value }))} />
              <KDRInput label="Accent Color" className="font-mono" value={form.accent_color || ''} onChange={(e) => setForm((f) => ({ ...f, accent_color: e.target.value }))} />
              <KDRInput label="Platform" value={form.platform || ''} onChange={(e) => setForm((f) => ({ ...f, platform: e.target.value }))} />
              <KDRInput label="Audience" value={form.audience || ''} onChange={(e) => setForm((f) => ({ ...f, audience: e.target.value }))} />
              <KDRInput label="Logo URL" className="font-mono" value={form.logo_url || ''} onChange={(e) => setForm((f) => ({ ...f, logo_url: e.target.value }))} />
              <div className="sm:col-span-3">
                <KDRTextarea label="Short Description" rows={2} value={form.short_description || ''} onChange={(e) => setForm((f) => ({ ...f, short_description: e.target.value }))} />
              </div>
              <div className="sm:col-span-3">
                <KDRTextarea label="Long Description" rows={3} value={form.long_description || ''} onChange={(e) => setForm((f) => ({ ...f, long_description: e.target.value }))} />
              </div>
              <KDRInput label="License Plan Name" value={form.license_name || ''} onChange={(e) => setForm((f) => ({ ...f, license_name: e.target.value }))} />
              <KDRInput label="License Numeric Price" type="number" value={form.license_price ?? 199} onChange={(e) => setForm((f) => ({ ...f, license_price: Number(e.target.value) }))} />
              <KDRInput label="License Display Price" value={form.license_price_display || ''} onChange={(e) => setForm((f) => ({ ...f, license_price_display: e.target.value }))} />
              <KDRInput label="License Billing Period" value={form.license_billing_period || ''} onChange={(e) => setForm((f) => ({ ...f, license_billing_period: e.target.value }))} />
              <KDRInput label="Display Order" type="number" value={form.display_order ?? 0} onChange={(e) => setForm((f) => ({ ...f, display_order: Number(e.target.value) }))} />
              <div className="flex items-end pb-1">
                <KDRSwitch checked={Boolean(form.is_published)} onChange={(v) => setForm((f) => ({ ...f, is_published: v }))} label="Published" />
              </div>
              <div className="sm:col-span-3">
                <KDRInput label="License Tagline" value={form.license_tagline || ''} onChange={(e) => setForm((f) => ({ ...f, license_tagline: e.target.value }))} />
              </div>
              <div className="sm:col-span-3">
                <KDRTextarea
                  label="License Features (one per line)"
                  rows={3}
                  value={(form.license_features || []).join('\n')}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      license_features: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean),
                    }))
                  }
                />
              </div>
              <div className="sm:col-span-3">
                <KDRTextarea
                  label="Key Highlights (one per line)"
                  rows={2}
                  value={(form.key_highlights || []).join('\n')}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      key_highlights: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean),
                    }))
                  }
                />
              </div>
              <div className="sm:col-span-3">
                <KDRTextarea
                  label="System Requirements (one per line)"
                  rows={2}
                  value={(form.system_requirements || []).join('\n')}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      system_requirements: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean),
                    }))
                  }
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">Capabilities ({(form.features || []).length})</span>
                <PanelButton
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={() => setForm((f) => ({ ...f, features: [...(f.features || []), { title: '', description: '' }] }))}
                >
                  <Plus className="w-3 h-3" /> Add Capability
                </PanelButton>
              </div>
              {(form.features || []).map((feat, idx) => (
                <div key={idx} className="p-3 rounded-md bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      aria-label="Feature Title" placeholder="Feature Title"
                      value={feat.title || ''}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          features: (f.features || []).map((item, i) => (i === idx ? { ...item, title: e.target.value } : item)),
                        }))
                      }
                      className="flex-1 h-8 px-2.5 rounded border border-slate-200 bg-white text-xs"
                    />
                    <PanelButton
                      type="button"
                      variant="ghost"
                      size="xs"
                      className="text-rose-600"
                      onClick={() =>
                        setForm((f) => ({ ...f, features: (f.features || []).filter((_, i) => i !== idx) }))
                      }
                    >
                      Remove
                    </PanelButton>
                  </div>
                  <textarea
                    rows={2}
                    aria-label="Description" placeholder="Description..."
                    value={feat.description || ''}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        features: (f.features || []).map((item, i) => (i === idx ? { ...item, description: e.target.value } : item)),
                      }))
                    }
                    className="w-full px-2.5 py-2 rounded border border-slate-200 bg-white text-xs"
                  />
                </div>
              ))}
            </div>

            {can('cms.edit') && (
              <div className="pt-2 border-t border-slate-100">
                <PanelButton type="button" loading={saveTool.isPending} disabled={!(form.name || '').trim()} onClick={() => saveTool.mutate()}>
                  <Save className="w-3.5 h-3.5" /> {saveTool.isPending ? 'Saving...' : 'Save Tool Draft'}
                </PanelButton>
              </div>
            )}

            {selected.id > 0 && revisions.length > 0 && (
              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono text-slate-500">Revisions:</span>
                {revisions.slice(0, 5).map((r) => (
                  <PanelButton
                    key={r.id}
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={async () => {
                      try {
                        const restored = (
                          await panelApi.post<ToolRecord>(`/tools/${selected.id}/restore/`, { revision_id: r.id })
                        ).data;
                        openTool(restored);
                        setFeedback(`Restored v${r.revision_number} into draft.`);
                      } catch (err) {
                        setFeedback(extractError(err, 'Restore error'));
                      }
                    }}
                  >
                    <RotateCcw className="w-3 h-3" /> v{r.revision_number}
                  </PanelButton>
                ))}
              </div>
            )}
          </PanelCard>
        )}
      </div>

      <KDRConfirmDialog
        isOpen={Boolean(confirmDeleteTool)}
        title="Delete Tool"
        message={`Permanently delete tool "${confirmDeleteTool?.name}"?`}
        confirmLabel="Delete Tool"
        danger
        loading={deleteTool.isPending}
        onCancel={() => setConfirmDeleteTool(null)}
        onConfirm={() => confirmDeleteTool && deleteTool.mutate(confirmDeleteTool.id)}
      />
    </div>
  );
};

export const ToolsPage: React.FC = () => {
  const [tab, setTab] = useSectionTab();
  const { data: tools = [] } = useQuery({
    queryKey: ['panel-tools'],
    queryFn: async () => (await panelApi.get<ToolRecord[]>('/tools/')).data,
  });
  const count = tools.length;
  if (tab === 'overview') {
    return <ToolsOverview tabStrip={<SectionTabStrip active={tab} onChange={setTab} mainLabel={`Tools & Utilities (${count})`} />} />;
  }
  return (
    <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden flex flex-col gap-3.5">
      <SectionTabStrip active={tab} onChange={setTab} mainLabel={`Tools & Utilities (${count})`} bordered />
      {tab === 'pricing' ? (
        <SectionPricingManager scope="tools" title="Tools Section Pricing" />
      ) : (
        <SectionFAQManager category="tools" title="Tools & Utilities FAQs" />
      )}
    </div>
  );
};

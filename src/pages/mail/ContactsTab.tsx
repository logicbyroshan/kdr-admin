import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Mail, Plus, Search, Trash2, Upload, Users } from 'lucide-react';
import { API_BASE_URL, panelApi } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { KDRConfirmDialog, KDRInput, KDRModal, KDRSelect, KDRTextarea } from '../../components/ui/FormControls';
import { EmptyState, PanelButton, PanelCard, StatusBadge } from '../../components/ui/Primitives';
import type { ComposeInitialState } from './ComposeModal';
import type { MailContact } from './types';

interface ContactsTabProps {
  onComposeTo: (initial: ComposeInitialState) => void;
  onNotify: (msg: string) => void;
}

const formatErr = (err: unknown, label: string) => {
  const e = err as { response?: { data?: unknown }; message?: string };
  return `Error (${label}): ${e.response?.data ? JSON.stringify(e.response.data) : e.message}`;
};

export const ContactsTab: React.FC<ContactsTabProps> = ({ onComposeTo, onNotify }) => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [consentFilter, setConsentFilter] = useState('');
  const [editing, setEditing] = useState<Partial<MailContact> | null>(null);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [confirmDeleteContact, setConfirmDeleteContact] = useState<MailContact | null>(null);

  const { data: contacts = [], isLoading } = useQuery({
    queryKey: ['panel-mail-contacts', search, groupFilter, consentFilter],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (search.trim()) p.set('search', search.trim());
      if (groupFilter) p.set('group', groupFilter);
      if (consentFilter) p.set('consent_status', consentFilter);
      return (await panelApi.get<MailContact[]>(`/mail/contacts/?${p.toString()}`)).data;
    },
  });

  const saveContact = useMutation({
    mutationFn: async () => {
      if (!editing) return null;
      const payload = { ...editing };
      if (payload.consent_status === 'opted_in' && !payload.consent_timestamp) {
        payload.consent_timestamp = new Date().toISOString();
        if (!payload.consent_source) payload.consent_source = 'admin_verified';
      }
      if (editing.id) {
        return (await panelApi.patch(`/mail/contacts/${editing.id}/`, payload)).data;
      }
      return (await panelApi.post('/mail/contacts/', payload)).data;
    },
    onSuccess: () => {
      setEditing(null);
      qc.invalidateQueries({ queryKey: ['panel-mail-contacts'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-dashboard'] });
      onNotify('Contact saved.');
    },
    onError: (err) => onNotify(formatErr(err, 'Save contact')),
  });

  const deleteContact = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/mail/contacts/${id}/`),
    onSuccess: () => {
      setConfirmDeleteContact(null);
      qc.invalidateQueries({ queryKey: ['panel-mail-contacts'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-dashboard'] });
      onNotify('Contact deleted.');
    },
    onError: (err) => {
      setConfirmDeleteContact(null);
      onNotify(formatErr(err, 'Delete contact'));
    },
  });

  const syncEnquiries = useMutation({
    mutationFn: async () => (await panelApi.post('/mail/contacts/sync-enquiries/')).data,
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['panel-mail-contacts'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-dashboard'] });
      onNotify(`Imported ${res.synced_new} new lead contacts.`);
    },
    onError: (err) => onNotify(formatErr(err, 'Sync enquiries')),
  });

  const importCsvMutation = useMutation({
    mutationFn: async () => (await panelApi.post('/mail/contacts/import-csv/', { csv_text: csvText })).data,
    onSuccess: (res) => {
      setCsvModalOpen(false);
      setCsvText('');
      qc.invalidateQueries({ queryKey: ['panel-mail-contacts'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-dashboard'] });
      onNotify(`CSV Import: ${res.imported} imported, ${res.skipped_duplicates} duplicates, ${res.invalid_rows} invalid.`);
    },
    onError: (err) => onNotify(formatErr(err, 'CSV import')),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-60">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search contacts..."
              className="w-full h-9 pl-8 pr-3 rounded-md border border-slate-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#0062E3]/20 focus:border-[#0062E3]"
            />
          </div>
          <div className="w-40">
            <KDRSelect value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)}>
              <option value="">All Groups</option>
              <option value="lead">Lead / Prospect</option>
              <option value="client">Active Client</option>
              <option value="partner">Partner</option>
              <option value="vendor">Vendor</option>
              <option value="team">Internal Team</option>
              <option value="general">General</option>
            </KDRSelect>
          </div>
          <div className="w-48">
            <KDRSelect value={consentFilter} onChange={(e) => setConsentFilter(e.target.value)}>
              <option value="">All Consent States</option>
              <option value="opted_in">Opted In (Campaign Eligible)</option>
              <option value="not_set">No Marketing Consent</option>
              <option value="unsubscribed">Unsubscribed</option>
            </KDRSelect>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {can('mail.contacts.import') && (
            <>
              <PanelButton type="button" variant="outline" size="sm" onClick={() => setCsvModalOpen(true)}>
                <Upload className="w-3.5 h-3.5" /> Import CSV
              </PanelButton>
              <a
                href={`${API_BASE_URL}/panel/mail/contacts/export-csv/`}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </a>
            </>
          )}
          {(can('mail.contacts.manage') || can('mail.manage')) && (
            <>
              <PanelButton
                type="button"
                variant="secondary"
                size="sm"
                loading={syncEnquiries.isPending}
                onClick={() => syncEnquiries.mutate()}
              >
                <Download className="w-3.5 h-3.5" /> Sync Enquiries
              </PanelButton>
              <PanelButton
                type="button"
                size="sm"
                onClick={() =>
                  setEditing({
                    name: '',
                    email: '',
                    company: '',
                    phone: '',
                    group: 'general',
                    product_interest: '',
                    consent_status: 'not_set',
                    notes: '',
                  })
                }
              >
                <Plus className="w-3.5 h-3.5" /> New Contact
              </PanelButton>
            </>
          )}
        </div>
      </div>

      {editing && (
        <PanelCard className="p-5 space-y-4 bg-slate-50/70">
          <h4 className="text-sm font-semibold text-slate-900">
            {editing.id ? `Edit Contact: ${editing.email}` : 'Add New Contact'}
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <KDRInput
              label="Full Name"
              value={editing.name || ''}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
            />
            <KDRInput
              label="Email Address"
              type="email"
              required
              value={editing.email || ''}
              onChange={(e) => setEditing({ ...editing, email: e.target.value })}
            />
            <KDRInput
              label="Company / School"
              value={editing.company || ''}
              onChange={(e) => setEditing({ ...editing, company: e.target.value })}
            />
            <KDRInput
              label="Phone / WhatsApp"
              value={editing.phone || ''}
              onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
            />
            <KDRSelect
              label="Contact Group"
              value={editing.group || 'general'}
              onChange={(e) => setEditing({ ...editing, group: e.target.value as MailContact['group'] })}
            >
              <option value="lead">Lead / Prospect</option>
              <option value="client">Active Client</option>
              <option value="partner">Partner</option>
              <option value="vendor">Vendor</option>
              <option value="team">Internal Team</option>
              <option value="general">General</option>
            </KDRSelect>
            <KDRSelect
              label="Product Interest"
              value={editing.product_interest || ''}
              onChange={(e) => setEditing({ ...editing, product_interest: e.target.value })}
            >
              <option value="">Unspecified</option>
              <option value="cardflow">CardFlow</option>
              <option value="vidyaflow">VidyaFlow</option>
              <option value="printflow">PrintFlow</option>
              <option value="eazeflow">EazeFlow</option>
              <option value="web_services">KDR Web Services</option>
            </KDRSelect>
            <KDRSelect
              label="Marketing Consent Status"
              value={editing.consent_status || 'not_set'}
              onChange={(e) => setEditing({ ...editing, consent_status: e.target.value as MailContact['consent_status'] })}
            >
              <option value="not_set">No Marketing Consent (Transactional Only)</option>
              <option value="opted_in">Opted In (Campaign Eligible)</option>
              <option value="unsubscribed">Unsubscribed / Opted Out</option>
            </KDRSelect>
            <KDRInput
              label="Consent Source"
              placeholder="e.g. website_optin, signed_agreement"
              value={editing.consent_source || ''}
              onChange={(e) => setEditing({ ...editing, consent_source: e.target.value })}
            />
            <KDRInput
              label="Location / City"
              value={editing.location || ''}
              onChange={(e) => setEditing({ ...editing, location: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <PanelButton type="button" variant="outline" size="sm" onClick={() => setEditing(null)}>
              Cancel
            </PanelButton>
            <PanelButton
              type="button"
              size="sm"
              loading={saveContact.isPending}
              disabled={!editing.email?.trim()}
              onClick={() => saveContact.mutate()}
            >
              Save Contact
            </PanelButton>
          </div>
        </PanelCard>
      )}

      <PanelCard className="overflow-hidden">
        {isLoading ? (
          <div className="p-6 text-xs text-slate-500">Loading address book...</div>
        ) : contacts.length === 0 ? (
          <EmptyState
            icon={<Users className="w-5 h-5" />}
            title="No contacts found"
            description="Import leads from Enquiries, upload a validated CSV, or add a contact manually."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-2.5">Name</th>
                  <th className="px-4 py-2.5">Email</th>
                  <th className="px-4 py-2.5">Organization / Interest</th>
                  <th className="px-4 py-2.5">Group</th>
                  <th className="px-4 py-2.5">Marketing Consent</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {contacts.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-2.5 font-medium text-slate-900">{c.name || '—'}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-700">{c.email}</td>
                    <td className="px-4 py-2.5 text-slate-600">
                      <div>{c.company || '—'}</div>
                      {c.product_interest && (
                        <div className="text-[10px] font-mono text-[#0062E3]">{c.product_interest}</div>
                      )}
                    </td>
                    <td className="px-4 py-2.5 capitalize text-slate-700">{c.group}</td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={c.consent_status} />
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {can('mail.send') && (
                          <PanelButton
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() => onComposeTo({ to: c.email, relatedEnquiryId: c.source_enquiry })}
                            title="Send Email"
                            aria-label={`Email ${c.email}`}
                            className="text-[#0062E3]"
                          >
                            <Mail className="w-3.5 h-3.5" />
                          </PanelButton>
                        )}
                        {(can('mail.contacts.manage') || can('mail.manage')) && (
                          <>
                            <PanelButton type="button" variant="ghost" size="xs" onClick={() => setEditing(c)}>
                              Edit
                            </PanelButton>
                            <PanelButton
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={() => setConfirmDeleteContact(c)}
                              title="Delete Contact"
                              aria-label={`Delete ${c.email}`}
                              className="text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </PanelButton>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </PanelCard>

      <KDRModal
        isOpen={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        title="Import Contacts via CSV"
        subtitle="Supported columns: name, email, company, phone, group, product_interest, consent_status, consent_source"
        footer={
          <>
            <PanelButton type="button" variant="outline" size="sm" onClick={() => setCsvModalOpen(false)}>
              Cancel
            </PanelButton>
            <PanelButton
              type="button"
              size="sm"
              loading={importCsvMutation.isPending}
              disabled={!csvText.trim()}
              onClick={() => importCsvMutation.mutate()}
            >
              Import Validated Contacts
            </PanelButton>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
            Duplicates and malformed email rows are automatically rejected. Contacts default to <code>not_set</code> unless <code>consent_status=opted_in</code> is supplied.
          </div>
          <KDRTextarea
            rows={7}
            placeholder={'name,email,company,product_interest,consent_status\nAmit Patel,amit@school.in,Bright School,vidyaflow,opted_in'}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="font-mono"
          />
        </div>
      </KDRModal>

      <KDRConfirmDialog
        isOpen={Boolean(confirmDeleteContact)}
        title="Delete Contact"
        message={`Remove contact "${confirmDeleteContact?.email}" from the address book?`}
        confirmLabel="Delete Contact"
        danger
        loading={deleteContact.isPending}
        onCancel={() => setConfirmDeleteContact(null)}
        onConfirm={() => {
          if (confirmDeleteContact) deleteContact.mutate(confirmDeleteContact.id);
        }}
      />
    </div>
  );
};

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Megaphone,
  Plus,
  Send,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { panelApi } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { KDRDateTimePicker } from '../../components/ui/CalendarSystem';
import {
  KDRConfirmDialog,
  KDRInput,
  KDRModal,
  KDRSelect,
  KDRSwitch,
  KDRTextarea,
} from '../../components/ui/FormControls';
import { EmptyState, PanelButton, PanelCard, StatusBadge } from '../../components/ui/Primitives';
import type { EmailTemplateRecord, KMToMailSnippets, MailboxAccount, MailCampaign } from './types';

interface CampaignsTabProps {
  mailboxes: MailboxAccount[];
  onNotify: (msg: string) => void;
}

const formatErr = (err: unknown, label: string) => {
  const e = err as { response?: { data?: unknown }; message?: string };
  return `Error (${label}): ${e.response?.data ? JSON.stringify(e.response.data) : e.message}`;
};

export const CampaignsTab: React.FC<CampaignsTabProps> = ({ mailboxes, onNotify }) => {
  const { can } = useAuth();
  const qc = useQueryClient();

  const [selectedCampaign, setSelectedCampaign] = useState<MailCampaign | null>(null);
  const [editing, setEditing] = useState<Partial<MailCampaign> | null>(null);
  const [testEmail, setTestEmail] = useState('');
  const [confirmAction, setConfirmAction] = useState<{
    kind: 'launch' | 'cancel';
    campaign: MailCampaign;
  } | null>(null);
  const [audiencePreview, setAudiencePreview] = useState<{
    total_matching_segment: number;
    eligible_count: number;
    unconsented_excluded: number;
    suppressed_excluded: number;
    sample_recipients: Array<{ name: string; email: string; group: string; product_interest: string }>;
  } | null>(null);

  const { data: campaigns = [] } = useQuery({
    queryKey: ['panel-mail-campaigns'],
    enabled: can('mail.campaigns.view'),
    queryFn: async () => (await panelApi.get<MailCampaign[]>('/mail/campaigns/')).data,
  });

  const { data: templates = [] } = useQuery({
    queryKey: ['panel-email-templates'],
    queryFn: async () => (await panelApi.get<EmailTemplateRecord[]>('/email-templates/')).data,
  });

  const { data: kmSnippets } = useQuery({
    queryKey: ['panel-mail-km-snippets'],
    enabled: can('km.view'),
    queryFn: async () => (await panelApi.get<KMToMailSnippets>('/mail/km-snippets/')).data,
  });

  const { data: driftData } = useQuery({
    queryKey: ['panel-mail-pricing-drift'],
    queryFn: async () =>
      (
        await panelApi.get<{
          has_drift: boolean;
          warnings: Array<{ name: string; matched_legacy_price: string; detail: string }>;
        }>('/mail/pricing-drift-check/')
      ).data,
  });

  const saveCampaign = useMutation({
    mutationFn: async () => {
      if (!editing) return null;
      if (editing.id) {
        return (await panelApi.patch<MailCampaign>(`/mail/campaigns/${editing.id}/`, editing)).data;
      }
      return (await panelApi.post<MailCampaign>('/mail/campaigns/', editing)).data;
    },
    onSuccess: (saved) => {
      setEditing(null);
      if (saved) setSelectedCampaign(saved);
      qc.invalidateQueries({ queryKey: ['panel-mail-campaigns'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-pricing-drift'] });
      onNotify('Campaign draft saved.');
    },
    onError: (err) => onNotify(formatErr(err, 'Save campaign')),
  });

  const previewAudience = useMutation({
    mutationFn: async (campId: number) =>
      (await panelApi.post(`/mail/campaigns/${campId}/preview-audience/`, {})).data,
    onSuccess: (data) => setAudiencePreview(data),
    onError: (err) => onNotify(formatErr(err, 'Preview audience')),
  });

  const sendTest = useMutation({
    mutationFn: async (campId: number) =>
      (await panelApi.post(`/mail/campaigns/${campId}/send-test/`, { to_email: testEmail.trim() })).data,
    onSuccess: (res) => {
      onNotify(
        res?.dispatch?.sent
          ? 'Test campaign dispatched cleanly.'
          : `Error: Test dispatch failed (${res?.dispatch?.error || 'Failed'})`
      );
    },
    onError: (err) => onNotify(formatErr(err, 'Test email dispatch')),
  });

  const approveCampaign = useMutation({
    mutationFn: async (campId: number) => (await panelApi.post(`/mail/campaigns/${campId}/approve/`, {})).data,
    onSuccess: (updated) => {
      setSelectedCampaign(updated);
      qc.invalidateQueries({ queryKey: ['panel-mail-campaigns'] });
      onNotify('Campaign approved.');
    },
    onError: (err) => onNotify(formatErr(err, 'Approve campaign')),
  });

  const launchCampaign = useMutation({
    mutationFn: async (campId: number) => (await panelApi.post(`/mail/campaigns/${campId}/launch/`, {})).data,
    onSuccess: (res) => {
      setConfirmAction(null);
      setSelectedCampaign(res.campaign);
      qc.invalidateQueries({ queryKey: ['panel-mail-campaigns'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-logs'] });
      onNotify(
        `Campaign dispatched: ${res.dispatch.accepted} accepted by SMTP, ${res.dispatch.suppressed_excluded} excluded.`
      );
    },
    onError: (err) => {
      setConfirmAction(null);
      onNotify(formatErr(err, 'Launch campaign'));
    },
  });

  const cancelCampaign = useMutation({
    mutationFn: async (campId: number) => (await panelApi.post(`/mail/campaigns/${campId}/cancel/`, {})).data,
    onSuccess: (updated) => {
      setConfirmAction(null);
      setSelectedCampaign(updated);
      qc.invalidateQueries({ queryKey: ['panel-mail-campaigns'] });
      onNotify('Campaign cancelled.');
    },
    onError: (err) => {
      setConfirmAction(null);
      onNotify(formatErr(err, 'Cancel campaign'));
    },
  });

  if (!can('mail.campaigns.view')) {
    return (
      <PanelCard className="p-8 text-center text-xs text-slate-500">
        You do not have permission to view or manage marketing campaigns.
      </PanelCard>
    );
  }

  return (
    <div className="space-y-4">
      {driftData?.has_drift && (
        <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 space-y-1 text-xs">
          <div className="font-semibold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>KM Pricing Consistency Alert: Outdated Legacy Prices Detected</span>
          </div>
          {driftData.warnings.map((w, idx) => (
            <div key={idx} className="text-xs text-amber-800">
              &bull; <strong>{w.name}</strong> references archived price <code>{w.matched_legacy_price}</code> ({w.detail})
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <p className="text-slate-500">
          Sends exclusively to <code>opted_in</code> marketing contacts while enforcing suppression &amp; unsubscribe exclusion.
        </p>
        {can('mail.campaigns.create') && (
          <PanelButton
            type="button"
            size="sm"
            onClick={() => {
              const defaultSender =
                mailboxes.find((m) => m.is_active && m.is_default_sender) ||
                mailboxes.find((m) => m.is_active) ||
                mailboxes[0];
              setEditing({
                name: '',
                objective: '',
                sender_mailbox: defaultSender?.id,
                reply_to_email: defaultSender?.email || '',
                subject: '',
                body_text: '',
                body_html: '',
                segment_filters: {},
                throttle_per_minute: 30,
                enable_open_tracking: false,
                enable_click_tracking: true,
              });
            }}
          >
            <Plus className="w-3.5 h-3.5" /> New Campaign
          </PanelButton>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <PanelCard
          className={
            selectedCampaign
              ? 'lg:col-span-5 xl:col-span-4 divide-y divide-slate-100 overflow-hidden'
              : 'lg:col-span-12 divide-y divide-slate-100 overflow-hidden'
          }
        >
          {campaigns.length === 0 ? (
            <EmptyState
              icon={<Megaphone className="w-5 h-5" />}
              title="No marketing campaigns created yet"
              description="Create a targeted campaign using verified KM copy and approved email templates."
            />
          ) : (
            campaigns.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setSelectedCampaign(c);
                  setAudiencePreview(null);
                }}
                className={`w-full text-left p-3.5 hover:bg-slate-50 flex items-start justify-between gap-2 transition-colors ${
                  selectedCampaign?.id === c.id ? 'bg-blue-50/75 border-l-2 border-l-[#0062E3]' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 truncate">{c.name}</div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">{c.subject}</div>
                  <div className="text-[11px] font-mono text-slate-400 mt-1">
                    {c.sender_email} &bull; Accepted: {c.accepted_count}/{c.selected_count}
                  </div>
                </div>
                <StatusBadge status={c.status} />
              </button>
            ))
          )}
        </PanelCard>

        {selectedCampaign && (
          <PanelCard className="lg:col-span-7 xl:col-span-8 p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <span className="text-[11px] font-mono uppercase text-[#0062E3]">
                  Campaign #{selectedCampaign.id}
                </span>
                <h4 className="text-sm font-semibold text-slate-900">{selectedCampaign.name}</h4>
                <p className="text-xs text-slate-500">{selectedCampaign.objective || 'Product outreach campaign'}</p>
              </div>
              <StatusBadge status={selectedCampaign.status} />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-medium text-slate-500">Eligible Selected</div>
                <div className="text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
                  {selectedCampaign.selected_count}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-blue-50/60 border border-blue-200">
                <div className="text-[11px] font-medium text-[#0062E3]">Accepted by SMTP</div>
                <div className="text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
                  {selectedCampaign.accepted_count}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-rose-50/60 border border-rose-200">
                <div className="text-[11px] font-medium text-rose-700">Bounced / Unsub</div>
                <div className="text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
                  {selectedCampaign.bounced_count} / {selectedCampaign.unsubscribe_count}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-emerald-50/60 border border-emerald-200">
                <div className="text-[11px] font-medium text-emerald-700">Tracked Clicks</div>
                <div className="text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
                  {selectedCampaign.click_count}
                  {selectedCampaign.enable_open_tracking && (
                    <span className="text-[11px] font-normal text-slate-500 block">
                      Est. opens: ~{selectedCampaign.open_count_estimate}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <PanelButton
                type="button"
                variant="outline"
                size="sm"
                loading={previewAudience.isPending}
                onClick={() => previewAudience.mutate(selectedCampaign.id)}
              >
                <Users className="w-3.5 h-3.5" /> Preview Compliant Audience
              </PanelButton>
              {can('mail.campaigns.create') && selectedCampaign.status === 'draft' && (
                <PanelButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setEditing(selectedCampaign)}
                >
                  Edit Campaign
                </PanelButton>
              )}
              {can('mail.campaigns.send') && selectedCampaign.status === 'draft' && (
                <PanelButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={approveCampaign.isPending}
                  onClick={() => approveCampaign.mutate(selectedCampaign.id)}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Approve Campaign
                </PanelButton>
              )}
              {can('mail.campaigns.send') &&
                ['draft', 'approved', 'scheduled'].includes(selectedCampaign.status) && (
                  <PanelButton
                    type="button"
                    size="sm"
                    loading={launchCampaign.isPending}
                    onClick={() => setConfirmAction({ kind: 'launch', campaign: selectedCampaign })}
                  >
                    <Send className="w-3.5 h-3.5" /> Send Campaign Now
                  </PanelButton>
                )}
              {['draft', 'approved', 'scheduled'].includes(selectedCampaign.status) && (
                <PanelButton
                  type="button"
                  variant="danger"
                  size="sm"
                  loading={cancelCampaign.isPending}
                  onClick={() => setConfirmAction({ kind: 'cancel', campaign: selectedCampaign })}
                >
                  <Ban className="w-3.5 h-3.5" /> Cancel
                </PanelButton>
              )}
            </div>

            {audiencePreview && (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1 text-xs">
                <div className="font-semibold text-slate-900">
                  Compliance Gate Preview:{' '}
                  <span className="text-emerald-700">{audiencePreview.eligible_count} Eligible Opted-In Contacts</span>
                </div>
                <div className="text-slate-600">
                  Segment Total: {audiencePreview.total_matching_segment} &bull; Excluded (No Consent):{' '}
                  <strong>{audiencePreview.unconsented_excluded}</strong> &bull; Excluded (Suppressed/Bounced):{' '}
                  <strong>{audiencePreview.suppressed_excluded}</strong>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
              <div className="flex-1 min-w-[220px]">
                <KDRInput
                  type="email"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="Test recipient email..."
                />
              </div>
              <PanelButton
                type="button"
                variant="secondary"
                size="sm"
                loading={sendTest.isPending}
                disabled={!testEmail.trim()}
                onClick={() => sendTest.mutate(selectedCampaign.id)}
              >
                Send Test Preview
              </PanelButton>
            </div>
          </PanelCard>
        )}
      </div>

      <KDRModal
        isOpen={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.id ? `Edit Campaign: ${editing.name}` : 'Create Marketing Campaign'}
        maxWidth="max-w-3xl"
        footer={
          <>
            <PanelButton type="button" variant="outline" size="sm" onClick={() => setEditing(null)}>
              Cancel
            </PanelButton>
            <PanelButton
              type="button"
              size="sm"
              loading={saveCampaign.isPending}
              disabled={!editing?.name?.trim() || !editing?.subject?.trim()}
              onClick={() => saveCampaign.mutate()}
            >
              Save Campaign
            </PanelButton>
          </>
        }
      >
        {editing && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <KDRInput
                label="Campaign Name"
                required
                value={editing.name || ''}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              />
              <KDRInput
                label="Objective"
                value={editing.objective || ''}
                onChange={(e) => setEditing({ ...editing, objective: e.target.value })}
              />
              <KDRSelect
                label="Sender Mailbox"
                value={editing.sender_mailbox || ''}
                onChange={(e) => setEditing({ ...editing, sender_mailbox: Number(e.target.value) })}
              >
                {mailboxes.map((m) => (
                  <option key={m.id} value={m.id} disabled={!m.is_active}>
                    {m.display_name} &lt;{m.email}&gt;{!m.is_active ? ' (Suspended)' : ''}
                  </option>
                ))}
              </KDRSelect>
              <KDRSelect
                label="Load Approved Template"
                value={editing.template || ''}
                onChange={(e) => {
                  const tpl = templates.find((t) => t.id === Number(e.target.value));
                  if (tpl) {
                    setEditing({
                      ...editing,
                      template: tpl.id,
                      subject: tpl.subject,
                      body_text: tpl.body_text,
                      body_html: tpl.body_html,
                    });
                  }
                }}
              >
                <option value="">-- Optional Template --</option>
                {templates
                  .filter((t) => t.is_active)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
              </KDRSelect>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
              <span className="text-xs font-semibold text-slate-800 block">
                Audience Segmentation Filters (Opted-In Only)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <KDRSelect
                  label="Contact Group"
                  value={editing.segment_filters?.group || ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      segment_filters: { ...editing.segment_filters, group: e.target.value || undefined },
                    })
                  }
                >
                  <option value="">Any Group</option>
                  <option value="lead">Lead / Prospect</option>
                  <option value="client">Active Client</option>
                  <option value="partner">Partner</option>
                </KDRSelect>
                <KDRSelect
                  label="Product Interest"
                  value={editing.segment_filters?.product_interest || ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      segment_filters: {
                        ...editing.segment_filters,
                        product_interest: e.target.value || undefined,
                      },
                    })
                  }
                >
                  <option value="">Any Product</option>
                  <option value="cardflow">CardFlow</option>
                  <option value="vidyaflow">VidyaFlow</option>
                  <option value="printflow">PrintFlow</option>
                  <option value="eazeflow">EazeFlow</option>
                  <option value="web_services">Web Services</option>
                </KDRSelect>
                <KDRDateTimePicker
                  label="Schedule Send Time (Optional)"
                  value={editing.scheduled_for}
                  onChange={(val) => setEditing({ ...editing, scheduled_for: val })}
                  disablePast
                />
              </div>
            </div>

            {kmSnippets && kmSnippets.approved_pricing.length > 0 && (
              <div className="p-3 rounded-lg bg-blue-50/70 border border-blue-200 space-y-1.5">
                <span className="text-xs font-semibold text-[#0062E3] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" /> Insert Verified KM Product Pricing into Campaign:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {kmSnippets.approved_pricing.slice(0, 6).map((p) => (
                    <PanelButton
                      key={p.id}
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          body_text: (editing.body_text ? `${editing.body_text}\n\n` : '') + p.summary_snippet,
                          body_html: (editing.body_html || '') + `<p>${p.summary_snippet}</p>`,
                        })
                      }
                    >
                      + {p.product} {p.plan_name} ({p.price_display})
                    </PanelButton>
                  ))}
                </div>
              </div>
            )}

            <KDRInput
              label="Subject Line"
              required
              value={editing.subject || ''}
              onChange={(e) => setEditing({ ...editing, subject: e.target.value })}
            />
            <KDRTextarea
              label="Plaintext Content (supports {{full_name}}, {{company_name}})"
              rows={4}
              value={editing.body_text || ''}
              onChange={(e) => setEditing({ ...editing, body_text: e.target.value })}
            />
            <KDRTextarea
              label="HTML Presentation Content (optional)"
              rows={4}
              value={editing.body_html || ''}
              onChange={(e) => setEditing({ ...editing, body_html: e.target.value })}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <KDRSwitch
                checked={editing.enable_click_tracking ?? true}
                onChange={(v) => setEditing({ ...editing, enable_click_tracking: v })}
                label="Click Tracking"
                description="Track verified link clicks safely"
              />
              <KDRSwitch
                checked={editing.enable_open_tracking ?? false}
                onChange={(v) => setEditing({ ...editing, enable_open_tracking: v })}
                label="Approximate Open Pixel (Estimate Only)"
                description="Off by default; modern clients often proxy pixels"
              />
            </div>
          </div>
        )}
      </KDRModal>

      <KDRConfirmDialog
        isOpen={Boolean(confirmAction)}
        title={confirmAction?.kind === 'launch' ? 'Launch Email Campaign' : 'Cancel Email Campaign'}
        message={
          confirmAction?.kind === 'launch'
            ? `Send campaign "${confirmAction.campaign.name}" to eligible opted-in contacts now?`
            : `Cancel campaign "${confirmAction?.campaign.name}"? Scheduled deliveries will be stopped.`
        }
        confirmLabel={confirmAction?.kind === 'launch' ? 'Send Campaign Now' : 'Cancel Campaign'}
        danger={confirmAction?.kind === 'cancel'}
        loading={launchCampaign.isPending || cancelCampaign.isPending}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          if (!confirmAction) return;
          if (confirmAction.kind === 'launch') launchCampaign.mutate(confirmAction.campaign.id);
          else cancelCampaign.mutate(confirmAction.campaign.id);
        }}
      />
    </div>
  );
};

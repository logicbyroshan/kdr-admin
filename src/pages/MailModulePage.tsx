import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  Activity,
  Calendar,
  FileText,
  Inbox,
  KeyRound,
  Megaphone,
  PenSquare,
  Plus,
  Save,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import { panelApi } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { KDRCalendarView, type CalendarEventItem } from '../components/ui/CalendarSystem';
import { KDRConfirmDialog, KDRInput, KDRTextarea } from '../components/ui/FormControls';
import { AlertBanner, EmptyState, PanelButton, PanelCard, StatusBadge } from '../components/ui/Primitives';
import { CampaignsTab } from './mail/CampaignsTab';
import { ComposeModal, type ComposeInitialState } from './mail/ComposeModal';
import { ContactsTab } from './mail/ContactsTab';
import { LogsAndBouncesTab } from './mail/LogsAndBouncesTab';
import { MailboxesAndDnsTab } from './mail/MailboxesAndDnsTab';
import { WebmailWorkspace } from './mail/WebmailWorkspace';
import type {
  EmailTemplateRecord,
  MailDashboardData,
  MailMessageSummary,
  MailboxAccount,
} from './mail/types';

export const MailModulePage: React.FC = () => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const validTabs = ['webmail', 'campaigns', 'settings', 'contacts', 'templates', 'calendar', 'logs'] as const;
  type MailTab = (typeof validTabs)[number];
  const rawTab = (searchParams.get('tab') || 'webmail') as MailTab;
  const activeTab: MailTab = validTabs.includes(rawTab) ? rawTab : 'webmail';
  const setActiveTab = (tab: MailTab) => {
    setSearchParams(tab === 'webmail' ? {} : { tab }, { replace: true });
  };
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeInitial, setComposeInitial] = useState<ComposeInitialState | undefined>(undefined);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const [selectedTemplate, setSelectedTemplate] = useState<EmailTemplateRecord | null>(null);
  const [tplForm, setTplForm] = useState<Partial<EmailTemplateRecord>>({});
  const [testEmailTo, setTestEmailTo] = useState('');
  const [confirmDeleteTpl, setConfirmDeleteTpl] = useState<EmailTemplateRecord | null>(null);

  const { data: dashboard } = useQuery({
    queryKey: ['panel-mail-dashboard'],
    queryFn: async () => (await panelApi.get<MailDashboardData>('/mail/dashboard/')).data,
  });

  const { data: mailboxes = [] } = useQuery({
    queryKey: ['panel-mail-mailboxes'],
    queryFn: async () => (await panelApi.get<MailboxAccount[]>('/mail/mailboxes/')).data,
  });

  const { data: templates = [], isLoading: templatesLoading } = useQuery({
    queryKey: ['panel-email-templates'],
    queryFn: async () => (await panelApi.get<EmailTemplateRecord[]>('/email-templates/')).data,
  });

  const { data: scheduledMsgs = [] } = useQuery({
    queryKey: ['panel-mail-scheduled-calendar'],
    enabled: activeTab === 'calendar',
    queryFn: async () => (await panelApi.get<MailMessageSummary[]>('/mail/messages/?folder=scheduled')).data,
  });

  const calendarEvents = useMemo<CalendarEventItem[]>(() => {
    const out: CalendarEventItem[] = [];
    scheduledMsgs.forEach((m) => {
      if (m.scheduled_for) {
        out.push({
          id: `msg-${m.id}`,
          title: `Scheduled Email: ${m.subject}`,
          date: m.scheduled_for,
          category: 'mail_scheduled',
          subtitle: `To: ${m.to_recipients?.[0]?.email || ''}`,
        });
      }
      if (m.follow_up_at) {
        out.push({
          id: `fu-${m.id}`,
          title: `Follow-up: ${m.subject}`,
          date: m.follow_up_at,
          category: 'mail_followup',
          subtitle: `With: ${m.from_email}`,
        });
      }
    });
    return out;
  }, [scheduledMsgs]);

  const openCompose = (initial?: ComposeInitialState) => {
    setComposeInitial(initial);
    setComposeOpen(true);
  };

  const notify = (msg: string) => setBannerMsg(msg);

  const selectTemplate = (t: EmailTemplateRecord) => {
    setSelectedTemplate(t);
    setTplForm(t);
  };

  const startNewTemplate = () => {
    const blank: EmailTemplateRecord = {
      id: 0,
      name: '',
      template_key: '',
      template_type: 'transactional',
      template_type_display: 'Transactional / Custom Template',
      subject: '',
      body_text: '',
      body_html: '',
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    setSelectedTemplate(blank);
    setTplForm(blank);
  };

  const saveTemplate = useMutation({
    mutationFn: async () => {
      if (selectedTemplate && selectedTemplate.id > 0) {
        return (await panelApi.patch<EmailTemplateRecord>(`/email-templates/${selectedTemplate.id}/`, tplForm)).data;
      }
      return (await panelApi.post<EmailTemplateRecord>('/email-templates/', tplForm)).data;
    },
    onSuccess: (saved) => {
      selectTemplate(saved);
      notify('Email template saved.');
      qc.invalidateQueries({ queryKey: ['panel-email-templates'] });
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      notify(`Error saving template: ${JSON.stringify(e.response?.data || e.message)}`);
    },
  });

  const deleteTemplate = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/email-templates/${id}/`),
    onSuccess: () => {
      setConfirmDeleteTpl(null);
      setSelectedTemplate(null);
      setTplForm({});
      notify('Template deleted.');
      qc.invalidateQueries({ queryKey: ['panel-email-templates'] });
    },
    onError: (err: unknown) => {
      setConfirmDeleteTpl(null);
      const e = err as { response?: { data?: unknown }; message?: string };
      notify(`Error deleting template: ${JSON.stringify(e.response?.data || e.message)}`);
    },
  });

  const testTemplateMutation = useMutation({
    mutationFn: async () =>
      (
        await panelApi.post('/mail/template-test-send/', {
          template_key: tplForm.template_key,
          to_email: testEmailTo.trim(),
        })
      ).data,
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['panel-mail-logs'] });
      notify(
        res?.dispatch?.sent
          ? `Test email dispatched (${res.dispatch.smtp_response}).`
          : `Error: Test dispatch failed (${res?.dispatch?.error || res?.dispatch?.reason})`
      );
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      notify(`Error sending test email: ${JSON.stringify(e.response?.data || e.message)}`);
    },
  });

  const insertVariable = (varName: string) => {
    const placeholder = `{{${varName}}}`;
    setTplForm((f) => ({
      ...f,
      body_text: (f.body_text || '') + ' ' + placeholder,
    }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            {
              key: 'webmail',
              label: `Mail Client${
                dashboard?.folder_counts?.all_inboxes_unread
                  ? ` (${dashboard.folder_counts.all_inboxes_unread})`
                  : ''
              }`,
              icon: Inbox,
            },
            ...(can('mail.campaigns.view')
              ? [{ key: 'campaigns', label: 'Campaigns', icon: Megaphone }]
              : []),
            {
              key: 'settings',
              label: `Mailboxes & Accounts (${mailboxes.length})`,
              icon: KeyRound,
            },
            ...(can('mail.contacts.view') || can('mail.view')
              ? [{ key: 'contacts', label: `Contacts (${dashboard?.contacts_count ?? 0})`, icon: Users }]
              : []),
            ...(can('mail.templates.view') || can('mail.view')
              ? [{ key: 'templates', label: `Templates (${templates.length})`, icon: FileText }]
              : []),
            { key: 'calendar', label: 'Scheduled & Follow-Ups', icon: Calendar },
            ...(can('mail.admin')
              ? [{ key: 'logs', label: 'Delivery Logs & Bounces', icon: Activity }]
              : []),
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key as typeof activeTab)}
                className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#0062E3] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {activeTab !== 'webmail' && activeTab !== 'campaigns' && can('mail.send') && (
          <PanelButton type="button" size="sm" onClick={() => openCompose()}>
            <PenSquare className="w-3.5 h-3.5" /> Compose
          </PanelButton>
        )}
      </div>

      {bannerMsg && <AlertBanner message={bannerMsg} onDismiss={() => setBannerMsg(null)} />}

      {activeTab === 'webmail' && (
        <WebmailWorkspace
          mailboxes={mailboxes}
          dashboard={dashboard}
          onOpenCompose={openCompose}
          onOpenMailboxAdmin={() => setActiveTab('settings')}
          onNotify={notify}
        />
      )}

      {activeTab === 'campaigns' && can('mail.campaigns.view') && (
        <CampaignsTab mailboxes={mailboxes} onNotify={notify} />
      )}

      {activeTab === 'settings' && <MailboxesAndDnsTab mailboxes={mailboxes} onNotify={notify} />}

      {activeTab === 'contacts' && <ContactsTab onComposeTo={(init) => openCompose(init)} onNotify={notify} />}

      {activeTab === 'templates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <PanelCard
            className={
              selectedTemplate
                ? 'lg:col-span-5 xl:col-span-4 overflow-hidden'
                : 'lg:col-span-12 overflow-hidden'
            }
          >
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900">Reusable Email Templates</span>
              {(can('mail.manage') || can('cms.edit')) && (
                <PanelButton type="button" size="xs" onClick={startNewTemplate}>
                  <Plus className="w-3.5 h-3.5" /> New Template
                </PanelButton>
              )}
            </div>

            {templatesLoading ? (
              <div className="p-6 text-xs text-slate-500">Loading templates...</div>
            ) : templates.length === 0 ? (
              <EmptyState
                icon={<FileText className="w-5 h-5" />}
                title="No email templates yet"
                description="Create reusable transactional or outreach templates."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => selectTemplate(tpl)}
                    className={`w-full text-left p-3.5 hover:bg-slate-50 flex items-start justify-between gap-2 transition-colors ${
                      selectedTemplate?.id === tpl.id ? 'bg-blue-50/70 border-l-2 border-l-[#0062E3]' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <h4 className="text-xs font-semibold text-slate-900 truncate">{tpl.name}</h4>
                      <p className="text-[11px] font-mono text-slate-400">{tpl.template_key}</p>
                      <p className="text-xs text-slate-600 truncate max-w-xs mt-0.5">{tpl.subject}</p>
                    </div>
                    <StatusBadge status={tpl.is_active ? 'active' : 'draft'} />
                  </button>
                ))}
              </div>
            )}
          </PanelCard>

          {selectedTemplate && (
            <PanelCard className="lg:col-span-7 xl:col-span-8 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <span className="text-[11px] font-mono uppercase text-[#0062E3]">
                    {selectedTemplate.id > 0 ? `Template #${selectedTemplate.id}` : 'New Template'}
                  </span>
                  <h3 className="text-sm font-semibold text-slate-900">{tplForm.name || 'Untitled Template'}</h3>
                </div>

                <div className="flex items-center gap-2">
                  {(can('mail.manage') || can('cms.edit')) && (
                    <PanelButton
                      type="button"
                      size="sm"
                      loading={saveTemplate.isPending}
                      onClick={() => saveTemplate.mutate()}
                    >
                      <Save className="w-3.5 h-3.5" /> {saveTemplate.isPending ? 'Saving...' : 'Save Template'}
                    </PanelButton>
                  )}
                  {can('cms.delete') && selectedTemplate.id > 0 && (
                    <PanelButton
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => setConfirmDeleteTpl(selectedTemplate)}
                      title="Delete template"
                      aria-label={`Delete template ${selectedTemplate.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </PanelButton>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <KDRInput
                  label="Template Name"
                  required
                  value={tplForm.name || ''}
                  onChange={(e) => setTplForm((f) => ({ ...f, name: e.target.value }))}
                />
                <KDRInput
                  label="Template Key (Slug)"
                  required
                  className="font-mono"
                  value={tplForm.template_key || ''}
                  onChange={(e) => setTplForm((f) => ({ ...f, template_key: e.target.value }))}
                />
              </div>

              <KDRInput
                label="Email Subject Line"
                required
                value={tplForm.subject || ''}
                onChange={(e) => setTplForm((f) => ({ ...f, subject: e.target.value }))}
              />

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 space-y-2">
                <span className="text-xs font-medium text-slate-700 block">Template Variables</span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'full_name',
                    'email',
                    'phone',
                    'company_name',
                    'product_interest',
                    'lead_id',
                    'message',
                    'preferred_contact_method',
                  ].map((v) => (
                    <PanelButton
                      key={v}
                      type="button"
                      variant="outline"
                      size="xs"
                      className="font-mono"
                      onClick={() => insertVariable(v)}
                    >
                      + &#123;&#123;{v}&#125;&#125;
                    </PanelButton>
                  ))}
                </div>
              </div>

              <KDRTextarea
                label="Plaintext Body"
                rows={5}
                className="font-mono"
                value={tplForm.body_text || ''}
                onChange={(e) => setTplForm((f) => ({ ...f, body_text: e.target.value }))}
              />

              <KDRTextarea
                label="HTML Presentation Body"
                rows={5}
                className="font-mono"
                value={tplForm.body_html || ''}
                onChange={(e) => setTplForm((f) => ({ ...f, body_html: e.target.value }))}
              />

              {selectedTemplate.id > 0 && can('mail.send') && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-2">
                  <div className="flex-1 min-w-[220px]">
                    <KDRInput
                      type="email"
                      value={testEmailTo}
                      onChange={(e) => setTestEmailTo(e.target.value)}
                      placeholder="Send test render to email..."
                    />
                  </div>
                  <PanelButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={testTemplateMutation.isPending}
                    disabled={!testEmailTo.trim()}
                    onClick={() => testTemplateMutation.mutate()}
                  >
                    <Send className="w-3.5 h-3.5" /> Send Test Email
                  </PanelButton>
                </div>
              )}
            </PanelCard>
          )}
        </div>
      )}

      {activeTab === 'calendar' && (
        <KDRCalendarView
          title="Scheduled Emails & Conversation Follow-Up Calendar"
          events={calendarEvents}
          emptyMessage="No scheduled emails or conversation follow-ups."
        />
      )}

      {activeTab === 'logs' && can('mail.admin') && <LogsAndBouncesTab onNotify={notify} />}

      <ComposeModal
        isOpen={composeOpen}
        onClose={() => setComposeOpen(false)}
        mailboxes={mailboxes}
        correspondents={dashboard?.correspondents}
        initial={composeInitial}
        onDispatched={notify}
      />

      <KDRConfirmDialog
        isOpen={Boolean(confirmDeleteTpl)}
        title="Delete Email Template"
        message={`Permanently delete template "${confirmDeleteTpl?.name}"?`}
        confirmLabel="Delete Template"
        danger
        loading={deleteTemplate.isPending}
        onCancel={() => setConfirmDeleteTpl(null)}
        onConfirm={() => {
          if (confirmDeleteTpl) deleteTemplate.mutate(confirmDeleteTpl.id);
        }}
      />
    </div>
  );
};

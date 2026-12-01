import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Calendar,
  FileText,
  Inbox,
  KeyRound,
  Mail,
  PenSquare,
  Plus,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { panelApi } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { KDRCalendarView, type CalendarEventItem } from '../components/ui/CalendarSystem';
import { PanelButton, PanelCard, StatusBadge } from '../components/ui/Primitives';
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

  const [activeTab, setActiveTab] = useState<
    'webmail' | 'settings' | 'contacts' | 'templates' | 'calendar' | 'logs'
  >('webmail');
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeInitial, setComposeInitial] = useState<ComposeInitialState | undefined>(undefined);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  // Template editor state
  const [selectedTemplate, setSelectedTemplate] = useState<EmailTemplateRecord | null>(null);
  const [tplForm, setTplForm] = useState<Partial<EmailTemplateRecord>>({});
  const [testEmailTo, setTestEmailTo] = useState('');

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
    queryFn: async () =>
      (await panelApi.get<MailMessageSummary[]>('/mail/messages/?folder=scheduled')).data,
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

  const notify = (msg: string) => {
    setBannerMsg(msg);
  };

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
        return (
          await panelApi.patch<EmailTemplateRecord>(
            `/email-templates/${selectedTemplate.id}/`,
            tplForm
          )
        ).data;
      }
      return (await panelApi.post<EmailTemplateRecord>('/email-templates/', tplForm)).data;
    },
    onSuccess: (saved) => {
      selectTemplate(saved);
      notify('Email template saved successfully.');
      qc.invalidateQueries({ queryKey: ['panel-email-templates'] });
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      notify(`Template save error: ${JSON.stringify(e.response?.data || e.message)}`);
    },
  });

  const deleteTemplate = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/email-templates/${id}/`),
    onSuccess: () => {
      setSelectedTemplate(null);
      setTplForm({});
      notify('Template deleted.');
      qc.invalidateQueries({ queryKey: ['panel-email-templates'] });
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
          : `Test dispatch error: ${res?.dispatch?.error || res?.dispatch?.reason}`
      );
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
    <div className="space-y-3">
      {/* Compact Gmail-Style Top Module Header & View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2.5">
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
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#0062E3] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border ${
              dashboard?.domain_health?.dns_all_passed
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-slate-100 text-slate-700 border-slate-200'
            }`}
            title="Mail Server Hostname"
          >
            <Mail className="w-3 h-3 text-[#0062E3]" />
            <span className="font-mono">{dashboard?.domain_health?.mail_host || 'mail.kdrsoftwares.in'}</span>
            {dashboard?.domain_health?.dns_all_passed && (
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            )}
          </span>
          {can('mail.send') && (
            <PanelButton type="button" size="sm" onClick={() => openCompose()}>
              <PenSquare className="w-3.5 h-3.5" />
              <span>Compose</span>
            </PanelButton>
          )}
        </div>
      </div>

      {bannerMsg && (
        <div className="px-3.5 py-2 rounded-lg bg-blue-50 border border-blue-200 text-xs text-slate-800 flex items-center justify-between">
          <span>{bannerMsg}</span>
          <button
            type="button"
            onClick={() => setBannerMsg(null)}
            className="text-[#0062E3] font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* VIEW 1: GMAIL-STYLE 3-PANE EMAIL CLIENT */}
      {activeTab === 'webmail' && (
        <WebmailWorkspace
          mailboxes={mailboxes}
          dashboard={dashboard}
          onOpenCompose={openCompose}
          onOpenMailboxAdmin={() => setActiveTab('settings')}
          onNotify={notify}
        />
      )}

      {/* VIEW 2: MAILBOX MANAGEMENT, PASSWORDS, QUOTAS & DNS */}
      {activeTab === 'settings' && (
        <MailboxesAndDnsTab mailboxes={mailboxes} onNotify={notify} />
      )}

      {/* VIEW 3: CONTACTS */}
      {activeTab === 'contacts' && (
        <ContactsTab onComposeTo={(init) => openCompose(init)} onNotify={notify} />
      )}

      {/* VIEW 4: TRANSACTIONAL EMAIL TEMPLATES */}
      {activeTab === 'templates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <PanelCard
            className={
              selectedTemplate ? 'lg:col-span-5 overflow-hidden' : 'lg:col-span-12 overflow-hidden'
            }
          >
            <div className="p-3.5 border-b border-slate-100 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900">Reusable Email Templates</span>
              {(can('mail.manage') || can('cms.edit')) && (
                <PanelButton type="button" size="sm" onClick={startNewTemplate}>
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Template</span>
                </PanelButton>
              )}
            </div>

            {templatesLoading ? (
              <div className="p-6 text-xs text-slate-500">Loading templates...</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => selectTemplate(tpl)}
                    className={`w-full text-left p-3.5 hover:bg-slate-50 flex items-start justify-between gap-2 transition-colors ${
                      selectedTemplate?.id === tpl.id
                        ? 'bg-blue-50/70 border-l-2 border-l-[#0062E3]'
                        : ''
                    }`}
                  >
                    <div>
                      <h4 className="text-xs font-semibold text-slate-900">{tpl.name}</h4>
                      <p className="text-[11px] font-mono text-slate-400">{tpl.template_key}</p>
                      <p className="text-[11px] text-slate-600 truncate max-w-xs mt-0.5">{tpl.subject}</p>
                    </div>
                    <StatusBadge status={tpl.is_active ? 'active' : 'draft'} />
                  </button>
                ))}
              </div>
            )}
          </PanelCard>

          {selectedTemplate && (
            <PanelCard className="lg:col-span-7 p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <span className="text-[10px] font-mono uppercase text-[#0062E3]">
                    {selectedTemplate.id > 0 ? `Template #${selectedTemplate.id}` : 'New Template'}
                  </span>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {tplForm.name || 'Untitled Template'}
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  {(can('mail.manage') || can('cms.edit')) && (
                    <PanelButton
                      type="button"
                      size="sm"
                      onClick={() => saveTemplate.mutate()}
                      disabled={saveTemplate.isPending}
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{saveTemplate.isPending ? 'Saving...' : 'Save Template'}</span>
                    </PanelButton>
                  )}
                  {can('cms.delete') && selectedTemplate.id > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Delete template "${selectedTemplate.name}"?`)) {
                          deleteTemplate.mutate(selectedTemplate.id);
                        }
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Template Name</label>
                  <input
                    type="text"
                    value={tplForm.name || ''}
                    onChange={(e) => setTplForm((f) => ({ ...f, name: e.target.value }))}
                    className="w-full px-3 py-1.5 rounded border border-slate-200 text-xs bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Template Key (Slug)
                  </label>
                  <input
                    type="text"
                    value={tplForm.template_key || ''}
                    onChange={(e) => setTplForm((f) => ({ ...f, template_key: e.target.value }))}
                    className="w-full px-3 py-1.5 rounded border border-slate-200 text-xs font-mono bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Email Subject Line
                </label>
                <input
                  type="text"
                  value={tplForm.subject || ''}
                  onChange={(e) => setTplForm((f) => ({ ...f, subject: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded border border-slate-200 text-xs bg-white font-medium"
                />
              </div>

              <div className="p-2.5 rounded bg-slate-50 border border-slate-200/80 space-y-1.5">
                <span className="text-[11px] font-semibold text-slate-700 block">Template Variables:</span>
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
                    <button
                      key={v}
                      type="button"
                      onClick={() => insertVariable(v)}
                      className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-mono text-slate-700 hover:border-[#0062E3] hover:text-[#0062E3]"
                    >
                      + &#123;&#123;{v}&#125;&#125;
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">Plaintext Body</label>
                <textarea
                  rows={5}
                  value={tplForm.body_text || ''}
                  onChange={(e) => setTplForm((f) => ({ ...f, body_text: e.target.value }))}
                  className="w-full px-3 py-2 rounded border border-slate-200 font-mono text-xs bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  HTML Presentation Body
                </label>
                <textarea
                  rows={5}
                  value={tplForm.body_html || ''}
                  onChange={(e) => setTplForm((f) => ({ ...f, body_html: e.target.value }))}
                  className="w-full px-3 py-2 rounded border border-slate-200 font-mono text-xs bg-white"
                />
              </div>

              {selectedTemplate.id > 0 && can('mail.send') && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-2">
                  <input
                    type="email"
                    value={testEmailTo}
                    onChange={(e) => setTestEmailTo(e.target.value)}
                    placeholder="Send test render to email..."
                    className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded border border-slate-200 bg-white text-xs"
                  />
                  <PanelButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={!testEmailTo.trim() || testTemplateMutation.isPending}
                    onClick={() => testTemplateMutation.mutate()}
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Test Email</span>
                  </PanelButton>
                </div>
              )}
            </PanelCard>
          )}
        </div>
      )}

      {/* VIEW 5: SCHEDULE & FOLLOW-UP CALENDAR */}
      {activeTab === 'calendar' && (
        <KDRCalendarView
          title="Scheduled Emails & Conversation Follow-Up Calendar"
          events={calendarEvents}
          emptyMessage="No scheduled emails or conversation follow-ups."
        />
      )}

      {/* VIEW 6: LOGS & BOUNCES (RESTRICTED TO MAIL ADMIN) */}
      {activeTab === 'logs' && can('mail.admin') && <LogsAndBouncesTab onNotify={notify} />}

      {/* COMPOSE MODAL */}
      <ComposeModal
        isOpen={composeOpen}
        onClose={() => setComposeOpen(false)}
        mailboxes={mailboxes}
        correspondents={dashboard?.correspondents}
        initial={composeInitial}
        onDispatched={notify}
      />
    </div>
  );
};

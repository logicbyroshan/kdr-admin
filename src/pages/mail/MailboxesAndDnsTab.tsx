import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Database,
  Globe,
  KeyRound,
  Lock,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { panelApi } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { PanelButton, PanelCard } from '../../components/ui/Primitives';
import type {
  DnsCheckItem,
  MailDomainConfig,
  MailboxAccess,
  MailboxAccount,
} from './types';

interface PanelUserSummary {
  id: number;
  username: string;
  email: string;
  role: string;
}

interface MailboxUsageResponse extends MailboxAccount {
  telemetry_status: 'live' | 'cached_db' | 'unavailable';
  dms_error?: string;
}

interface MailboxesAndDnsTabProps {
  mailboxes: MailboxAccount[];
  onNotify: (msg: string) => void;
}

function evaluatePasswordRules(pw: string, confirmPw: string, usernameOrEmail: string) {
  const local = (usernameOrEmail || '').split('@')[0].toLowerCase();
  const minLen = pw.length >= 10;
  const hasUpper = /[A-Z]/.test(pw);
  const hasLower = /[a-z]/.test(pw);
  const hasDigit = /[0-9]/.test(pw);
  const hasSymbol = /[^A-Za-z0-9]/.test(pw);
  const noUsername = !local || local.length < 3 || !pw.toLowerCase().includes(local);
  const matchesConfirm = Boolean(pw) && pw === confirmPw;
  const allValid = minLen && hasUpper && hasLower && hasDigit && hasSymbol && noUsername && matchesConfirm;
  return { minLen, hasUpper, hasLower, hasDigit, hasSymbol, noUsername, matchesConfirm, allValid };
}

export const MailboxesAndDnsTab: React.FC<MailboxesAndDnsTabProps> = ({ mailboxes, onNotify }) => {
  const { can } = useAuth();
  const qc = useQueryClient();

  const [subTab, setSubTab] = useState<'mailboxes' | 'dns' | 'transport' | 'access'>('mailboxes');
  const [selectedMb, setSelectedMb] = useState<
    (Partial<MailboxAccount> & { aliasesText?: string; forwardText?: string }) | null
  >(null);

  // Create Mailbox Modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createUsername, setCreateUsername] = useState('');
  const [createDisplayName, setCreateDisplayName] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [createConfirmPassword, setCreateConfirmPassword] = useState('');
  const [createQuotaMb, setCreateQuotaMb] = useState<number>(2048);
  const [createIsActive, setCreateIsActive] = useState<boolean>(true);
  const [createType, setCreateType] = useState<'primary' | 'department' | 'noreply'>('department');
  const [createDescription, setCreateDescription] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  // Password Change / Reset Modal state
  const [pwModalMb, setPwModalMb] = useState<MailboxAccount | null>(null);
  const [pwMode, setPwMode] = useState<'admin_reset' | 'self_service'>(
    can('mail.admin') ? 'admin_reset' : 'self_service'
  );
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);

  // Permanent Delete Confirmation Modal state
  const [deleteModalMb, setDeleteModalMb] = useState<MailboxAccount | null>(null);
  const [deleteConfirmEmail, setDeleteConfirmEmail] = useState('');
  const [deleteServerStorage, setDeleteServerStorage] = useState(true);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [smtpPassword, setSmtpPassword] = useState('');
  const [connectionResult, setConnectionResult] = useState<string | null>(null);

  const [newAclUser, setNewAclUser] = useState<number>(0);
  const [newAclMailbox, setNewAclMailbox] = useState<number>(0);

  const { data: domainCfg } = useQuery({
    queryKey: ['panel-mail-domain-config'],
    queryFn: async () => (await panelApi.get<MailDomainConfig>('/mail/domain-config/')).data,
  });

  const activeDomain = domainCfg?.domain || 'kdrsoftwares.in';

  const [cfgForm, setCfgForm] = useState<Partial<MailDomainConfig>>({});
  useEffect(() => {
    if (domainCfg) setCfgForm(domainCfg);
  }, [domainCfg]);

  // Usage telemetry for selected mailbox
  const {
    data: selectedUsage,
    isFetching: usageLoading,
    refetch: refetchUsage,
  } = useQuery({
    queryKey: ['panel-mail-mailbox-usage', selectedMb?.id],
    enabled: Boolean(selectedMb?.id),
    queryFn: async () =>
      (await panelApi.get<MailboxUsageResponse>(`/mail/mailboxes/${selectedMb?.id}/usage/`)).data,
  });

  const { data: aclList = [] } = useQuery({
    queryKey: ['panel-mail-access'],
    queryFn: async () => (await panelApi.get<MailboxAccess[]>('/mail/mailbox-access/')).data,
    enabled: subTab === 'access' && can('mail.admin'),
  });

  const { data: panelUsers = [] } = useQuery({
    queryKey: ['panel-users-min'],
    queryFn: async () => (await panelApi.get<PanelUserSummary[]>('/users/')).data,
    enabled: subTab === 'access' && can('mail.admin'),
  });

  const createMailboxMutation = useMutation({
    mutationFn: async () => {
      setCreateError(null);
      return (
        await panelApi.post<MailboxAccount>('/mail/mailboxes/', {
          username: createUsername.trim().toLowerCase(),
          email: `${createUsername.trim().toLowerCase()}@${activeDomain}`,
          display_name: createDisplayName.trim() || createUsername.trim(),
          password: createPassword,
          confirm_password: createConfirmPassword,
          quota_mb: createQuotaMb,
          is_active: createIsActive,
          mailbox_type: createType,
          description: createDescription.trim(),
        })
      ).data;
    },
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ['panel-mail-mailboxes'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-dashboard'] });
      setShowCreateModal(false);
      setCreateUsername('');
      setCreateDisplayName('');
      setCreatePassword('');
      setCreateConfirmPassword('');
      setCreateDescription('');
      setSelectedMb({
        ...created,
        aliasesText: (created.aliases || []).join(', '),
        forwardText: (created.forward_to || []).join(', '),
      });
      onNotify(`Mailbox ${created.email} provisioned and ready.`);
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      setCreateError(
        typeof e.response?.data === 'object' && e.response?.data !== null
          ? JSON.stringify(e.response.data)
          : String(e.message || 'Failed to create mailbox')
      );
    },
  });

  const saveMailbox = useMutation({
    mutationFn: async () => {
      if (!selectedMb || !selectedMb.id) return null;
      const payload: Record<string, unknown> = {
        display_name: selectedMb.display_name,
        description: selectedMb.description || '',
        mailbox_type: selectedMb.mailbox_type || 'department',
        quota_mb: selectedMb.quota_mb || 2048,
        is_active: selectedMb.is_active ?? true,
        is_default_sender: selectedMb.is_default_sender ?? false,
        aliases: (selectedMb.aliasesText || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        forward_to: (selectedMb.forwardText || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        keep_local_copy_on_forward: selectedMb.keep_local_copy_on_forward ?? true,
        signature_text: selectedMb.signature_text || '',
        signature_html: selectedMb.signature_html || '',
        auto_reply_enabled: selectedMb.auto_reply_enabled ?? false,
        auto_reply_subject: selectedMb.auto_reply_subject || '',
        auto_reply_body: selectedMb.auto_reply_body || '',
        imap_sync_enabled: selectedMb.imap_sync_enabled ?? true,
      };
      return (await panelApi.patch<MailboxAccount>(`/mail/mailboxes/${selectedMb.id}/`, payload)).data;
    },
    onSuccess: (updated) => {
      qc.invalidateQueries({ queryKey: ['panel-mail-mailboxes'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-dashboard'] });
      if (updated) {
        setSelectedMb({
          ...updated,
          aliasesText: (updated.aliases || []).join(', '),
          forwardText: (updated.forward_to || []).join(', '),
        });
      }
      onNotify('Mailbox configuration updated.');
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      onNotify(`Update failed: ${JSON.stringify(e.response?.data || e.message)}`);
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async ({ id, is_active }: { id: number; is_active: boolean }) =>
      (await panelApi.post<MailboxAccount>(`/mail/mailboxes/${id}/toggle-status/`, { is_active })).data,
    onSuccess: (updated) => {
      qc.invalidateQueries({ queryKey: ['panel-mail-mailboxes'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-dashboard'] });
      if (selectedMb?.id === updated.id) {
        setSelectedMb((prev) => (prev ? { ...prev, is_active: updated.is_active } : null));
      }
      onNotify(`Mailbox ${updated.email} is now ${updated.is_active ? 'Active' : 'Suspended'}.`);
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: { detail?: string } }; message?: string };
      onNotify(`Status toggle failed: ${e.response?.data?.detail || e.message}`);
    },
  });

  const passwordChangeMutation = useMutation({
    mutationFn: async () => {
      if (!pwModalMb) return null;
      setPwError(null);
      if (pwMode === 'admin_reset') {
        return (
          await panelApi.post(`/mail/mailboxes/${pwModalMb.id}/reset-password/`, {
            new_password: newPassword,
            confirm_password: confirmNewPassword,
          })
        ).data;
      }
      return (
        await panelApi.post(`/mail/mailboxes/${pwModalMb.id}/change-password/`, {
          current_password: currentPassword,
          new_password: newPassword,
          confirm_password: confirmNewPassword,
        })
      ).data;
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['panel-mail-mailboxes'] });
      setPwModalMb(null);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      onNotify(res?.detail || 'Mailbox password updated successfully.');
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: { detail?: string } }; message?: string };
      setPwError(e.response?.data?.detail || JSON.stringify(e.response?.data || e.message));
    },
  });

  const deleteMailboxMutation = useMutation({
    mutationFn: async () => {
      if (!deleteModalMb) return null;
      setDeleteError(null);
      return (
        await panelApi.post(`/mail/mailboxes/${deleteModalMb.id}/delete-mailbox/`, {
          confirm_email: deleteConfirmEmail.trim(),
          delete_server_storage: deleteServerStorage,
        })
      ).data;
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['panel-mail-mailboxes'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-dashboard'] });
      if (selectedMb?.id === deleteModalMb?.id) {
        setSelectedMb(null);
      }
      setDeleteModalMb(null);
      setDeleteConfirmEmail('');
      onNotify(`Permanently deleted mailbox ${res?.email || ''}.`);
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: { detail?: string } }; message?: string };
      setDeleteError(e.response?.data?.detail || String(e.message));
    },
  });

  const saveDomainConfig = useMutation({
    mutationFn: async () => {
      const payload = { ...cfgForm } as Record<string, unknown>;
      if (smtpPassword.trim()) payload.smtp_password = smtpPassword.trim();
      return (await panelApi.patch('/mail/domain-config/', payload)).data;
    },
    onSuccess: () => {
      setSmtpPassword('');
      qc.invalidateQueries({ queryKey: ['panel-mail-domain-config'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-dashboard'] });
      onNotify('Domain & Transport settings updated.');
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      onNotify(`Error saving domain settings: ${JSON.stringify(e.response?.data || e.message)}`);
    },
  });

  const verifyDnsMutation = useMutation({
    mutationFn: async () => (await panelApi.post('/mail/verify-dns/')).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['panel-mail-domain-config'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-dashboard'] });
      onNotify('Live DNS check completed.');
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      onNotify(`Error verifying DNS: ${JSON.stringify(e.response?.data || e.message)}`);
    },
  });

  const testConnMutation = useMutation({
    mutationFn: async (protocol: 'smtp' | 'imap') =>
      (await panelApi.post('/mail/test-connection/', { protocol })).data,
    onSuccess: (res) => {
      setConnectionResult(JSON.stringify(res, null, 2));
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      const msg = JSON.stringify(e.response?.data || e.message);
      setConnectionResult(msg);
      onNotify(`Error testing connection: ${msg}`);
    },
  });

  const grantAclMutation = useMutation({
    mutationFn: async () =>
      (
        await panelApi.post('/mail/mailbox-access/', {
          user: newAclUser,
          mailbox: newAclMailbox,
          can_read: true,
          can_send: true,
          can_manage: false,
        })
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['panel-mail-access'] });
      onNotify('Mailbox access granted.');
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      onNotify(`Error granting mailbox access: ${JSON.stringify(e.response?.data || e.message)}`);
    },
  });

  const deleteAclMutation = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/mail/mailbox-access/${id}/`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['panel-mail-access'] });
      onNotify('Mailbox access revoked.');
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      onNotify(`Error revoking mailbox access: ${JSON.stringify(e.response?.data || e.message)}`);
    },
  });

  const dnsChecks: DnsCheckItem[] = domainCfg?.dns_verification_cache?.checks || [];
  const createPwRules = evaluatePasswordRules(createPassword, createConfirmPassword, createUsername);
  const modalPwRules = evaluatePasswordRules(newPassword, confirmNewPassword, pwModalMb?.email || '');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: 'mailboxes', label: `Mailbox Accounts (${mailboxes.length})`, icon: KeyRound },
            ...(can('mail.admin')
              ? [
                  { key: 'dns', label: 'Cloudflare DNS & Auth', icon: Globe },
                  { key: 'transport', label: 'SMTP / IMAP & Automation', icon: Server },
                  { key: 'access', label: 'Team Mailbox Permissions', icon: UserCheck },
                ]
              : []),
          ].map((t) => {
            const Icon = t.icon;
            const active = subTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setSubTab(t.key as typeof subTab)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium ${
                  active
                    ? 'bg-[#0062E3] text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {can('mail.admin') && subTab === 'mailboxes' && (
          <PanelButton
            type="button"
            size="sm"
            onClick={() => {
              setCreateError(null);
              setShowCreateModal(true);
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create New Mailbox</span>
          </PanelButton>
        )}
      </div>

      {/* SUBTAB 1: MAILBOX ACCOUNTS LIFECYCLE MANAGEMENT */}
      {subTab === 'mailboxes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <PanelCard className={selectedMb ? 'lg:col-span-5 overflow-hidden' : 'lg:col-span-12 overflow-hidden'}>
            <div className="p-3.5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-slate-900 block">
                  Corporate Mailboxes (@{activeDomain})
                </span>
                <span className="text-[11px] text-slate-500">
                  Manage accounts, passwords, storage quotas, signatures, and status directly from the panel.
                </span>
              </div>
            </div>
            <div className="divide-y divide-slate-100">
              {mailboxes.map((mb) => (
                <div
                  key={mb.id}
                  onClick={() =>
                    setSelectedMb({
                      ...mb,
                      aliasesText: (mb.aliases || []).join(', '),
                      forwardText: (mb.forward_to || []).join(', '),
                    })
                  }
                  className={`p-3.5 hover:bg-slate-50 cursor-pointer flex flex-wrap items-center justify-between gap-3 transition-colors ${
                    selectedMb?.id === mb.id ? 'bg-blue-50/70 border-l-2 border-l-[#0062E3]' : ''
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold font-mono text-slate-900">{mb.email}</span>
                      {mb.is_default_sender && (
                        <span className="px-1.5 py-0.5 rounded bg-blue-100 text-[#0062E3] text-[10px] font-semibold">
                          Default Sender
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          mb.is_active
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {mb.is_active ? 'Active' : 'Suspended'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      {mb.display_name} &bull; <span className="capitalize">{mb.mailbox_type}</span> &bull;{' '}
                      {mb.used_mb} MB / {mb.quota_mb} MB ({mb.unread_count} unread)
                    </p>
                    {mb.description && <p className="text-[11px] text-slate-400 truncate">{mb.description}</p>}
                  </div>

                  <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => {
                        setPwModalMb(mb);
                        setPwMode(can('mail.admin') ? 'admin_reset' : 'self_service');
                        setCurrentPassword('');
                        setNewPassword('');
                        setConfirmNewPassword('');
                        setPwError(null);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700"
                      title="Change or reset mailbox password"
                    >
                      <Lock className="w-3 h-3 text-[#0062E3]" />
                      <span>Password</span>
                    </button>

                    {can('mail.admin') && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            toggleStatusMutation.mutate({ id: mb.id, is_active: !mb.is_active })
                          }
                          disabled={toggleStatusMutation.isPending}
                          className="p-1.5 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
                          title={mb.is_active ? 'Suspend mailbox' : 'Reactivate mailbox'}
                        >
                          {mb.is_active ? (
                            <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                          ) : (
                            <PlayCircle className="w-3.5 h-3.5 text-emerald-600" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteModalMb(mb);
                            setDeleteConfirmEmail('');
                            setDeleteServerStorage(true);
                            setDeleteError(null);
                          }}
                          className="p-1.5 rounded border border-slate-200 bg-white hover:bg-rose-50 text-slate-400 hover:text-rose-600"
                          title="Delete mailbox permanently"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </PanelCard>

          {selectedMb && selectedMb.id && (
            <PanelCard className="lg:col-span-7 p-4 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <span className="text-[10px] font-mono uppercase text-[#0062E3]">
                    Mailbox Configuration &amp; Storage Telemetry
                  </span>
                  <h3 className="text-sm font-bold font-mono text-slate-900">{selectedMb.email}</h3>
                </div>
                <div className="flex items-center gap-2">
                  <PanelButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      const found = mailboxes.find((x) => x.id === selectedMb.id);
                      if (found) {
                        setPwModalMb(found);
                        setPwMode(can('mail.admin') ? 'admin_reset' : 'self_service');
                        setPwError(null);
                      }
                    }}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Change Password</span>
                  </PanelButton>
                  <PanelButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setSelectedMb(null)}
                  >
                    Close
                  </PanelButton>
                  <PanelButton
                    type="button"
                    size="sm"
                    onClick={() => saveMailbox.mutate()}
                    disabled={saveMailbox.isPending}
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saveMailbox.isPending ? 'Saving...' : 'Save Changes'}</span>
                  </PanelButton>
                </div>
              </div>

              {/* LIVE MAILBOX STORAGE & USAGE TELEMETRY CARD */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/90 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                    <Database className="w-3.5 h-3.5 text-[#0062E3]" />
                    <span>Mailbox Usage &amp; Server Status</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-mono text-slate-600">
                      Telemetry:{' '}
                      {selectedUsage?.telemetry_status === 'live'
                        ? 'Live Dovecot Quota'
                        : selectedUsage?.telemetry_status === 'cached_db'
                        ? 'Synced Messages DB'
                        : 'Unavailable (Not yet synced)'}
                    </span>
                    <button
                      type="button"
                      onClick={() => refetchUsage()}
                      disabled={usageLoading}
                      className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
                      title="Refresh usage from server"
                    >
                      <RefreshCw className={`w-3 h-3 ${usageLoading ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                    <div className="text-[10px] font-mono uppercase text-slate-400">Total Quota</div>
                    <div className="text-sm font-bold text-slate-900 mt-0.5">
                      {selectedUsage?.quota_mb ?? selectedMb.quota_mb} MB
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                    <div className="text-[10px] font-mono uppercase text-slate-400">Used Storage</div>
                    <div className="text-sm font-bold text-slate-900 mt-0.5">
                      {selectedUsage?.telemetry_status === 'unavailable' &&
                      (selectedUsage?.used_bytes ?? 0) === 0
                        ? 'Unavailable'
                        : `${selectedUsage?.used_mb ?? selectedMb.used_mb ?? 0} MB`}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                    <div className="text-[10px] font-mono uppercase text-slate-400">Available</div>
                    <div className="text-sm font-bold text-slate-900 mt-0.5">
                      {selectedUsage?.available_mb !== undefined
                        ? `${selectedUsage.available_mb} MB`
                        : `${Math.max(0, (selectedMb.quota_mb || 2048) - (selectedMb.used_mb || 0))} MB`}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                    <div className="text-[10px] font-mono uppercase text-slate-400">Messages / Unread</div>
                    <div className="text-sm font-bold text-slate-900 mt-0.5">
                      {selectedUsage?.message_count ?? selectedMb.message_count ?? 0}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        ({selectedUsage?.unread_count ?? selectedMb.unread_count ?? 0} unread)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-500 pt-1">
                  <span>
                    Last IMAP Sync:{' '}
                    <strong>
                      {selectedMb.last_imap_sync_at
                        ? new Date(selectedMb.last_imap_sync_at).toLocaleString()
                        : 'Never synced'}
                    </strong>
                  </span>
                  {selectedMb.last_imap_error && (
                    <span className="text-rose-600 font-mono text-[10px]">
                      Last sync note: {selectedMb.last_imap_error}
                    </span>
                  )}
                </div>
              </div>

              {/* Editable Settings */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Display Name</label>
                  <input
                    type="text"
                    value={selectedMb.display_name || ''}
                    onChange={(e) => setSelectedMb({ ...selectedMb, display_name: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Quota Limit (MB)</label>
                  <input
                    type="number"
                    min={50}
                    max={102400}
                    value={selectedMb.quota_mb || 2048}
                    onChange={(e) => setSelectedMb({ ...selectedMb, quota_mb: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Description / Notes
                  </label>
                  <input
                    type="text"
                    value={selectedMb.description || ''}
                    onChange={(e) => setSelectedMb({ ...selectedMb, description: e.target.value })}
                    placeholder="Department purpose or owner notes..."
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Aliases (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={selectedMb.aliasesText || ''}
                    onChange={(e) => setSelectedMb({ ...selectedMb, aliasesText: e.target.value })}
                    placeholder="contact@kdrsoftwares.in, info@kdrsoftwares.in"
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Forward To (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={selectedMb.forwardText || ''}
                    onChange={(e) => setSelectedMb({ ...selectedMb, forwardText: e.target.value })}
                    placeholder="ops@kdrsoftwares.in"
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 font-mono"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedMb.is_active ?? true}
                    onChange={(e) => setSelectedMb({ ...selectedMb, is_active: e.target.checked })}
                  />
                  <span>Active (Send &amp; Receive Enabled)</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedMb.is_default_sender ?? false}
                    onChange={(e) => setSelectedMb({ ...selectedMb, is_default_sender: e.target.checked })}
                  />
                  <span>Default System Sender</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedMb.auto_reply_enabled ?? false}
                    onChange={(e) => setSelectedMb({ ...selectedMb, auto_reply_enabled: e.target.checked })}
                  />
                  <span>Enable Out-of-Office Auto-Reply</span>
                </label>
              </div>

              {selectedMb.auto_reply_enabled && (
                <div className="p-3 rounded bg-slate-50 border border-slate-200 space-y-2">
                  <input
                    type="text"
                    placeholder="Auto-Reply Subject"
                    value={selectedMb.auto_reply_subject || ''}
                    onChange={(e) => setSelectedMb({ ...selectedMb, auto_reply_subject: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                  />
                  <textarea
                    rows={3}
                    placeholder="Out of office / Auto-acknowledgement message..."
                    value={selectedMb.auto_reply_body || ''}
                    onChange={(e) => setSelectedMb({ ...selectedMb, auto_reply_body: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Plaintext Signature</label>
                  <textarea
                    rows={3}
                    value={selectedMb.signature_text || ''}
                    onChange={(e) => setSelectedMb({ ...selectedMb, signature_text: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">HTML Signature</label>
                  <textarea
                    rows={3}
                    value={selectedMb.signature_html || ''}
                    onChange={(e) => setSelectedMb({ ...selectedMb, signature_html: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 font-mono"
                  />
                </div>
              </div>
            </PanelCard>
          )}
        </div>
      )}

      {/* SUBTAB 2: CLOUDFLARE DNS DIAGNOSTICS */}
      {subTab === 'dns' && (
        <PanelCard className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Live DNS &amp; Deliverability Inspection ({cfgForm.domain || 'kdrsoftwares.in'})
              </h3>
              <p className="text-xs text-slate-500">
                Queries live public DNS resolvers for A, MX, SPF, DKIM, DMARC, and VPS PTR records.
              </p>
            </div>
            <PanelButton
              type="button"
              size="sm"
              onClick={() => verifyDnsMutation.mutate()}
              disabled={verifyDnsMutation.isPending}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${verifyDnsMutation.isPending ? 'animate-spin' : ''}`} />
              <span>{verifyDnsMutation.isPending ? 'Checking Live DNS...' : 'Run Live DNS Check'}</span>
            </PanelButton>
          </div>

          {dnsChecks.length === 0 ? (
            <div className="p-6 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
              Click <strong>Run Live DNS Check</strong> to query the live DNS state for{' '}
              <code>kdrsoftwares.in</code> and <code>mail.kdrsoftwares.in</code>.
            </div>
          ) : (
            <div className="space-y-2.5">
              {dnsChecks.map((chk) => (
                <div
                  key={chk.key}
                  className={`p-3.5 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    chk.passed
                      ? 'bg-emerald-50/50 border-emerald-200'
                      : chk.status === 'warning'
                      ? 'bg-amber-50/60 border-amber-200'
                      : 'bg-rose-50/50 border-rose-200'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 font-semibold text-slate-900">
                      {chk.passed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      ) : chk.status === 'warning' ? (
                        <AlertTriangle className="w-4 h-4 text-amber-600" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-600" />
                      )}
                      <span>{chk.label}</span>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      <strong>Required:</strong> <code className="bg-white/80 px-1 rounded">{chk.expected}</code>
                    </p>
                    <p className="text-[11px] text-slate-600">
                      <strong>Live Observed:</strong>{' '}
                      <code className="bg-white/80 px-1 rounded">
                        {chk.actual.length > 0 ? chk.actual.join(' | ') : '(No record published)'}
                      </code>
                    </p>
                    {!chk.passed && <p className="text-[11px] font-medium text-slate-800">{chk.recommendation}</p>}
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded text-[10px] font-mono uppercase self-start sm:self-center ${
                      chk.passed ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {chk.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </PanelCard>
      )}

      {/* SUBTAB 3: SMTP / IMAP & ENQUIRY AUTOMATION */}
      {subTab === 'transport' && (
        <PanelCard className="p-5 space-y-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                SMTP Outbound, IMAP Inbound &amp; Enquiry Integration
              </h3>
              <p className="text-xs text-slate-500">
                Configure Docker Mailserver (Postfix 587 STARTTLS / Dovecot 993 IMAPS) endpoints and verify live handshakes.
              </p>
            </div>
            {can('mail.admin') && (
              <div className="flex items-center gap-2">
                <PanelButton type="button" variant="secondary" size="sm" onClick={() => testConnMutation.mutate('smtp')}>
                  Test SMTP
                </PanelButton>
                <PanelButton type="button" variant="secondary" size="sm" onClick={() => testConnMutation.mutate('imap')}>
                  Test IMAP
                </PanelButton>
                <PanelButton
                  type="button"
                  size="sm"
                  onClick={() => saveDomainConfig.mutate()}
                  disabled={saveDomainConfig.isPending}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Settings</span>
                </PanelButton>
              </div>
            )}
          </div>

          {connectionResult && (
            <pre className="p-3 rounded bg-slate-900 text-emerald-300 font-mono text-[11px] overflow-x-auto">
              {connectionResult}
            </pre>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Mail Domain</label>
              <input
                type="text"
                value={cfgForm.domain || ''}
                onChange={(e) => setCfgForm({ ...cfgForm, domain: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Mail Hostname (MX / FQDN)</label>
              <input
                type="text"
                value={cfgForm.mail_host || ''}
                onChange={(e) => setCfgForm({ ...cfgForm, mail_host: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Production VPS IP</label>
              <input
                type="text"
                value={cfgForm.vps_ip || ''}
                onChange={(e) => setCfgForm({ ...cfgForm, vps_ip: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">SMTP Host</label>
              <input
                type="text"
                value={cfgForm.smtp_host || ''}
                onChange={(e) => setCfgForm({ ...cfgForm, smtp_host: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">SMTP Port</label>
              <input
                type="number"
                value={cfgForm.smtp_port || 587}
                onChange={(e) => setCfgForm({ ...cfgForm, smtp_port: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Transport Mode</label>
              <select
                value={cfgForm.smtp_mode || 'self_hosted'}
                onChange={(e) =>
                  setCfgForm({ ...cfgForm, smtp_mode: e.target.value as MailDomainConfig['smtp_mode'] })
                }
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white"
              >
                <option value="self_hosted">Self-Hosted Postfix (STARTTLS/587)</option>
                <option value="local_postfix">Localhost Postfix Relay (127.0.0.1)</option>
                <option value="external_relay">External SMTP Relay</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                SMTP Relay Username (optional fallback)
              </label>
              <input
                type="text"
                value={cfgForm.smtp_username || ''}
                onChange={(e) => setCfgForm({ ...cfgForm, smtp_username: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                SMTP Relay Password {cfgForm.has_smtp_password ? '(Saved)' : ''}
              </label>
              <input
                type="password"
                value={smtpPassword}
                onChange={(e) => setSmtpPassword(e.target.value)}
                placeholder="Update SMTP password"
                className="w-full px-2.5 py-1.5 rounded border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">IMAP Host &amp; Port</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={cfgForm.imap_host || ''}
                  onChange={(e) => setCfgForm({ ...cfgForm, imap_host: e.target.value })}
                  className="flex-1 px-2.5 py-1.5 rounded border border-slate-200"
                />
                <input
                  type="number"
                  value={cfgForm.imap_port || 993}
                  onChange={(e) => setCfgForm({ ...cfgForm, imap_port: Number(e.target.value) })}
                  className="w-20 px-2 py-1.5 rounded border border-slate-200"
                />
              </div>
            </div>
          </div>

          {/* Website Enquiry Integration */}
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <ShieldCheck className="w-4 h-4 text-[#0062E3]" />
                <span>Automated Enquiry Email Integration</span>
              </div>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfgForm.auto_ack_enquiry_enabled ?? true}
                  onChange={(e) => setCfgForm({ ...cfgForm, auto_ack_enquiry_enabled: e.target.checked })}
                />
                <span>Send customer auto-acknowledgement on Enquiry</span>
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Internal Notification Recipients
                </label>
                <input
                  type="text"
                  value={cfgForm.enquiry_notify_recipients || ''}
                  onChange={(e) => setCfgForm({ ...cfgForm, enquiry_notify_recipients: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Acknowledgement Template Key
                </label>
                <input
                  type="text"
                  value={cfgForm.enquiry_ack_template_key || ''}
                  onChange={(e) => setCfgForm({ ...cfgForm, enquiry_ack_template_key: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Admin Notify Template Key</label>
                <input
                  type="text"
                  value={cfgForm.enquiry_notify_template_key || ''}
                  onChange={(e) => setCfgForm({ ...cfgForm, enquiry_notify_template_key: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Postfix Inbound Pipe Webhook Secret (<code>X-KDR-Mail-Secret</code>)
              </label>
              <input
                type="text"
                readOnly
                value={cfgForm.inbound_webhook_secret || ''}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-slate-100 font-mono text-[11px] text-slate-600"
              />
            </div>
          </div>

          {/* Security, TLS, Retention & DNS Authentication Policy */}
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
            <span className="font-semibold text-slate-900 block">TLS, Retention &amp; DNS Expected Records</span>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Trash Retention (days)</label>
                <input
                  type="number"
                  min={1}
                  value={cfgForm.retention_trash_days ?? 30}
                  onChange={(e) => setCfgForm({ ...cfgForm, retention_trash_days: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Spam Retention (days)</label>
                <input
                  type="number"
                  min={1}
                  value={cfgForm.retention_spam_days ?? 30}
                  onChange={(e) => setCfgForm({ ...cfgForm, retention_spam_days: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">DKIM Selector</label>
                <input
                  type="text"
                  value={cfgForm.dkim_selector || 'mail'}
                  onChange={(e) => setCfgForm({ ...cfgForm, dkim_selector: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white font-mono"
                />
              </div>
              <div className="flex flex-col justify-end gap-1.5 pb-1">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfgForm.smtp_use_tls ?? true}
                    onChange={(e) => setCfgForm({ ...cfgForm, smtp_use_tls: e.target.checked })}
                  />
                  <span>SMTP STARTTLS</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfgForm.imap_use_ssl ?? true}
                    onChange={(e) => setCfgForm({ ...cfgForm, imap_use_ssl: e.target.checked })}
                  />
                  <span>IMAP SSL/TLS</span>
                </label>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Expected SPF TXT Record</label>
                <input
                  type="text"
                  value={cfgForm.spf_expected || ''}
                  onChange={(e) => setCfgForm({ ...cfgForm, spf_expected: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white font-mono text-[11px]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Expected DMARC TXT Record</label>
                <input
                  type="text"
                  value={cfgForm.dmarc_expected || ''}
                  onChange={(e) => setCfgForm({ ...cfgForm, dmarc_expected: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white font-mono text-[11px]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">DKIM Private Key Path</label>
                <input
                  type="text"
                  value={cfgForm.dkim_private_key_path || ''}
                  onChange={(e) => setCfgForm({ ...cfgForm, dkim_private_key_path: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white font-mono text-[11px]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">DKIM Public TXT Value</label>
                <input
                  type="text"
                  value={cfgForm.dkim_public_key || ''}
                  onChange={(e) => setCfgForm({ ...cfgForm, dkim_public_key: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white font-mono text-[11px]"
                />
              </div>
            </div>
          </div>
        </PanelCard>
      )}

      {/* SUBTAB 4: USER ACCESS CONTROL */}
      {subTab === 'access' && can('mail.admin') && (
        <PanelCard className="p-5 space-y-4 text-xs">
          <h3 className="text-sm font-semibold text-slate-900">Team Mailbox Permissions (ACL)</h3>
          <div className="flex flex-wrap items-center gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200">
            <select
              value={newAclUser}
              onChange={(e) => setNewAclUser(Number(e.target.value))}
              className="px-2.5 py-1.5 rounded border border-slate-200 bg-white"
            >
              <option value={0}>Select Panel User...</option>
              {panelUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.username} ({u.role})
                </option>
              ))}
            </select>
            <select
              value={newAclMailbox}
              onChange={(e) => setNewAclMailbox(Number(e.target.value))}
              className="px-2.5 py-1.5 rounded border border-slate-200 bg-white"
            >
              <option value={0}>Select Mailbox...</option>
              {mailboxes.map((mb) => (
                <option key={mb.id} value={mb.id}>
                  {mb.email}
                </option>
              ))}
            </select>
            <PanelButton
              type="button"
              size="sm"
              disabled={!newAclUser || !newAclMailbox || grantAclMutation.isPending}
              onClick={() => grantAclMutation.mutate()}
            >
              Grant Read/Send Access
            </PanelButton>
          </div>

          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-3.5 py-2">Panel User</th>
                <th className="px-3.5 py-2">Mailbox</th>
                <th className="px-3.5 py-2">Read</th>
                <th className="px-3.5 py-2">Send</th>
                <th className="px-3.5 py-2">Manage</th>
                <th className="px-3.5 py-2 text-right">Revoke</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {aclList.map((acl) => (
                <tr key={acl.id}>
                  <td className="px-3.5 py-2 font-medium text-slate-900">{acl.username}</td>
                  <td className="px-3.5 py-2 font-mono">{acl.mailbox_email}</td>
                  <td className="px-3.5 py-2">{acl.can_read ? 'Yes' : 'No'}</td>
                  <td className="px-3.5 py-2">{acl.can_send ? 'Yes' : 'No'}</td>
                  <td className="px-3.5 py-2">{acl.can_manage ? 'Yes' : 'No'}</td>
                  <td className="px-3.5 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => deleteAclMutation.mutate(acl.id)}
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </PanelCard>
      )}

      {/* MODAL 1: CREATE NEW MAILBOX */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden text-xs">
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-blue-400" />
                <span className="font-semibold">Create New Corporate Mailbox</span>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded hover:bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 max-h-[82vh] overflow-y-auto">
              {createError && (
                <div className="p-2.5 rounded bg-rose-50 border border-rose-200 text-rose-800 font-mono text-[11px]">
                  {createError}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Mailbox Username &amp; Domain
                </label>
                <div className="flex items-center">
                  <input
                    type="text"
                    value={createUsername}
                    onChange={(e) => setCreateUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))}
                    placeholder="hr or support or billing"
                    className="flex-1 px-3 py-1.5 rounded-l border border-slate-200 font-mono"
                  />
                  <span className="px-3 py-1.5 bg-slate-100 border border-l-0 border-slate-200 rounded-r font-mono text-slate-600">
                    @{activeDomain}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Display Name / Owner
                  </label>
                  <input
                    type="text"
                    value={createDisplayName}
                    onChange={(e) => setCreateDisplayName(e.target.value)}
                    placeholder="KDR Human Resources"
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Mailbox Type</label>
                  <select
                    value={createType}
                    onChange={(e) => setCreateType(e.target.value as typeof createType)}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                  >
                    <option value="primary">Primary / Individual</option>
                    <option value="department">Department / Shared</option>
                    <option value="noreply">Automated / No-Reply</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Initial Password</label>
                  <input
                    type="password"
                    value={createPassword}
                    onChange={(e) => setCreatePassword(e.target.value)}
                    placeholder="Strong password (10+ chars)"
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Confirm Password</label>
                  <input
                    type="password"
                    value={createConfirmPassword}
                    onChange={(e) => setCreateConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                  />
                </div>
              </div>

              {/* Password Strength Checklist */}
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1 text-[11px]">
                <span className="font-semibold text-slate-700 block">Password Security Policy:</span>
                <div className="grid grid-cols-2 gap-1">
                  {[
                    { ok: createPwRules.minLen, label: '10+ characters' },
                    { ok: createPwRules.hasUpper, label: 'Uppercase letter (A-Z)' },
                    { ok: createPwRules.hasLower, label: 'Lowercase letter (a-z)' },
                    { ok: createPwRules.hasDigit, label: 'Number (0-9)' },
                    { ok: createPwRules.hasSymbol, label: 'Special symbol (!@#$)' },
                    { ok: createPwRules.matchesConfirm, label: 'Passwords match' },
                  ].map((r) => (
                    <span
                      key={r.label}
                      className={`inline-flex items-center gap-1 ${
                        r.ok ? 'text-emerald-700 font-medium' : 'text-slate-400'
                      }`}
                    >
                      <Check className="w-3 h-3" />
                      <span>{r.label}</span>
                    </span>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Storage Quota (MB)</label>
                  <input
                    type="number"
                    min={50}
                    max={102400}
                    value={createQuotaMb}
                    onChange={(e) => setCreateQuotaMb(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Initial Status</label>
                  <select
                    value={createIsActive ? 'active' : 'suspended'}
                    onChange={(e) => setCreateIsActive(e.target.value === 'active')}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                  >
                    <option value="active">Active (Send &amp; Receive)</option>
                    <option value="suspended">Suspended / Disabled</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Description / Notes (optional)
                </label>
                <input
                  type="text"
                  value={createDescription}
                  onChange={(e) => setCreateDescription(e.target.value)}
                  placeholder="Purpose or owner notes..."
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                />
              </div>
            </div>

            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <PanelButton type="button" variant="secondary" size="sm" onClick={() => setShowCreateModal(false)}>
                Cancel
              </PanelButton>
              <PanelButton
                type="button"
                size="sm"
                disabled={
                  !createUsername.trim() ||
                  !createPwRules.allValid ||
                  createMailboxMutation.isPending
                }
                onClick={() => createMailboxMutation.mutate()}
              >
                {createMailboxMutation.isPending ? 'Provisioning on Server...' : 'Create Mailbox'}
              </PanelButton>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: CHANGE / RESET MAILBOX PASSWORD */}
      {pwModalMb && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden text-xs">
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-blue-400" />
                <span className="font-semibold">Password Management — {pwModalMb.email}</span>
              </div>
              <button
                type="button"
                onClick={() => setPwModalMb(null)}
                className="p-1 rounded hover:bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              {can('mail.admin') && (
                <div className="flex rounded-lg bg-slate-100 p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setPwMode('admin_reset')}
                    className={`flex-1 py-1.5 rounded-md font-medium ${
                      pwMode === 'admin_reset' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Admin Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setPwMode('self_service')}
                    className={`flex-1 py-1.5 rounded-md font-medium ${
                      pwMode === 'self_service' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Self-Service (Verify Current)
                  </button>
                </div>
              )}

              {pwError && (
                <div className="p-2.5 rounded bg-rose-50 border border-rose-200 text-rose-800 font-mono text-[11px]">
                  {pwError}
                </div>
              )}

              {pwMode === 'self_service' && (
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Current Password</label>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current mailbox password"
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">New Password</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new strong password"
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">Confirm New Password</label>
                <input
                  type="password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                />
              </div>

              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1 text-[11px]">
                <div className="grid grid-cols-2 gap-1">
                  {[
                    { ok: modalPwRules.minLen, label: '10+ characters' },
                    { ok: modalPwRules.hasUpper, label: 'Uppercase (A-Z)' },
                    { ok: modalPwRules.hasLower, label: 'Lowercase (a-z)' },
                    { ok: modalPwRules.hasDigit, label: 'Number (0-9)' },
                    { ok: modalPwRules.hasSymbol, label: 'Symbol (!@#$)' },
                    { ok: modalPwRules.matchesConfirm, label: 'Passwords match' },
                  ].map((r) => (
                    <span
                      key={r.label}
                      className={`inline-flex items-center gap-1 ${
                        r.ok ? 'text-emerald-700 font-medium' : 'text-slate-400'
                      }`}
                    >
                      <Check className="w-3 h-3" />
                      <span>{r.label}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <PanelButton type="button" variant="secondary" size="sm" onClick={() => setPwModalMb(null)}>
                Cancel
              </PanelButton>
              <PanelButton
                type="button"
                size="sm"
                disabled={
                  !modalPwRules.allValid ||
                  (pwMode === 'self_service' && !currentPassword) ||
                  passwordChangeMutation.isPending
                }
                onClick={() => passwordChangeMutation.mutate()}
              >
                {passwordChangeMutation.isPending ? 'Updating on Server...' : 'Update Password'}
              </PanelButton>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: PERMANENT DELETE MAILBOX CONFIRMATION */}
      {deleteModalMb && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md bg-white rounded-xl shadow-2xl border border-rose-200 overflow-hidden text-xs">
            <div className="px-4 py-3 bg-rose-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                <span className="font-semibold">Permanent Mailbox Deletion</span>
              </div>
              <button
                type="button"
                onClick={() => setDeleteModalMb(null)}
                className="p-1 rounded hover:bg-rose-700 text-rose-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              {deleteError && (
                <div className="p-2.5 rounded bg-rose-50 border border-rose-200 text-rose-800 font-mono text-[11px]">
                  {deleteError}
                </div>
              )}

              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
                <p className="font-semibold">Did you mean to Suspend instead?</p>
                <p className="text-[11px]">
                  Suspending a mailbox blocks sending/receiving while preserving all existing emails. Permanent deletion removes{' '}
                  <strong>{deleteModalMb.email}</strong> and all stored messages in the panel database.
                </p>
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deleteServerStorage}
                  onChange={(e) => setDeleteServerStorage(e.target.checked)}
                />
                <span>Also delete mailbox account from Docker Mailserver (`mail.kdrsoftwares.in`)</span>
              </label>

              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Type <code className="font-bold text-rose-600">{deleteModalMb.email}</code> to confirm:
                </label>
                <input
                  type="text"
                  value={deleteConfirmEmail}
                  onChange={(e) => setDeleteConfirmEmail(e.target.value)}
                  placeholder={deleteModalMb.email}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 font-mono"
                />
              </div>
            </div>

            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <PanelButton type="button" variant="secondary" size="sm" onClick={() => setDeleteModalMb(null)}>
                Cancel
              </PanelButton>
              <button
                type="button"
                disabled={
                  deleteConfirmEmail.trim().toLowerCase() !== deleteModalMb.email.toLowerCase() ||
                  deleteMailboxMutation.isPending
                }
                onClick={() => deleteMailboxMutation.mutate()}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white font-semibold text-xs"
              >
                {deleteMailboxMutation.isPending ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

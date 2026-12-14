import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, Play, Plus, RefreshCw, Search, ShieldBan, Trash2 } from 'lucide-react';
import { panelApi } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { KDRConfirmDialog, KDRInput, KDRSelect } from '../../components/ui/FormControls';
import { EmptyState, PanelButton, PanelCard, StatusBadge } from '../../components/ui/Primitives';
import type { MailDeliveryLog, MailSuppression } from './types';

interface LogsAndBouncesTabProps {
  onNotify: (msg: string) => void;
}

const formatErr = (err: unknown, label: string) => {
  const e = err as { response?: { data?: unknown }; message?: string };
  return `Error (${label}): ${e.response?.data ? JSON.stringify(e.response.data) : e.message}`;
};

export const LogsAndBouncesTab: React.FC<LogsAndBouncesTabProps> = ({ onNotify }) => {
  const { can } = useAuth();
  const qc = useQueryClient();

  const [subView, setSubView] = useState<'logs' | 'suppressions'>('logs');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [directionFilter, setDirectionFilter] = useState('');

  const [newSuppressEmail, setNewSuppressEmail] = useState('');
  const [newSuppressReason, setNewSuppressReason] = useState<MailSuppression['reason']>('manual_block');
  const [confirmDeleteSupp, setConfirmDeleteSupp] = useState<MailSuppression | null>(null);

  const { data: logs = [], isFetching: logsLoading, refetch: refetchLogs } = useQuery({
    queryKey: ['panel-mail-logs', search, statusFilter, directionFilter],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (search.trim()) p.set('search', search.trim());
      if (statusFilter) p.set('status', statusFilter);
      if (directionFilter) p.set('direction', directionFilter);
      return (await panelApi.get<MailDeliveryLog[]>(`/mail/logs/?${p.toString()}`)).data;
    },
    enabled: subView === 'logs',
  });

  const { data: suppressions = [], isFetching: supLoading } = useQuery({
    queryKey: ['panel-mail-suppressions'],
    queryFn: async () => (await panelApi.get<MailSuppression[]>('/mail/suppressions/')).data,
    enabled: subView === 'suppressions',
  });

  const retryMutation = useMutation({
    mutationFn: async (logId: number) => (await panelApi.post(`/mail/logs/${logId}/retry/`)).data,
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['panel-mail-logs'] });
      onNotify(res.sent ? `Retry accepted by SMTP: ${res.smtp_response}` : `Error: Retry failed (${res.error})`);
    },
    onError: (err) => onNotify(formatErr(err, 'Retry dispatch')),
  });

  const processQueueMutation = useMutation({
    mutationFn: async () => (await panelApi.post('/mail/logs/process-queue/')).data,
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['panel-mail-logs'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-dashboard'] });
      onNotify(`Queue run complete: ${res.scheduled_dispatched} scheduled sent, ${res.retries_attempted} retried.`);
    },
    onError: (err) => onNotify(formatErr(err, 'Process queue')),
  });

  const addSuppressionMutation = useMutation({
    mutationFn: async () =>
      (
        await panelApi.post('/mail/suppressions/', {
          email: newSuppressEmail.trim().toLowerCase(),
          reason: newSuppressReason,
          is_active: true,
        })
      ).data,
    onSuccess: () => {
      setNewSuppressEmail('');
      qc.invalidateQueries({ queryKey: ['panel-mail-suppressions'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-dashboard'] });
      onNotify('Address added to suppression list.');
    },
    onError: (err) => onNotify(formatErr(err, 'Add suppression')),
  });

  const toggleSuppression = useMutation({
    mutationFn: async (item: MailSuppression) =>
      (await panelApi.patch(`/mail/suppressions/${item.id}/`, { is_active: !item.is_active })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['panel-mail-suppressions'] });
      onNotify('Suppression state updated.');
    },
    onError: (err) => onNotify(formatErr(err, 'Update suppression')),
  });

  const deleteSuppression = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/mail/suppressions/${id}/`),
    onSuccess: () => {
      setConfirmDeleteSupp(null);
      qc.invalidateQueries({ queryKey: ['panel-mail-suppressions'] });
      onNotify('Suppression rule removed.');
    },
    onError: (err) => {
      setConfirmDeleteSupp(null);
      onNotify(formatErr(err, 'Delete suppression'));
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setSubView('logs')}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              subView === 'logs' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Delivery &amp; SMTP Audit Logs
          </button>
          <button
            type="button"
            onClick={() => setSubView('suppressions')}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              subView === 'suppressions' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Bounce &amp; Suppression List
          </button>
        </div>

        {can('mail.send') && (
          <PanelButton
            type="button"
            variant="secondary"
            size="sm"
            loading={processQueueMutation.isPending}
            onClick={() => processQueueMutation.mutate()}
          >
            <Play className="w-3.5 h-3.5" /> Process Due / Retry Queue
          </PanelButton>
        )}
      </div>

      {subView === 'logs' ? (
        <PanelCard className="overflow-hidden">
          <div className="p-3 border-b border-slate-100 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by sender, recipient, subject..."
                className="w-full h-9 pl-8 pr-3 rounded-md border border-slate-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#0062E3]/20 focus:border-[#0062E3]"
              />
            </div>
            <div className="w-44">
              <KDRSelect value={directionFilter} onChange={(e) => setDirectionFilter(e.target.value)}>
                <option value="">All Directions</option>
                <option value="outbound">Outbound</option>
                <option value="inbound">Inbound</option>
                <option value="automation">Automation (Enquiry)</option>
                <option value="bounce">Bounce DSN</option>
              </KDRSelect>
            </div>
            <div className="w-44">
              <KDRSelect value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All Statuses</option>
                <option value="accepted_by_smtp">Accepted by SMTP</option>
                <option value="delivered">Delivered</option>
                <option value="received">Received</option>
                <option value="deferred">Deferred</option>
                <option value="bounced">Bounced</option>
                <option value="failed">Failed</option>
                <option value="suppressed">Suppressed</option>
              </KDRSelect>
            </div>
            <PanelButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => refetchLogs()}
              aria-label="Refresh delivery logs"
              title="Refresh logs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${logsLoading ? 'animate-spin' : ''}`} />
            </PanelButton>
          </div>

          {logs.length === 0 ? (
            <EmptyState
              icon={<Activity className="w-5 h-5" />}
              title="No delivery logs match"
              description="Adjust your filters or wait for outbound/inbound SMTP events."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-2.5">Timestamp</th>
                    <th className="px-4 py-2.5">Direction</th>
                    <th className="px-4 py-2.5">From &rarr; To</th>
                    <th className="px-4 py-2.5">Subject</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">SMTP Diagnostic</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-2.5 whitespace-nowrap text-[11px] text-slate-500">
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 capitalize text-slate-700">{log.direction}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px]">
                        <div className="text-slate-500">{log.sender_email}</div>
                        <div className="text-slate-900 font-medium">&rarr; {log.recipient_email}</div>
                      </td>
                      <td className="px-4 py-2.5 max-w-[220px] truncate text-slate-800">{log.subject}</td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={log.status} />
                      </td>
                      <td className="px-4 py-2.5 max-w-xs truncate text-[11px] text-slate-600">
                        {log.error_message || log.smtp_response || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {can('mail.send') && log.message && (log.status === 'failed' || log.status === 'deferred') && (
                          <PanelButton
                            type="button"
                            variant="secondary"
                            size="xs"
                            loading={retryMutation.isPending}
                            onClick={() => retryMutation.mutate(log.id)}
                          >
                            Retry
                          </PanelButton>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </PanelCard>
      ) : (
        <PanelCard className="p-5 space-y-4">
          {can('mail.manage') && (
            <div className="flex flex-wrap items-center gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="flex-1 min-w-[220px]">
                <KDRInput
                  type="email"
                  placeholder="address@domain.com"
                  value={newSuppressEmail}
                  onChange={(e) => setNewSuppressEmail(e.target.value)}
                />
              </div>
              <div className="w-44">
                <KDRSelect
                  value={newSuppressReason}
                  onChange={(e) => setNewSuppressReason(e.target.value as MailSuppression['reason'])}
                >
                  <option value="manual_block">Manual Block</option>
                  <option value="hard_bounce">Hard Bounce</option>
                  <option value="unsubscribe">Unsubscribe</option>
                  <option value="complaint">Complaint</option>
                </KDRSelect>
              </div>
              <PanelButton
                type="button"
                size="sm"
                loading={addSuppressionMutation.isPending}
                disabled={!newSuppressEmail.trim()}
                onClick={() => addSuppressionMutation.mutate()}
              >
                <Plus className="w-3.5 h-3.5" /> Suppress Address
              </PanelButton>
            </div>
          )}

          {supLoading ? (
            <div className="text-xs text-slate-500">Loading suppression list...</div>
          ) : suppressions.length === 0 ? (
            <EmptyState
              icon={<ShieldBan className="w-5 h-5" />}
              title="Suppression list is empty"
              description="Hard bounces and complaints are recorded here automatically."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-2.5">Email</th>
                    <th className="px-4 py-2.5">Reason</th>
                    <th className="px-4 py-2.5">Bounces</th>
                    <th className="px-4 py-2.5">State</th>
                    <th className="px-4 py-2.5">Diagnostic</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {suppressions.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-2.5 font-mono font-medium text-slate-900">{s.email}</td>
                      <td className="px-4 py-2.5 text-slate-700">{s.reason}</td>
                      <td className="px-4 py-2.5 tabular-nums">{s.bounce_count}</td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={s.is_active ? 'blocked' : 'lifted'} />
                      </td>
                      <td className="px-4 py-2.5 max-w-xs truncate text-slate-500">{s.diagnostic_code || '—'}</td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {can('mail.manage') && (
                            <PanelButton
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={() => toggleSuppression.mutate(s)}
                              className="text-[#0062E3]"
                            >
                              {s.is_active ? 'Lift Block' : 'Re-block'}
                            </PanelButton>
                          )}
                          {can('mail.admin') && (
                            <PanelButton
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={() => setConfirmDeleteSupp(s)}
                              aria-label={`Remove ${s.email} from suppression list`}
                              className="text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </PanelButton>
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
      )}

      <KDRConfirmDialog
        isOpen={Boolean(confirmDeleteSupp)}
        title="Remove Suppression Entry"
        message={`Delete "${confirmDeleteSupp?.email}" from the suppression list?`}
        confirmLabel="Remove"
        danger
        loading={deleteSuppression.isPending}
        onCancel={() => setConfirmDeleteSupp(null)}
        onConfirm={() => {
          if (confirmDeleteSupp) deleteSuppression.mutate(confirmDeleteSupp.id);
        }}
      />
    </div>
  );
};

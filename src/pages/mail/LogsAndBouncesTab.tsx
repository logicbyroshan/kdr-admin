import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Play, Plus, RefreshCw, Search, ShieldBan, Trash2 } from 'lucide-react';
import { panelApi } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { PanelButton, PanelCard } from '../../components/ui/Primitives';
import type { MailDeliveryLog, MailSuppression } from './types';

interface LogsAndBouncesTabProps {
  onNotify: (msg: string) => void;
}

const STATUS_STYLE: Record<string, string> = {
  delivered: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  accepted_by_smtp: 'bg-blue-50 text-[#0062E3] border-blue-200',
  received: 'bg-teal-50 text-teal-700 border-teal-200',
  queued: 'bg-slate-100 text-slate-700 border-slate-200',
  sending: 'bg-slate-100 text-slate-700 border-slate-200',
  deferred: 'bg-amber-50 text-amber-800 border-amber-200',
  bounced: 'bg-rose-50 text-rose-700 border-rose-200',
  failed: 'bg-rose-50 text-rose-700 border-rose-200',
  suppressed: 'bg-purple-50 text-purple-700 border-purple-200',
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
      onNotify(res.sent ? `Retry accepted by SMTP: ${res.smtp_response}` : `Retry error: ${res.error}`);
    },
  });

  const processQueueMutation = useMutation({
    mutationFn: async () => (await panelApi.post('/mail/logs/process-queue/')).data,
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['panel-mail-logs'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-dashboard'] });
      onNotify(`Queue run complete: ${res.scheduled_dispatched} scheduled sent, ${res.retries_attempted} retried.`);
    },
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
  });

  const toggleSuppression = useMutation({
    mutationFn: async (item: MailSuppression) =>
      (await panelApi.patch(`/mail/suppressions/${item.id}/`, { is_active: !item.is_active })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['panel-mail-suppressions'] }),
  });

  const deleteSuppression = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/mail/suppressions/${id}/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['panel-mail-suppressions'] }),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setSubView('logs')}
            className={`px-3 py-1.5 rounded-md font-medium ${
              subView === 'logs' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Delivery &amp; SMTP Audit Logs
          </button>
          <button
            type="button"
            onClick={() => setSubView('suppressions')}
            className={`px-3 py-1.5 rounded-md font-medium ${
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
            onClick={() => processQueueMutation.mutate()}
            disabled={processQueueMutation.isPending}
          >
            <Play className="w-3.5 h-3.5" />
            <span>Process Due / Retry Queue</span>
          </PanelButton>
        )}
      </div>

      {subView === 'logs' ? (
        <PanelCard className="overflow-hidden">
          <div className="p-3 border-b border-slate-100 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by sender, recipient, subject..."
                className="w-full pl-8 pr-3 py-1.5 rounded border border-slate-200 text-xs"
              />
            </div>
            <select
              value={directionFilter}
              onChange={(e) => setDirectionFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded border border-slate-200 text-xs bg-white"
            >
              <option value="">All Directions</option>
              <option value="outbound">Outbound</option>
              <option value="inbound">Inbound</option>
              <option value="automation">Automation (Enquiry)</option>
              <option value="bounce">Bounce DSN</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded border border-slate-200 text-xs bg-white"
            >
              <option value="">All Statuses</option>
              <option value="accepted_by_smtp">Accepted by SMTP</option>
              <option value="delivered">Delivered</option>
              <option value="received">Received</option>
              <option value="deferred">Deferred</option>
              <option value="bounced">Bounced</option>
              <option value="failed">Failed</option>
              <option value="suppressed">Suppressed</option>
            </select>
            <button
              type="button"
              onClick={() => refetchLogs()}
              className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${logsLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-3.5 py-2.5">Timestamp</th>
                  <th className="px-3.5 py-2.5">Direction</th>
                  <th className="px-3.5 py-2.5">From &rarr; To</th>
                  <th className="px-3.5 py-2.5">Subject</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5">SMTP Response / Diagnostic</th>
                  <th className="px-3.5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No delivery logs match the current filter.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-[11px] text-slate-500">
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                      <td className="px-3.5 py-2.5 capitalize text-[11px] text-slate-700">{log.direction}</td>
                      <td className="px-3.5 py-2.5 font-mono text-[11px]">
                        <div className="text-slate-500">{log.sender_email}</div>
                        <div className="text-slate-900 font-medium">&rarr; {log.recipient_email}</div>
                      </td>
                      <td className="px-3.5 py-2.5 max-w-[200px] truncate text-slate-800">{log.subject}</td>
                      <td className="px-3.5 py-2.5">
                        <span
                          className={`inline-block px-2 py-0.5 rounded border text-[10px] font-mono uppercase ${
                            STATUS_STYLE[log.status] || 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 max-w-xs truncate text-[11px] text-slate-600">
                        {log.error_message || log.smtp_response || '-'}
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        {can('mail.send') && log.message && (log.status === 'failed' || log.status === 'deferred') && (
                          <button
                            type="button"
                            onClick={() => retryMutation.mutate(log.id)}
                            className="px-2 py-1 rounded bg-blue-50 text-[#0062E3] hover:bg-blue-100 text-[11px] font-medium"
                          >
                            Retry
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </PanelCard>
      ) : (
        <PanelCard className="p-4 space-y-4">
          {can('mail.manage') && (
            <div className="flex flex-wrap items-center gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <input
                type="email"
                placeholder="address@domain.com"
                value={newSuppressEmail}
                onChange={(e) => setNewSuppressEmail(e.target.value)}
                className="flex-1 min-w-[200px] px-3 py-1.5 rounded border border-slate-200 bg-white"
              />
              <select
                value={newSuppressReason}
                onChange={(e) => setNewSuppressReason(e.target.value as MailSuppression['reason'])}
                className="px-2.5 py-1.5 rounded border border-slate-200 bg-white"
              >
                <option value="manual_block">Manual Block</option>
                <option value="hard_bounce">Hard Bounce</option>
                <option value="unsubscribe">Unsubscribe</option>
                <option value="complaint">Complaint</option>
              </select>
              <PanelButton
                type="button"
                size="sm"
                disabled={!newSuppressEmail.trim() || addSuppressionMutation.isPending}
                onClick={() => addSuppressionMutation.mutate()}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Suppress Address</span>
              </PanelButton>
            </div>
          )}

          {supLoading ? (
            <div className="text-xs text-slate-500">Loading suppression list...</div>
          ) : suppressions.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 space-y-1">
              <ShieldBan className="w-7 h-7 text-slate-300 mx-auto" />
              <p>Suppression list is empty. Hard bounces and complaints are recorded here automatically.</p>
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-3.5 py-2">Email</th>
                  <th className="px-3.5 py-2">Reason</th>
                  <th className="px-3.5 py-2">Bounces</th>
                  <th className="px-3.5 py-2">State</th>
                  <th className="px-3.5 py-2">Diagnostic</th>
                  <th className="px-3.5 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {suppressions.map((s) => (
                  <tr key={s.id}>
                    <td className="px-3.5 py-2 font-mono font-medium text-slate-900">{s.email}</td>
                    <td className="px-3.5 py-2">{s.reason}</td>
                    <td className="px-3.5 py-2">{s.bounce_count}</td>
                    <td className="px-3.5 py-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          s.is_active ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {s.is_active ? 'Blocked' : 'Lifted'}
                      </span>
                    </td>
                    <td className="px-3.5 py-2 max-w-xs truncate text-slate-500">{s.diagnostic_code || '-'}</td>
                    <td className="px-3.5 py-2 text-right space-x-2">
                      {can('mail.manage') && (
                        <button
                          type="button"
                          onClick={() => toggleSuppression.mutate(s)}
                          className="text-[11px] text-[#0062E3] hover:underline"
                        >
                          {s.is_active ? 'Lift Block' : 'Re-block'}
                        </button>
                      )}
                      {can('mail.admin') && (
                        <button
                          type="button"
                          onClick={() => deleteSuppression.mutate(s.id)}
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </PanelCard>
      )}
    </div>
  );
};

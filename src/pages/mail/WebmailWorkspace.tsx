import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertOctagon,
  Archive,
  ArrowLeft,
  Bookmark,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Eye,
  FileEdit,
  Forward,
  Inbox,
  Layers,
  Mail,
  MailCheck,
  MailOpen,
  PanelLeftClose,
  PanelLeftOpen,
  Paperclip,
  PenSquare,
  Plus,
  Printer,
  RefreshCw,
  Reply,
  ReplyAll,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { panelApi } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { KDRDateTimePicker } from '../../components/ui/CalendarSystem';
import { KDRConfirmDialog } from '../../components/ui/FormControls';
import { PanelButton, PanelCard } from '../../components/ui/Primitives';
import type { ComposeInitialState } from './ComposeModal';
import type {
  MailAttachment,
  MailDashboardData,
  MailFolder,
  MailMessageDetail,
  MailboxAccount,
  PaginatedMailMessages,
} from './types';

interface WebmailWorkspaceProps {
  mailboxes: MailboxAccount[];
  dashboard?: MailDashboardData;
  onOpenCompose: (initial?: ComposeInitialState) => void;
  onOpenMailboxAdmin?: () => void;
  onNotify: (msg: string) => void;
}

const SYSTEM_FOLDERS = [
  { key: 'all_inboxes', label: 'All Inboxes', icon: Layers, countKey: 'all_inboxes_unread' as const },
  { key: 'inbox', label: 'Inbox', icon: Inbox, countKey: 'inbox_unread' as const },
  { key: 'assigned_to_me', label: 'Assigned to Me', icon: MailCheck, countKey: undefined },
  { key: 'starred', label: 'Starred', icon: Star, countKey: 'starred' as const },
  { key: 'snoozed', label: 'Snoozed', icon: Clock, countKey: 'snoozed' as const },
  { key: 'sent', label: 'Sent', icon: Send, countKey: 'sent' as const },
  { key: 'drafts', label: 'Drafts', icon: FileEdit, countKey: 'drafts' as const },
  { key: 'important', label: 'Important', icon: Bookmark, countKey: 'important' as const },
  { key: 'archive', label: 'Archive', icon: Archive, countKey: 'archive' as const },
  { key: 'spam', label: 'Spam', icon: AlertOctagon, countKey: 'spam' as const },
  { key: 'trash', label: 'Trash', icon: Trash2, countKey: 'trash' as const },
];

function stripExternalImagesFromHtml(html: string): { sanitized: string; hadExternalImages: boolean } {
  let hadExternalImages = false;
  const sanitized = html.replace(
    /(<img\b[^>]*?\ssrc\s*=\s*)(["'])(https?:\/\/[^"']+)\2/gi,
    (_full, prefix, q) => {
      hadExternalImages = true;
      return `${prefix}${q}data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==${q}`;
    }
  );
  return { sanitized, hadExternalImages };
}

export const WebmailWorkspace: React.FC<WebmailWorkspaceProps> = ({
  mailboxes,
  dashboard,
  onOpenCompose,
  onOpenMailboxAdmin,
  onNotify,
}) => {
  const { can } = useAuth();
  const qc = useQueryClient();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [selectedMailboxId, setSelectedMailboxId] = useState<string>('all');
  const [activeFolder, setActiveFolder] = useState<string>('all_inboxes');
  const [activeCustomFolderId, setActiveCustomFolderId] = useState<number | null>(null);

  // Search & advanced filter builder state
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchBuilder, setShowSearchBuilder] = useState(false);
  const [advFrom, setAdvFrom] = useState('');
  const [advTo, setAdvTo] = useState('');
  const [advSubject, setAdvSubject] = useState('');
  const [advWords, setAdvWords] = useState('');
  const [advAfter, setAdvAfter] = useState('');
  const [advBefore, setAdvBefore] = useState('');
  const [advMailbox, setAdvMailbox] = useState('');
  const [advHasAttachment, setAdvHasAttachment] = useState(false);
  const [advUnreadOnly, setAdvUnreadOnly] = useState(false);

  const [filterMode, setFilterMode] = useState<'all' | 'unread' | 'starred' | 'attachments'>('all');
  const [page, setPage] = useState<number>(1);
  const pageSize = 50;

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [activeMessageId, setActiveMessageId] = useState<number | null>(null);
  const [allowImagesForMsgId, setAllowImagesForMsgId] = useState<number | null>(null);
  const [showRawHeaders, setShowRawHeaders] = useState(false);
  const [viewPlainFallback, setViewPlainFallback] = useState(false);
  const [copiedAddr, setCopiedAddr] = useState(false);

  // Snooze popover
  const [showSnoozeMenu, setShowSnoozeMenu] = useState(false);
  const [customSnoozeDate, setCustomSnoozeDate] = useState<string | null>(null);

  // Attachment preview modal
  const [previewAttachment, setPreviewAttachment] = useState<MailAttachment | null>(null);

  // Custom folder & collaboration state
  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFolderInput, setShowNewFolderInput] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [confirmPermanentDeleteIds, setConfirmPermanentDeleteIds] = useState<number[] | null>(null);

  const { data: teamUsers = [] } = useQuery({
    queryKey: ['panel-mail-team-users'],
    enabled: can('users.manage'),
    queryFn: async () => (await panelApi.get<Array<{ id: number; username: string }>>('/users/')).data,
  });

  const updateWorkflowMutation = useMutation({
    mutationFn: async (patch: Record<string, unknown>) =>
      (await panelApi.patch(`/mail/messages/${activeMessageId}/workflow/`, patch)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['panel-mail-message-detail', activeMessageId] });
      qc.invalidateQueries({ queryKey: ['panel-mail-messages'] });
      onNotify('Conversation workflow updated.');
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      onNotify(`Error updating workflow: ${JSON.stringify(e.response?.data || e.message)}`);
    },
  });

  const addNoteMutation = useMutation({
    mutationFn: async () =>
      (await panelApi.post(`/mail/messages/${activeMessageId}/add-note/`, { note: noteText.trim() })).data,
    onSuccess: () => {
      setNoteText('');
      qc.invalidateQueries({ queryKey: ['panel-mail-message-detail', activeMessageId] });
      onNotify('Internal note saved.');
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      onNotify(`Error adding note: ${JSON.stringify(e.response?.data || e.message)}`);
    },
  });

  const { data: customFolders = [] } = useQuery({
    queryKey: ['panel-mail-folders', selectedMailboxId],
    queryFn: async () => {
      const qs = selectedMailboxId !== 'all' ? `?mailbox=${selectedMailboxId}` : '';
      return (await panelApi.get<MailFolder[]>(`/mail/folders/${qs}`)).data;
    },
  });

  const {
    data: paginatedData,
    isFetching: listLoading,
    refetch: refetchMessages,
  } = useQuery({
    queryKey: [
      'panel-mail-messages',
      selectedMailboxId,
      activeFolder,
      activeCustomFolderId,
      searchQuery,
      filterMode,
      page,
    ],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set('paginate', 'true');
      params.set('page', String(page));
      params.set('page_size', String(pageSize));
      if (selectedMailboxId !== 'all') params.set('mailbox', selectedMailboxId);
      if (activeCustomFolderId) {
        params.set('custom_folder', String(activeCustomFolderId));
      } else {
        params.set('folder', activeFolder);
      }
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (filterMode === 'unread') params.set('is_read', 'false');
      if (filterMode === 'starred') params.set('is_starred', 'true');
      if (filterMode === 'attachments') params.set('has_attachments', 'true');
      return (await panelApi.get<PaginatedMailMessages>(`/mail/messages/?${params.toString()}`)).data;
    },
  });

  const messages = paginatedData?.results || [];
  const totalCount = paginatedData?.count ?? messages.length;
  const totalPages = paginatedData?.total_pages ?? 1;

  const { data: activeMessage, isLoading: detailLoading } = useQuery({
    queryKey: ['panel-mail-message-detail', activeMessageId],
    queryFn: async () => {
      const res = await panelApi.get<MailMessageDetail>(`/mail/messages/${activeMessageId}/`);
      qc.invalidateQueries({ queryKey: ['panel-mail-messages'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-dashboard'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-mailboxes'] });
      return res.data;
    },
    enabled: Boolean(activeMessageId),
  });

  const bulkAction = useMutation({
    mutationFn: async ({
      ids,
      action,
      snoozedUntil,
    }: {
      ids: number[];
      action: string;
      snoozedUntil?: string;
    }) =>
      (
        await panelApi.post('/mail/messages/bulk-action/', {
          ids,
          action,
          ...(snoozedUntil ? { snoozed_until: snoozedUntil } : {}),
        })
      ).data,
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['panel-mail-messages'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-dashboard'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-mailboxes'] });
      if (activeMessageId && vars.ids.includes(activeMessageId)) {
        if (
          vars.action.startsWith('move_') ||
          vars.action === 'delete_forever' ||
          vars.action === 'snooze'
        ) {
          setActiveMessageId(null);
        } else {
          qc.invalidateQueries({ queryKey: ['panel-mail-message-detail', activeMessageId] });
        }
      }
      setSelectedIds([]);
      setShowSnoozeMenu(false);
      if (vars.action === 'snooze') {
        onNotify('Conversation snoozed.');
      } else if (vars.action === 'move_archive') {
        onNotify('Archived.');
      } else if (vars.action === 'move_spam') {
        onNotify('Reported as spam.');
      } else if (vars.action === 'move_trash') {
        onNotify('Moved to Trash.');
      } else if (vars.action === 'delete_forever') {
        onNotify('Permanently deleted.');
      }
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: { detail?: string } }; message?: string };
      onNotify(`Action failed: ${e.response?.data?.detail || e.message}`);
    },
  });

  const syncImapMutation = useMutation({
    mutationFn: async (mbId: number | 'all') => {
      if (mbId === 'all') {
        return (await panelApi.post('/mail/mailboxes/sync-all/')).data;
      }
      return (await panelApi.post(`/mail/mailboxes/${mbId}/sync-imap/`)).data;
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['panel-mail-messages'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-dashboard'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-mailboxes'] });
      if (res.mailboxes_checked !== undefined) {
        onNotify(
          `Unified IMAP Sync checked ${res.mailboxes_checked} mailbox(es): ${res.total_synced} new message(s).`
        );
      } else {
        onNotify(res.ok ? `IMAP Sync complete: ${res.synced} new message(s).` : `IMAP Sync issue: ${res.error}`);
      }
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: { error?: string } }; message?: string };
      onNotify(`IMAP Sync failed: ${e.response?.data?.error || e.message}`);
    },
  });

  const createFolderMutation = useMutation({
    mutationFn: async () =>
      (
        await panelApi.post('/mail/folders/', {
          mailbox: selectedMailboxId === 'all' ? mailboxes[0]?.id : Number(selectedMailboxId),
          name: newFolderName.trim(),
        })
      ).data,
    onSuccess: () => {
      setNewFolderName('');
      setShowNewFolderInput(false);
      qc.invalidateQueries({ queryKey: ['panel-mail-folders'] });
      onNotify('Custom folder created.');
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown }; message?: string };
      onNotify(`Error creating folder: ${JSON.stringify(e.response?.data || e.message)}`);
    },
  });

  const currentMailbox = useMemo(
    () => (selectedMailboxId === 'all' ? undefined : mailboxes.find((m) => String(m.id) === selectedMailboxId)),
    [mailboxes, selectedMailboxId]
  );

  const activeMessageIndex = useMemo(
    () => messages.findIndex((m) => m.id === activeMessageId),
    [messages, activeMessageId]
  );

  const hasPrevMessage = activeMessageIndex > 0;
  const hasNextMessage = activeMessageIndex >= 0 && activeMessageIndex < messages.length - 1;

  const applyAdvancedSearchBuilder = () => {
    const tokens: string[] = [];
    if (advFrom.trim()) tokens.push(`from:${advFrom.trim()}`);
    if (advTo.trim()) tokens.push(`to:${advTo.trim()}`);
    if (advSubject.trim()) {
      const s = advSubject.trim();
      tokens.push(s.includes(' ') ? `subject:"${s}"` : `subject:${s}`);
    }
    if (advMailbox.trim()) tokens.push(`mailbox:${advMailbox.trim()}`);
    if (advAfter.trim()) tokens.push(`after:${advAfter.trim()}`);
    if (advBefore.trim()) tokens.push(`before:${advBefore.trim()}`);
    if (advHasAttachment) tokens.push('has:attachment');
    if (advUnreadOnly) tokens.push('is:unread');
    if (advWords.trim()) tokens.push(advWords.trim());
    setSearchQuery(tokens.join(' '));
    setPage(1);
    setShowSearchBuilder(false);
  };

  const clearAdvancedSearchBuilder = () => {
    setAdvFrom('');
    setAdvTo('');
    setAdvSubject('');
    setAdvWords('');
    setAdvAfter('');
    setAdvBefore('');
    setAdvMailbox('');
    setAdvHasAttachment(false);
    setAdvUnreadOnly(false);
    setSearchQuery('');
    setPage(1);
    setShowSearchBuilder(false);
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectAllVisible = () => {
    if (selectedIds.length === messages.length && messages.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(messages.map((m) => m.id));
    }
  };

  const handleReply = (msg: MailMessageDetail, replyAll = false) => {
    const recipientEmails = [msg.from_email];
    const ccList = replyAll
      ? [
          ...(msg.to_recipients || []).map((r) => r.email).filter((e) => e !== msg.mailbox_email),
          ...(msg.cc_recipients || []).map((r) => r.email).filter((e) => e !== msg.mailbox_email),
        ]
      : [];
    const quoted = `\n\n--- On ${new Date(msg.received_at || msg.created_at).toLocaleString()}, ${msg.from_name || msg.from_email} wrote ---\n${msg.body_text}`;
    // Automatically set From to the mailbox that received the message
    onOpenCompose({
      mailboxId: msg.mailbox,
      lockedFromReply: true,
      to: Array.from(new Set(recipientEmails)).join(', '),
      cc: Array.from(new Set(ccList)).join(', '),
      subject: msg.subject.toLowerCase().startsWith('re:') ? msg.subject : `Re: ${msg.subject}`,
      bodyText: quoted,
      inReplyTo: msg.message_id,
      referencesHeader: `${msg.references_header || ''} ${msg.message_id}`.trim(),
    });
  };

  const handleForward = (msg: MailMessageDetail) => {
    const fwdText = `\n\n---------- Forwarded message ---------\nFrom: ${msg.from_name || msg.from_email} <${msg.from_email}>\nDate: ${new Date(msg.received_at || msg.created_at).toLocaleString()}\nSubject: ${msg.subject}\nTo: ${(msg.to_recipients || []).map((r) => r.email).join(', ')}\n\n${msg.body_text}`;
    onOpenCompose({
      mailboxId: msg.mailbox,
      to: '',
      subject: msg.subject.toLowerCase().startsWith('fwd:') ? msg.subject : `Fwd: ${msg.subject}`,
      bodyText: fwdText,
    });
  };

  const copySenderAddress = (addr: string) => {
    navigator.clipboard?.writeText(addr);
    setCopiedAddr(true);
    setTimeout(() => setCopiedAddr(false), 1800);
  };

  const handleSnoozePreset = (ids: number[], hoursFromNow: number) => {
    const dt = new Date(Date.now() + hoursFromNow * 3600 * 1000).toISOString();
    bulkAction.mutate({ ids, action: 'snooze', snoozedUntil: dt });
  };

  const renderHtmlDoc = useMemo(() => {
    if (!activeMessage || !activeMessage.body_html) return { srcDoc: '', hadExternalImages: false };
    const allowImages = allowImagesForMsgId === activeMessage.id;
    const processed = allowImages
      ? { sanitized: activeMessage.body_html, hadExternalImages: false }
      : stripExternalImagesFromHtml(activeMessage.body_html);

    const srcDoc = `<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:13px;line-height:1.6;color:#1e293b;margin:0;padding:6px;word-break:break-word;}img{max-width:100%;height:auto;}a{color:#0062E3;}blockquote{border-left:3px solid #cbd5e1;padding-left:10px;color:#475569;margin-left:0;}table{border-collapse:collapse;}td,th{border:1px solid #cbd5e1;padding:4px 8px;}</style></head><body>${processed.sanitized}</body></html>`;
    return { srcDoc, hadExternalImages: processed.hadExternalImages };
  }, [activeMessage, allowImagesForMsgId]);

  const totalUnreadAll = useMemo(
    () => mailboxes.reduce((acc, m) => acc + (m.unread_count || 0), 0),
    [mailboxes]
  );

  const rangeStart = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(totalCount, page * pageSize);

  return (
    <div className="space-y-3">
      {/* TOP GMAIL-STYLE SEARCH & ACCOUNT SWITCHER BAR */}
      <PanelCard className="p-2.5 bg-white flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50"
            title={sidebarCollapsed ? 'Expand Mail Sidebar' : 'Collapse Mail Sidebar'}
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
          <div className="flex items-center gap-2 pr-2">
            <div className="w-7 h-7 rounded-lg bg-[#0062E3] text-white flex items-center justify-center font-bold text-xs shadow-sm">
              M
            </div>
            <div className="hidden sm:block">
              <span className="text-xs font-bold text-slate-900 block leading-tight">KDR Mail</span>
              <span className="text-[10px] font-mono text-slate-400 block leading-tight">
                {currentMailbox ? currentMailbox.email : `Unified (${mailboxes.length} accounts)`}
              </span>
            </div>
          </div>
        </div>

        {/* Center Gmail Search Bar + Advanced Filter Popover */}
        <div className="relative flex-1 max-w-2xl min-w-[240px]">
          <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50/90 focus-within:bg-white focus-within:border-[#0062E3] focus-within:ring-2 focus-within:ring-blue-100 transition-all">
            <Search className="w-3.5 h-3.5 text-slate-400 ml-3 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search mail (e.g. from:sender subject:quote has:attachment is:unread)"
              className="w-full px-2.5 py-1.5 text-xs bg-transparent focus:outline-none text-slate-800"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setPage(1);
                }}
                className="p-1 text-slate-400 hover:text-slate-700"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSearchBuilder((v) => !v)}
              className={`p-1.5 mr-1 rounded text-slate-500 hover:text-[#0062E3] hover:bg-blue-50 ${
                showSearchBuilder ? 'text-[#0062E3] bg-blue-50' : ''
              }`}
              title="Advanced search filters"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>

          {showSearchBuilder && (
            <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl p-4 z-30 space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="font-semibold text-slate-900">Gmail Search Filter Builder</span>
                <button
                  type="button"
                  onClick={() => setShowSearchBuilder(false)}
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-0.5">From</label>
                  <input
                    type="text"
                    value={advFrom}
                    onChange={(e) => setAdvFrom(e.target.value)}
                    placeholder="client@company.com"
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-0.5">To</label>
                  <input
                    type="text"
                    value={advTo}
                    onChange={(e) => setAdvTo(e.target.value)}
                    placeholder="sales@kdrsoftwares.in"
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-0.5">Subject</label>
                  <input
                    type="text"
                    value={advSubject}
                    onChange={(e) => setAdvSubject(e.target.value)}
                    placeholder="Invoice or Proposal"
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-0.5">Mailbox</label>
                  <select
                    value={advMailbox}
                    onChange={(e) => setAdvMailbox(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                  >
                    <option value="">Any Accessible Mailbox</option>
                    {mailboxes.map((m) => (
                      <option key={m.id} value={m.email}>
                        {m.email}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-0.5">Date After</label>
                  <input
                    type="date"
                    value={advAfter}
                    onChange={(e) => setAdvAfter(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-0.5">Date Before</label>
                  <input
                    type="date"
                    value={advBefore}
                    onChange={(e) => setAdvBefore(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-slate-400 mb-0.5">Has the words</label>
                <input
                  type="text"
                  value={advWords}
                  onChange={(e) => setAdvWords(e.target.value)}
                  placeholder="Keywords in body or snippet..."
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-4">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={advHasAttachment}
                      onChange={(e) => setAdvHasAttachment(e.target.checked)}
                    />
                    <span>Has attachment</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={advUnreadOnly}
                      onChange={(e) => setAdvUnreadOnly(e.target.checked)}
                    />
                    <span>Unread only</span>
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <PanelButton type="button" variant="secondary" size="sm" onClick={clearAdvancedSearchBuilder}>
                    Reset
                  </PanelButton>
                  <PanelButton type="button" size="sm" onClick={applyAdvancedSearchBuilder}>
                    Search Mail
                  </PanelButton>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Controls: Account Switcher, Sync Status & Settings */}
        <div className="flex items-center gap-2">
          <select
            value={selectedMailboxId}
            onChange={(e) => {
              const val = e.target.value;
              setSelectedMailboxId(val);
              if (val === 'all' && activeFolder === 'inbox') {
                setActiveFolder('all_inboxes');
              } else if (val !== 'all' && activeFolder === 'all_inboxes') {
                setActiveFolder('inbox');
              }
              setActiveMessageId(null);
              setPage(1);
            }}
            aria-label="Active mailbox account switcher"
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-slate-50 font-medium text-slate-800 focus:border-[#0062E3] focus:outline-none"
          >
            <option value="all">
              All Mailboxes ({mailboxes.length}) {totalUnreadAll > 0 ? `• ${totalUnreadAll} unread` : ''}
            </option>
            {mailboxes.map((mb) => (
              <option key={mb.id} value={String(mb.id)}>
                {mb.email} ({mb.unread_count} unread)
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() =>
              syncImapMutation.mutate(currentMailbox ? currentMailbox.id : 'all')
            }
            disabled={syncImapMutation.isPending}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
            title={
              currentMailbox?.last_imap_sync_at
                ? `Last IMAP sync: ${new Date(currentMailbox.last_imap_sync_at).toLocaleTimeString()}`
                : 'Sync with Dovecot IMAP server (mail.kdrsoftwares.in:993)'
            }
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncImapMutation.isPending ? 'animate-spin text-[#0062E3]' : ''}`} />
            <span className="hidden md:inline">
              {syncImapMutation.isPending ? 'Syncing...' : 'Sync IMAP'}
            </span>
          </button>

          {onOpenMailboxAdmin && (
            <button
              type="button"
              onClick={onOpenMailboxAdmin}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-[#0062E3] hover:bg-blue-50"
              title="Mailbox Management & Passwords"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}
        </div>
      </PanelCard>

      {/* MAIN 2-PANE GMAIL WORKSPACE */}
      <div className="flex flex-col lg:flex-row gap-3 min-h-[calc(100vh-220px)]">
        {/* PANE 1: COLLAPSIBLE LEFT SIDEBAR (FOLDERS + MAILBOX ACCOUNTS) */}
        {!sidebarCollapsed && (
          <PanelCard className="w-full lg:w-56 xl:w-60 shrink-0 p-3 flex flex-col gap-3 bg-white">
            {can('mail.send') && (
              <PanelButton
                type="button"
                className="w-full justify-center py-2 shadow-sm"
                onClick={() =>
                  onOpenCompose({
                    mailboxId: currentMailbox?.id || mailboxes[0]?.id,
                  })
                }
              >
                <PenSquare className="w-4 h-4" />
                <span>Compose</span>
              </PanelButton>
            )}

            {/* System Folders */}
            <nav className="space-y-0.5" aria-label="Mail Folders">
              {SYSTEM_FOLDERS.map((f) => {
                const Icon = f.icon;
                const active = !activeCustomFolderId && activeFolder === f.key;
                const count =
                  f.key === 'all_inboxes'
                    ? (dashboard?.folder_counts?.all_inboxes_unread ?? totalUnreadAll)
                    : f.countKey
                    ? (dashboard?.folder_counts?.[f.countKey] ?? 0)
                    : 0;
                return (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => {
                      setActiveFolder(f.key);
                      if (f.key === 'all_inboxes') {
                        setSelectedMailboxId('all');
                      }
                      setActiveCustomFolderId(null);
                      setActiveMessageId(null);
                      setSelectedIds([]);
                      setPage(1);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      active
                        ? 'bg-blue-50 text-[#0062E3] font-semibold'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Icon className="w-3.5 h-3.5" />
                      <span>{f.label}</span>
                    </span>
                    {count > 0 && (
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${
                          f.key === 'inbox' || f.key === 'all_inboxes'
                            ? 'bg-[#0062E3] text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* MAILBOX ACCOUNTS SWITCHER IN LEFT SIDEBAR */}
            <div className="pt-2.5 border-t border-slate-100 space-y-1">
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-mono uppercase text-slate-400">Mailboxes</span>
                {onOpenMailboxAdmin && (
                  <button
                    type="button"
                    onClick={onOpenMailboxAdmin}
                    className="text-[10px] text-[#0062E3] hover:underline font-medium"
                  >
                    Manage
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedMailboxId('all');
                  setActiveFolder('all_inboxes');
                  setActiveCustomFolderId(null);
                  setActiveMessageId(null);
                  setPage(1);
                }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                  selectedMailboxId === 'all'
                    ? 'bg-slate-900 text-white font-semibold'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Unified Inbox</span>
                </span>
                {totalUnreadAll > 0 && (
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-semibold ${
                      selectedMailboxId === 'all' ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {totalUnreadAll}
                  </span>
                )}
              </button>

              {mailboxes.map((mb) => {
                const isSelected = selectedMailboxId === String(mb.id);
                return (
                  <button
                    key={mb.id}
                    type="button"
                    onClick={() => {
                      setSelectedMailboxId(String(mb.id));
                      if (activeFolder === 'all_inboxes') {
                        setActiveFolder('inbox');
                      }
                      setActiveCustomFolderId(null);
                      setActiveMessageId(null);
                      setPage(1);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                      isSelected
                        ? 'bg-blue-50 text-[#0062E3] font-semibold'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                    title={`${mb.display_name} <${mb.email}>`}
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          mb.is_active ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                      />
                      <span className="truncate font-mono text-[11px]">{mb.email}</span>
                    </span>
                    {mb.unread_count > 0 && (
                      <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-blue-100 text-[#0062E3] font-semibold shrink-0">
                        {mb.unread_count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Custom Labels / Folders */}
            <div className="pt-2.5 border-t border-slate-100 flex-1">
              <div className="flex items-center justify-between px-1 mb-1">
                <span className="text-[10px] font-mono uppercase text-slate-400">Custom Labels</span>
                {can('mail.manage') && mailboxes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowNewFolderInput((v) => !v)}
                    className="text-slate-400 hover:text-[#0062E3]"
                    title="Create Custom Folder"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {showNewFolderInput && (
                <div className="flex gap-1 mb-2">
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="Label name"
                    className="flex-1 min-w-0 px-2 py-1 text-xs border border-slate-200 rounded"
                  />
                  <button
                    type="button"
                    disabled={!newFolderName.trim()}
                    onClick={() => createFolderMutation.mutate()}
                    className="px-2 py-1 bg-[#0062E3] text-white rounded text-[11px]"
                  >
                    Add
                  </button>
                </div>
              )}
              {customFolders.map((cf) => (
                <button
                  key={cf.id}
                  type="button"
                  onClick={() => {
                    setActiveCustomFolderId(cf.id);
                    setActiveMessageId(null);
                    setSelectedIds([]);
                    setPage(1);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs transition-colors ${
                    activeCustomFolderId === cf.id
                      ? 'bg-blue-50 text-[#0062E3] font-semibold'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">{cf.name}</span>
                  {cf.message_count > 0 && <span className="text-[10px] text-slate-400">{cf.message_count}</span>}
                </button>
              ))}
            </div>

            {/* Active Mailbox Quota Footer */}
            {currentMailbox && (
              <div className="pt-2 border-t border-slate-100 space-y-1">
                <div className="flex items-center justify-between text-[10px] text-slate-500">
                  <span>Quota ({currentMailbox.local_part})</span>
                  <span>
                    {currentMailbox.used_mb} / {currentMailbox.quota_mb} MB
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-[#0062E3]"
                    style={{
                      width: `${Math.min(
                        100,
                        (currentMailbox.used_mb / Math.max(1, currentMailbox.quota_mb)) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </PanelCard>
        )}

        {/* PANE 2: FULL-WIDTH GMAIL CANVAS (LIST OR FULL CONVERSATION VIEW) */}
        <PanelCard className="flex-1 min-w-0 flex flex-col overflow-hidden bg-white">
          {!activeMessageId ? (
            <>
              {/* List Toolbar: Filter Chips, Select All, Pagination */}
              <div className="px-3.5 py-2.5 border-b border-slate-100 space-y-2 bg-slate-50/40">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={selectAllVisible}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 mr-1 font-medium"
                      title="Select all visible messages"
                    >
                      <CheckSquare className="w-3.5 h-3.5" />
                      <span>{selectedIds.length > 0 ? `${selectedIds.length} selected` : 'Select All'}</span>
                    </button>
                    {(['all', 'unread', 'starred', 'attachments'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setFilterMode(m);
                          setPage(1);
                        }}
                        className={`px-2.5 py-1 rounded-full capitalize font-medium transition-colors ${
                          filterMode === m
                            ? 'bg-slate-900 text-white'
                            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {m === 'attachments' ? 'Has Files' : m}
                      </button>
                    ))}
                  </div>

                  {/* Pagination indicator & Prev/Next */}
                  <div className="flex items-center gap-1 text-[11px] text-slate-500">
                    <span className="tabular-nums font-medium mr-1">
                      {rangeStart}–{rangeEnd} of {totalCount}
                    </span>
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="p-1.5 rounded-md hover:bg-slate-200/70 disabled:opacity-30"
                      title="Newer messages"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="p-1.5 rounded-md hover:bg-slate-200/70 disabled:opacity-30"
                      title="Older messages"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => refetchMessages()}
                      className="p-1.5 rounded-md hover:bg-slate-200/70 text-slate-600"
                      title="Refresh list"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${listLoading ? 'animate-spin text-[#0062E3]' : ''}`} />
                    </button>
                  </div>
                </div>

                {/* Bulk Action Bar */}
                {selectedIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => bulkAction.mutate({ ids: selectedIds, action: 'mark_read' })}
                      className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-slate-700"
                    >
                      Mark Read
                    </button>
                    <button
                      type="button"
                      onClick={() => bulkAction.mutate({ ids: selectedIds, action: 'mark_unread' })}
                      className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-slate-700"
                    >
                      Mark Unread
                    </button>
                    <button
                      type="button"
                      onClick={() => bulkAction.mutate({ ids: selectedIds, action: 'star' })}
                      className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-slate-700"
                    >
                      Star
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSnoozePreset(selectedIds, 4)}
                      className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-slate-700"
                    >
                      Snooze 4h
                    </button>
                    <button
                      type="button"
                      onClick={() => bulkAction.mutate({ ids: selectedIds, action: 'move_archive' })}
                      className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-slate-700"
                    >
                      Archive
                    </button>
                    {(can('mail.delete') || can('mail.manage')) && (
                      <>
                        <button
                          type="button"
                          onClick={() => bulkAction.mutate({ ids: selectedIds, action: 'move_spam' })}
                          className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-800"
                        >
                          Spam
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (activeFolder === 'trash') {
                              setConfirmPermanentDeleteIds(selectedIds);
                              return;
                            }
                            bulkAction.mutate({
                              ids: selectedIds,
                              action: 'move_trash',
                            });
                          }}
                          className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700"
                        >
                          {activeFolder === 'trash' ? 'Delete Forever' : 'Delete'}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Full-Width Scannable Gmail Row List */}
              <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                {messages.length === 0 ? (
                  <div className="py-16 px-6 text-center space-y-2.5">
                    <Inbox className="w-9 h-9 text-slate-300 mx-auto" />
                    <p className="text-sm font-medium text-slate-700">
                      No messages in{' '}
                      {activeCustomFolderId
                        ? 'label'
                        : activeFolder === 'all_inboxes'
                        ? 'All Inboxes'
                        : activeFolder}
                    </p>
                    <p className="text-xs text-slate-400 max-w-md mx-auto">
                      {searchQuery
                        ? 'No messages matched your search query. Try clearing filters.'
                        : 'Inbound and outbound emails synced from mail.kdrsoftwares.in appear here automatically.'}
                    </p>
                  </div>
                ) : (
                  messages.map((m) => {
                    const checked = selectedIds.includes(m.id);
                    const ts = m.received_at || m.sent_at || m.created_at;
                    return (
                      <div
                        key={m.id}
                        onClick={() => setActiveMessageId(m.id)}
                        className={`group px-3.5 py-2.5 cursor-pointer flex items-center gap-3 transition-colors ${
                          checked
                            ? 'bg-blue-50/70'
                            : !m.is_read
                            ? 'bg-white hover:bg-slate-50/90'
                            : 'bg-slate-50/35 hover:bg-slate-100/70'
                        }`}
                      >
                        {/* Left Controls: Checkbox + Star */}
                        <div
                          className="flex items-center gap-2.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelect(m.id)}
                            className="rounded border-slate-300 text-[#0062E3] focus:ring-[#0062E3]"
                            aria-label={`Select message ${m.subject}`}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              bulkAction.mutate({ ids: [m.id], action: m.is_starred ? 'unstar' : 'star' })
                            }
                            className={m.is_starred ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400'}
                            title={m.is_starred ? 'Starred' : 'Not starred'}
                          >
                            <Star className="w-4 h-4" fill={m.is_starred ? 'currentColor' : 'none'} />
                          </button>
                        </div>

                        {/* Sender / Recipient */}
                        <div className="w-36 sm:w-48 shrink-0 flex items-center gap-1.5 min-w-0">
                          {!m.is_read && <span className="w-1.5 h-1.5 rounded-full bg-[#0062E3] shrink-0" />}
                          <span
                            className={`text-xs truncate ${
                              !m.is_read ? 'font-bold text-slate-950' : 'font-medium text-slate-700'
                            }`}
                          >
                            {m.direction === 'outbound' || m.direction === 'draft'
                              ? `To: ${m.to_recipients?.[0]?.email || '(Draft)'}`
                              : m.from_name || m.from_email}
                          </span>
                        </div>

                        {/* Middle Subject + Snippet + Account Pill */}
                        <div className="flex-1 min-w-0 flex items-center gap-2">
                          <span
                            className="hidden xl:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-mono shrink-0"
                            title={`Mailbox account: ${m.mailbox_email}`}
                          >
                            {m.mailbox_email.split('@')[0]}
                          </span>
                          <div className="min-w-0 flex-1 truncate text-xs">
                            <span className={!m.is_read ? 'font-semibold text-slate-900' : 'font-medium text-slate-800'}>
                              {m.subject || '(No Subject)'}
                            </span>
                            {m.snippet && (
                              <span className="text-slate-500 font-normal">
                                {' '}
                                — {m.snippet}
                              </span>
                            )}
                          </div>
                          {m.has_attachments && (
                            <span
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] shrink-0"
                              title="Has attachment"
                            >
                              <Paperclip className="w-3 h-3" />
                            </span>
                          )}
                          {m.snoozed_until && (
                            <span className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 text-[10px] shrink-0">
                              <Clock className="w-2.5 h-2.5" />
                              <span>{new Date(m.snoozed_until).toLocaleDateString()}</span>
                            </span>
                          )}
                          {m.folder === 'sent' && m.delivery_status && (
                            <span className="hidden sm:inline-flex text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                              {m.delivery_status}
                            </span>
                          )}
                        </div>

                        {/* Right Quick Actions (on hover) + Timestamp */}
                        <div className="shrink-0 flex items-center justify-end gap-1 min-w-[78px]">
                          <div
                            className="hidden group-hover:flex items-center gap-0.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                bulkAction.mutate({
                                  ids: [m.id],
                                  action: m.is_read ? 'mark_unread' : 'mark_read',
                                })
                              }
                              className="p-1 rounded hover:bg-slate-200 text-slate-600"
                              title={m.is_read ? 'Mark unread' : 'Mark read'}
                            >
                              <MailOpen className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => bulkAction.mutate({ ids: [m.id], action: 'move_archive' })}
                              className="p-1 rounded hover:bg-slate-200 text-slate-600"
                              title="Archive"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                            {(can('mail.delete') || can('mail.manage')) && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (activeFolder === 'trash') {
                                    setConfirmPermanentDeleteIds([m.id]);
                                    return;
                                  }
                                  bulkAction.mutate({ ids: [m.id], action: 'move_trash' });
                                }}
                                className="p-1 rounded hover:bg-rose-100 text-slate-600 hover:text-rose-600"
                                title={activeFolder === 'trash' ? 'Delete Forever' : 'Move to Trash'}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <span
                            className={`text-[11px] tabular-nums whitespace-nowrap group-hover:hidden ${
                              !m.is_read ? 'font-bold text-slate-900' : 'text-slate-500'
                            }`}
                          >
                            {new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          ) : detailLoading || !activeMessage ? (
            <div className="p-8 text-xs text-slate-500">
              <button
                type="button"
                onClick={() => setActiveMessageId(null)}
                className="inline-flex items-center gap-1.5 mb-4 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to list</span>
              </button>
              <p>Loading email message...</p>
            </div>
          ) : (
            <div className="flex-1 flex flex-col overflow-hidden">
              {/* Full-Width Gmail Reading Pane Top Toolbar */}
              <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveMessageId(null)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 mr-1"
                    title="Back to message list"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>
                  {activeMessage.folder === 'drafts' && can('mail.send') ? (
                    <PanelButton
                      type="button"
                      size="sm"
                      onClick={() =>
                        onOpenCompose({
                          mailboxId: activeMessage.mailbox,
                          draftId: activeMessage.id,
                          to: (activeMessage.to_recipients || []).map((r) => r.email).join(', '),
                          cc: (activeMessage.cc_recipients || []).map((r) => r.email).join(', '),
                          bcc: (activeMessage.bcc_recipients || []).map((r) => r.email).join(', '),
                          subject: activeMessage.subject,
                          bodyText: activeMessage.body_text,
                          bodyHtml: activeMessage.body_html,
                        })
                      }
                    >
                      <FileEdit className="w-3.5 h-3.5" />
                      <span>Resume Draft</span>
                    </PanelButton>
                  ) : (
                    can('mail.send') && (
                      <>
                        <PanelButton
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => handleReply(activeMessage, false)}
                        >
                          <Reply className="w-3.5 h-3.5" />
                          <span>Reply</span>
                        </PanelButton>
                        <PanelButton
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => handleReply(activeMessage, true)}
                        >
                          <ReplyAll className="w-3.5 h-3.5" />
                          <span>Reply All</span>
                        </PanelButton>
                        <PanelButton
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => handleForward(activeMessage)}
                        >
                          <Forward className="w-3.5 h-3.5" />
                          <span>Forward</span>
                        </PanelButton>
                      </>
                    )
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      bulkAction.mutate({
                        ids: [activeMessage.id],
                        action: activeMessage.is_starred ? 'unstar' : 'star',
                      })
                    }
                    className={`p-1.5 rounded hover:bg-slate-200 ${
                      activeMessage.is_starred ? 'text-amber-500' : 'text-slate-600'
                    }`}
                    title={activeMessage.is_starred ? 'Unstar' : 'Star'}
                  >
                    <Star className="w-4 h-4" fill={activeMessage.is_starred ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      bulkAction.mutate({
                        ids: [activeMessage.id],
                        action: activeMessage.is_read ? 'mark_unread' : 'mark_read',
                      })
                    }
                    className="p-1.5 rounded hover:bg-slate-200 text-slate-600"
                    title={activeMessage.is_read ? 'Mark Unread' : 'Mark Read'}
                  >
                    <MailCheck className="w-4 h-4" />
                  </button>

                  {/* Snooze Button & Popover */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowSnoozeMenu((v) => !v)}
                      className="p-1.5 rounded hover:bg-slate-200 text-slate-600"
                      title="Snooze message"
                    >
                      <Clock className="w-4 h-4" />
                    </button>
                    {showSnoozeMenu && (
                      <div className="absolute right-0 top-full mt-1 w-64 bg-white border border-slate-200 rounded-xl shadow-xl p-3 z-30 space-y-2 text-xs">
                        <div className="font-semibold text-slate-900 border-b border-slate-100 pb-1.5">
                          Snooze until...
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSnoozePreset([activeMessage.id], 4)}
                          className="w-full text-left px-2.5 py-1.5 rounded hover:bg-blue-50 text-slate-700 flex justify-between"
                        >
                          <span>Later Today</span>
                          <span className="text-slate-400">+4 hours</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSnoozePreset([activeMessage.id], 24)}
                          className="w-full text-left px-2.5 py-1.5 rounded hover:bg-blue-50 text-slate-700 flex justify-between"
                        >
                          <span>Tomorrow</span>
                          <span className="text-slate-400">+24 hours</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSnoozePreset([activeMessage.id], 72)}
                          className="w-full text-left px-2.5 py-1.5 rounded hover:bg-blue-50 text-slate-700 flex justify-between"
                        >
                          <span>Later this week</span>
                          <span className="text-slate-400">+3 days</span>
                        </button>
                        <div className="pt-1 border-t border-slate-100 space-y-2">
                          <KDRDateTimePicker
                            label="Custom Date & Time"
                            value={customSnoozeDate}
                            onChange={setCustomSnoozeDate}
                            disablePast
                          />
                          {customSnoozeDate && (
                            <PanelButton
                              type="button"
                              size="sm"
                              className="w-full justify-center"
                              onClick={() =>
                                bulkAction.mutate({
                                  ids: [activeMessage.id],
                                  action: 'snooze',
                                  snoozedUntil: new Date(customSnoozeDate).toISOString(),
                                })
                              }
                            >
                              Save Snooze
                            </PanelButton>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => bulkAction.mutate({ ids: [activeMessage.id], action: 'move_archive' })}
                    className="p-1.5 rounded hover:bg-slate-200 text-slate-600"
                    title="Archive"
                  >
                    <Archive className="w-4 h-4" />
                  </button>
                  {(can('mail.delete') || can('mail.manage')) && (
                    <>
                      <button
                        type="button"
                        onClick={() => bulkAction.mutate({ ids: [activeMessage.id], action: 'move_spam' })}
                        className="p-1.5 rounded hover:bg-slate-200 text-slate-600"
                        title="Report Spam"
                      >
                        <AlertOctagon className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (activeMessage.folder === 'trash') {
                            setConfirmPermanentDeleteIds([activeMessage.id]);
                            return;
                          }
                          bulkAction.mutate({
                            ids: [activeMessage.id],
                            action: 'move_trash',
                          });
                        }}
                        className="p-1.5 rounded hover:bg-rose-100 text-rose-600"
                        title={activeMessage.folder === 'trash' ? 'Delete Permanently' : 'Move to Trash'}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="p-1.5 rounded hover:bg-slate-200 text-slate-600"
                    title="Print"
                  >
                    <Printer className="w-4 h-4" />
                  </button>

                  {/* Previous / Next Email Navigation */}
                  <div className="flex items-center gap-0.5 pl-1.5 ml-1 border-l border-slate-200">
                    <button
                      type="button"
                      disabled={!hasPrevMessage}
                      onClick={() => {
                        if (hasPrevMessage) setActiveMessageId(messages[activeMessageIndex - 1].id);
                      }}
                      className="p-1 rounded hover:bg-slate-200 text-slate-600 disabled:opacity-30"
                      title="Previous email in list"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={!hasNextMessage}
                      onClick={() => {
                        if (hasNextMessage) setActiveMessageId(messages[activeMessageIndex + 1].id);
                      }}
                      className="p-1 rounded hover:bg-slate-200 text-slate-600 disabled:opacity-30"
                      title="Next email in list"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {/* Thread summary pills if conversation has prior replies */}
                {activeMessage.thread_messages && activeMessage.thread_messages.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-mono uppercase text-slate-400">
                      Conversation Thread ({activeMessage.thread_messages.length + 1} messages)
                    </span>
                    <div className="space-y-1">
                      {activeMessage.thread_messages.map((tm) => (
                        <button
                          key={tm.id}
                          type="button"
                          onClick={() => setActiveMessageId(tm.id)}
                          className="w-full text-left px-3 py-1.5 rounded border border-slate-200 bg-slate-50 hover:bg-blue-50 text-xs flex items-center justify-between"
                        >
                          <span className="truncate font-medium text-slate-700">
                            {tm.from_email}: {tm.snippet}
                          </span>
                          <span className="text-[10px] text-slate-400 whitespace-nowrap ml-2">
                            {new Date(tm.received_at || tm.sent_at || tm.created_at).toLocaleDateString()}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-slate-900">
                      {activeMessage.subject || '(No Subject)'}
                    </h2>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#0062E3] text-[11px] font-mono">
                      <Mail className="w-3 h-3" />
                      <span>Received by: {activeMessage.mailbox_email}</span>
                    </span>
                  </div>

                  <div className="mt-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200/80 text-xs space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-slate-900">
                          {activeMessage.from_name || activeMessage.from_email}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">
                          &lt;{activeMessage.from_email}&gt;
                        </span>
                        <button
                          type="button"
                          onClick={() => copySenderAddress(activeMessage.from_email)}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] text-slate-600 hover:text-[#0062E3]"
                          title="Copy sender email address"
                        >
                          {copiedAddr ? (
                            <>
                              <Check className="w-2.5 h-2.5 text-emerald-600" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-2.5 h-2.5" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                      <span className="text-[11px] text-slate-500">
                        {new Date(
                          activeMessage.received_at || activeMessage.sent_at || activeMessage.created_at
                        ).toLocaleString()}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                      <span>
                        <strong>To:</strong>{' '}
                        {(activeMessage.to_recipients || []).map((r) => r.email).join(', ') || '-'}
                      </span>
                      {activeMessage.cc_recipients?.length > 0 && (
                        <span>
                          <strong>Cc:</strong> {activeMessage.cc_recipients.map((r) => r.email).join(', ')}
                        </span>
                      )}
                      {activeMessage.bcc_recipients?.length > 0 && (
                        <span>
                          <strong>Bcc:</strong> {activeMessage.bcc_recipients.map((r) => r.email).join(', ')}
                        </span>
                      )}
                    </div>

                    {/* SPF / DKIM / DMARC Inbound Verification Pills */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {activeMessage.direction === 'inbound' &&
                        activeMessage.auth_results &&
                        (['spf', 'dkim', 'dmarc'] as const).map((k) => {
                          const val = activeMessage.auth_results?.[k] || 'unknown';
                          const passed = val === 'pass';
                          return (
                            <span
                              key={k}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono uppercase ${
                                passed
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-600 border border-slate-200'
                              }`}
                            >
                              {passed ? <ShieldCheck className="w-3 h-3" /> : <ShieldAlert className="w-3 h-3" />}
                              <span>
                                {k}: {val}
                              </span>
                            </span>
                          );
                        })}
                      <button
                        type="button"
                        onClick={() => setShowRawHeaders((v) => !v)}
                        className="text-[11px] text-[#0062E3] hover:underline ml-auto"
                      >
                        {showRawHeaders ? 'Hide Original Headers' : 'View Original Headers'}
                      </button>
                    </div>
                  </div>

                  {showRawHeaders && (
                    <pre className="mt-2 p-3 rounded bg-slate-900 text-slate-100 text-[10px] font-mono overflow-x-auto max-h-52">
                      {Object.keys(activeMessage.raw_headers || {}).length > 0
                        ? JSON.stringify(activeMessage.raw_headers, null, 2)
                        : `Message-ID: ${activeMessage.message_id}\nFrom: ${activeMessage.from_email}\nSubject: ${activeMessage.subject}`}
                    </pre>
                  )}
                </div>

                {/* Remote Image Warning */}
                {renderHtmlDoc.hadExternalImages && allowImagesForMsgId !== activeMessage.id && (
                  <div className="px-3 py-2 rounded bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between">
                    <span>External remote images are blocked to protect your privacy.</span>
                    <button
                      type="button"
                      onClick={() => setAllowImagesForMsgId(activeMessage.id)}
                      className="font-semibold text-[#0062E3] hover:underline"
                    >
                      Display external images
                    </button>
                  </div>
                )}

                {/* Message Content */}
                {activeMessage.body_html && !viewPlainFallback ? (
                  <div className="space-y-2">
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setViewPlainFallback(true)}
                        className="text-[11px] text-slate-500 hover:underline"
                      >
                        Switch to Plaintext View
                      </button>
                    </div>
                    <iframe
                      title={`email-body-${activeMessage.id}`}
                      sandbox=""
                      srcDoc={renderHtmlDoc.srcDoc}
                      className="w-full min-h-[380px] border border-slate-100 rounded-lg bg-white"
                    />
                  </div>
                ) : (
                  <div className="space-y-2">
                    {activeMessage.body_html && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setViewPlainFallback(false)}
                          className="text-[11px] text-[#0062E3] hover:underline"
                        >
                          Switch to Formatted HTML View
                        </button>
                      </div>
                    )}
                    <pre className="whitespace-pre-wrap font-sans text-xs text-slate-800 leading-relaxed bg-white p-4 border border-slate-100 rounded-lg">
                      {activeMessage.body_text || '(Empty message body)'}
                    </pre>
                  </div>
                )}

                {/* Attachments with Safe Preview & Download */}
                {activeMessage.attachments?.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <span className="text-[11px] font-semibold text-slate-700 block">
                      Attachments ({activeMessage.attachments.length})
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {activeMessage.attachments.map((att) => (
                        <div
                          key={att.id}
                          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-800"
                        >
                          <Paperclip className="w-3.5 h-3.5 text-[#0062E3]" />
                          <div className="min-w-0">
                            <span className="font-medium truncate max-w-[180px] block">{att.filename}</span>
                            <span className="text-[10px] text-slate-400">
                              {att.content_type} &bull; {Math.max(1, Math.ceil(att.file_size / 1024))} KB
                            </span>
                          </div>
                          {att.can_preview && (
                            <button
                              type="button"
                              onClick={() => setPreviewAttachment(att)}
                              className="p-1 rounded hover:bg-blue-100 text-[#0062E3]"
                              title="Preview attachment"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <a
                            href={att.download_url}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1 rounded hover:bg-slate-200 text-slate-600"
                            title="Download attachment"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Quick Account-Aware Reply Footer */}
                {can('mail.send') && activeMessage.folder !== 'drafts' && (
                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleReply(activeMessage, false)}
                      className="flex-1 text-left px-3.5 py-2.5 rounded-lg border border-slate-200 hover:border-[#0062E3] bg-slate-50/70 hover:bg-blue-50/40 text-xs text-slate-600 flex items-center justify-between transition-colors"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Reply className="w-3.5 h-3.5 text-[#0062E3]" />
                        <span>
                          Click here to reply to <strong>{activeMessage.from_name || activeMessage.from_email}</strong>
                        </span>
                      </span>
                      <span className="text-[10px] font-mono text-[#0062E3]">
                        From: {activeMessage.mailbox_email}
                      </span>
                    </button>
                  </div>
                )}

                {/* Shared Inbox Collaboration & Follow-Up Controls */}
                {can('mail.manage') && (
                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-[11px]">
                      <div>
                        <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">Status</label>
                        <select
                          value={activeMessage.conversation_status || 'open'}
                          onChange={(e) => updateWorkflowMutation.mutate({ conversation_status: e.target.value })}
                          className="w-full px-2 py-1 rounded border border-slate-200 bg-white"
                        >
                          <option value="open">Open</option>
                          <option value="in_progress">In Progress</option>
                          <option value="waiting_customer">Waiting Customer</option>
                          <option value="resolved">Resolved</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">Priority</label>
                        <select
                          value={activeMessage.priority || 'normal'}
                          onChange={(e) => updateWorkflowMutation.mutate({ priority: e.target.value })}
                          className="w-full px-2 py-1 rounded border border-slate-200 bg-white"
                        >
                          <option value="low">Low</option>
                          <option value="normal">Normal</option>
                          <option value="high">High</option>
                          <option value="urgent">Urgent</option>
                        </select>
                      </div>
                      {teamUsers.length > 0 && (
                        <div>
                          <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                            Assigned Member
                          </label>
                          <select
                            value={activeMessage.assigned_to || ''}
                            onChange={(e) =>
                              updateWorkflowMutation.mutate({
                                assigned_to_id: e.target.value ? Number(e.target.value) : null,
                              })
                            }
                            className="w-full px-2 py-1 rounded border border-slate-200 bg-white"
                          >
                            <option value="">Unassigned</option>
                            {teamUsers.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.username}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      <div>
                        <KDRDateTimePicker
                          label="Follow-Up Date"
                          value={activeMessage.follow_up_at}
                          onChange={(val) => updateWorkflowMutation.mutate({ follow_up_at: val })}
                          disablePast
                        />
                      </div>
                    </div>

                    {/* Internal Team Notes */}
                    <div className="p-3 rounded-lg bg-amber-50/40 border border-amber-200/80 space-y-2">
                      <span className="text-[10px] font-mono uppercase text-amber-800 font-semibold block">
                        Internal Team Notes (Private to KDR team)
                      </span>
                      {activeMessage.internal_notes?.map((n) => (
                        <div key={n.id} className="text-[11px] p-2 rounded bg-white border border-amber-200/60">
                          <div className="flex justify-between text-[10px] text-slate-400">
                            <strong className="text-slate-700">{n.author_username || 'Team'}</strong>
                            <span>{new Date(n.created_at).toLocaleString()}</span>
                          </div>
                          <p className="text-slate-800 mt-0.5">{n.note}</p>
                        </div>
                      ))}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={noteText}
                          onChange={(e) => setNoteText(e.target.value)}
                          placeholder="Add internal note..."
                          className="flex-1 px-2.5 py-1 rounded border border-slate-200 bg-white text-xs"
                        />
                        <PanelButton
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={!noteText.trim() || addNoteMutation.isPending}
                          onClick={() => addNoteMutation.mutate()}
                        >
                          Add Note
                        </PanelButton>
                      </div>
                    </div>
                  </div>
                )}

                {/* Outbound Delivery Telemetry per message */}
                {activeMessage.delivery_logs?.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 space-y-1.5">
                    <span className="text-[10px] font-mono uppercase text-slate-400 block">SMTP Delivery Audit</span>
                    <div className="space-y-1">
                      {activeMessage.delivery_logs.map((log) => (
                        <div
                          key={log.id}
                          className="text-[11px] p-2 rounded bg-slate-50 border border-slate-200 flex flex-wrap justify-between gap-2"
                        >
                          <span>
                            <strong>{log.recipient_email}</strong> &mdash;{' '}
                            <span className="font-mono uppercase">{log.status}</span>
                            {log.smtp_code ? ` (${log.smtp_code})` : ''}
                          </span>
                          <span className="text-slate-500 truncate max-w-md">
                            {log.smtp_response || log.error_message}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </PanelCard>
      </div>

      {/* SAFE ATTACHMENT PREVIEW MODAL */}
      {previewAttachment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-4xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <Paperclip className="w-4 h-4 text-blue-400 shrink-0" />
                <span className="text-xs font-semibold truncate">{previewAttachment.filename}</span>
                <span className="text-[11px] text-slate-400 font-mono">
                  ({previewAttachment.content_type}, {Math.max(1, Math.ceil(previewAttachment.file_size / 1024))} KB)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewAttachment.download_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0062E3] text-white text-xs font-medium"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewAttachment(null)}
                  className="p-1 rounded hover:bg-slate-800 text-slate-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100 p-4 overflow-auto flex items-center justify-center min-h-[420px]">
              {previewAttachment.content_type.startsWith('image/') ? (
                <img
                  src={previewAttachment.preview_url || previewAttachment.download_url}
                  alt={previewAttachment.filename}
                  className="max-w-full max-h-[75vh] object-contain rounded shadow"
                />
              ) : (
                <iframe
                  title={`preview-${previewAttachment.id}`}
                  src={previewAttachment.preview_url || previewAttachment.download_url}
                  sandbox=""
                  className="w-full h-[72vh] bg-white rounded border border-slate-200"
                />
              )}
            </div>
          </div>
        </div>
      )}

      <KDRConfirmDialog
        isOpen={Boolean(confirmPermanentDeleteIds)}
        title="Permanently Delete Messages"
        message={`Permanently delete ${confirmPermanentDeleteIds?.length || 0} message(s)? This action cannot be undone.`}
        confirmLabel="Delete Permanently"
        danger
        loading={bulkAction.isPending}
        onCancel={() => setConfirmPermanentDeleteIds(null)}
        onConfirm={() => {
          if (!confirmPermanentDeleteIds) return;
          bulkAction.mutate({ ids: confirmPermanentDeleteIds, action: 'delete_forever' });
          setConfirmPermanentDeleteIds(null);
        }}
      />
    </div>
  );
};

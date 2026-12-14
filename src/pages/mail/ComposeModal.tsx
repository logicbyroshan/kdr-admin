import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bold,
  CalendarClock,
  Check,
  FileCode2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  Paperclip,
  Save,
  Send,
  Table,
  Trash2,
  Underline,
  X,
} from 'lucide-react';
import { panelApi } from '../../api/client';
import { KDRDateTimePicker } from '../../components/ui/CalendarSystem';
import { PanelButton } from '../../components/ui/Primitives';
import type { EmailTemplateRecord, KMToMailSnippets, MailboxAccount, MailContact } from './types';

export interface ComposeInitialState {
  mailboxId?: number;
  lockedFromReply?: boolean;
  draftId?: number;
  to?: string;
  cc?: string;
  bcc?: string;
  subject?: string;
  bodyText?: string;
  bodyHtml?: string;
  inReplyTo?: string;
  referencesHeader?: string;
  relatedEnquiryId?: number | null;
}

interface ComposeModalProps {
  isOpen: boolean;
  onClose: () => void;
  mailboxes: MailboxAccount[];
  correspondents?: Array<{ email: string; name: string }>;
  initial?: ComposeInitialState;
  onDispatched?: (msg: string) => void;
}

export const ComposeModal: React.FC<ComposeModalProps> = ({
  isOpen,
  onClose,
  mailboxes,
  correspondents = [],
  initial,
  onDispatched,
}) => {
  const qc = useQueryClient();
  const editorRef = useRef<HTMLDivElement>(null);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyRef = useRef(false);

  const activeMailboxes = mailboxes.filter((m) => m.is_active);
  const defaultMailbox =
    activeMailboxes.find((m) => m.is_default_sender) || activeMailboxes[0] || mailboxes[0];

  const [mailboxId, setMailboxId] = useState<number>(initial?.mailboxId || defaultMailbox?.id || 0);
  const [draftId, setDraftId] = useState<number | undefined>(initial?.draftId);
  const [toInput, setToInput] = useState(initial?.to || '');
  const [ccInput, setCcInput] = useState(initial?.cc || '');
  const [bccInput, setBccInput] = useState(initial?.bcc || '');
  const [showCcBcc, setShowCcBcc] = useState(Boolean(initial?.cc || initial?.bcc));
  const [subject, setSubject] = useState(initial?.subject || '');
  const [bodyHtml, setBodyHtml] = useState(initial?.bodyHtml || '');
  const [bodyText, setBodyText] = useState(initial?.bodyText || '');
  const [rawMode, setRawMode] = useState(false);
  const [includeSignature, setIncludeSignature] = useState(true);
  const [showSchedule, setShowSchedule] = useState(false);
  const [scheduledFor, setScheduledFor] = useState<string | null>(null);
  const [showKmPicker, setShowKmPicker] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [showContactMenu, setShowContactMenu] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [autosaveStatus, setAutosaveStatus] = useState<string>('');
  const [isMaximized, setIsMaximized] = useState(false);

  const { data: contacts = [] } = useQuery({
    queryKey: ['panel-mail-contacts'],
    queryFn: async () => (await panelApi.get<MailContact[]>('/mail/contacts/')).data,
    enabled: isOpen,
  });

  const { data: templates = [] } = useQuery({
    queryKey: ['panel-email-templates'],
    queryFn: async () => (await panelApi.get<EmailTemplateRecord[]>('/email-templates/')).data,
    enabled: isOpen,
  });

  const { data: kmSnippets } = useQuery({
    queryKey: ['panel-mail-km-snippets'],
    queryFn: async () => (await panelApi.get<KMToMailSnippets>('/mail/km-snippets/')).data,
    enabled: isOpen,
  });

  useEffect(() => {
    if (!isOpen) return;
    const targetMbId = initial?.mailboxId || defaultMailbox?.id || 0;
    setMailboxId(targetMbId);
    setDraftId(initial?.draftId);
    setToInput(initial?.to || '');
    setCcInput(initial?.cc || '');
    setBccInput(initial?.bcc || '');
    setShowCcBcc(Boolean(initial?.cc || initial?.bcc));
    setSubject(initial?.subject || '');
    const htmlInit =
      initial?.bodyHtml ||
      (initial?.bodyText ? `<p>${initial.bodyText.replace(/\n/g, '<br>')}</p>` : '');
    setBodyHtml(htmlInit);
    setBodyText(initial?.bodyText || '');
    setFiles([]);
    setErrorMsg(null);
    setShowSchedule(false);
    setShowKmPicker(false);
    setScheduledFor(null);
    setAutosaveStatus(initial?.draftId ? `Draft #${initial.draftId} loaded` : '');
    dirtyRef.current = false;
    if (editorRef.current) {
      editorRef.current.innerHTML = htmlInit;
    }
  }, [isOpen, initial, defaultMailbox?.id]);

  const markDirty = () => {
    dirtyRef.current = true;
  };

  const selectedMailbox = mailboxes.find((m) => m.id === mailboxId);

  const submitMutation = useMutation({
    mutationFn: async ({
      action,
      silentAutosave = false,
    }: {
      action: 'send' | 'draft' | 'schedule';
      silentAutosave?: boolean;
    }) => {
      const currentHtml = rawMode ? bodyHtml : (editorRef.current?.innerHTML ?? bodyHtml);
      const currentText = rawMode ? bodyText : (editorRef.current?.innerText ?? bodyText);

      const form = new FormData();
      form.append('mailbox_id', String(mailboxId));
      if (draftId) form.append('draft_id', String(draftId));
      form.append('to', JSON.stringify(toInput.split(',').map((s) => s.trim()).filter(Boolean)));
      form.append('cc', JSON.stringify(ccInput.split(',').map((s) => s.trim()).filter(Boolean)));
      form.append('bcc', JSON.stringify(bccInput.split(',').map((s) => s.trim()).filter(Boolean)));
      form.append('subject', subject);
      form.append('body_html', currentHtml);
      form.append('body_text', currentText);
      form.append('action', action);
      form.append('include_signature', String(includeSignature));
      if (initial?.inReplyTo) form.append('in_reply_to', initial.inReplyTo);
      if (initial?.referencesHeader) form.append('references_header', initial.referencesHeader);
      if (initial?.relatedEnquiryId) form.append('related_enquiry_id', String(initial.relatedEnquiryId));
      if (action === 'schedule' && scheduledFor) {
        form.append('scheduled_for', new Date(scheduledFor).toISOString());
      }
      if (!silentAutosave) {
        files.forEach((file) => form.append('attachments', file));
      }

      const res = await panelApi.post('/mail/messages/compose/', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return { action, silentAutosave, data: res.data };
    },
    onSuccess: ({ action, silentAutosave, data }) => {
      dirtyRef.current = false;
      qc.invalidateQueries({ queryKey: ['panel-mail-messages'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-dashboard'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-logs'] });
      if (action === 'draft') {
        const savedId = data?.message?.id;
        if (savedId) setDraftId(savedId);
        const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setAutosaveStatus(`Draft saved at ${nowStr}`);
        if (!silentAutosave) {
          onDispatched?.('Draft saved.');
        }
      } else if (action === 'schedule') {
        onDispatched?.('Email scheduled for delivery.');
        onClose();
      } else {
        const sentOk = data?.dispatch?.sent;
        const msg = sentOk
          ? `Sent via ${selectedMailbox?.email || 'SMTP'} (${data.dispatch.smtp_response || 'accepted'}).`
          : `Delivery issue: ${data?.dispatch?.error || data?.dispatch?.reason || 'Deferred/Failed'}`;
        onDispatched?.(msg);
        onClose();
      }
    },
    onError: (err: unknown, vars) => {
      if (vars.silentAutosave) {
        setAutosaveStatus('Autosave paused');
        return;
      }
      const e = err as { response?: { data?: unknown }; message?: string };
      setErrorMsg(JSON.stringify(e.response?.data || e.message));
    },
  });

  // Debounced draft autosave while user is composing
  useEffect(() => {
    if (!isOpen || !dirtyRef.current || !mailboxId) return;
    const hasContent = Boolean(subject.trim() || bodyText.trim() || bodyHtml.trim() || toInput.trim());
    if (!hasContent) return;

    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    setAutosaveStatus('Saving draft...');
    autosaveTimerRef.current = setTimeout(() => {
      if (!submitMutation.isPending && dirtyRef.current) {
        submitMutation.mutate({ action: 'draft', silentAutosave: true });
      }
    }, 2400);

    return () => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    };
  }, [isOpen, mailboxId, toInput, ccInput, bccInput, subject, bodyHtml, bodyText]);

  const discardDraftMutation = useMutation({
    mutationFn: async () => {
      if (draftId) {
        await panelApi.delete(`/mail/messages/${draftId}/`);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['panel-mail-messages'] });
      qc.invalidateQueries({ queryKey: ['panel-mail-dashboard'] });
      onDispatched?.('Draft discarded.');
      onClose();
    },
    onError: () => {
      onClose();
    },
  });

  const insertKmFact = (textChunk: string) => {
    markDirty();
    const htmlAddition = `<p>${textChunk.replace(/\n/g, '<br>')}</p>`;
    const nextText = (bodyText ? `${bodyText}\n\n` : '') + textChunk;
    const nextHtml = (rawMode ? bodyHtml : editorRef.current?.innerHTML || bodyHtml) + htmlAddition;
    setBodyText(nextText);
    setBodyHtml(nextHtml);
    if (editorRef.current && !rawMode) {
      editorRef.current.innerHTML = nextHtml;
    }
    setShowKmPicker(false);
  };

  const applyTemplate = (tplKey: string) => {
    const tpl = templates.find((t) => t.template_key === tplKey);
    if (!tpl) return;
    markDirty();
    setSubject(tpl.subject);
    const html = tpl.body_html || `<p>${tpl.body_text.replace(/\n/g, '<br>')}</p>`;
    setBodyHtml(html);
    setBodyText(tpl.body_text);
    if (editorRef.current && !rawMode) {
      editorRef.current.innerHTML = html;
    }
  };

  const execFormat = (cmd: string, value?: string) => {
    markDirty();
    document.execCommand(cmd, false, value);
    if (editorRef.current) {
      setBodyHtml(editorRef.current.innerHTML);
      setBodyText(editorRef.current.innerText || '');
    }
  };

  const insertLink = () => {
    const url = window.prompt('Enter link URL (https://...):', 'https://');
    if (url && (url.startsWith('https://') || url.startsWith('http://') || url.startsWith('mailto:'))) {
      execFormat('createLink', url);
    }
  };

  const insertTable = () => {
    markDirty();
    const tableHtml =
      '<table style="border-collapse:collapse;width:100%;margin:8px 0;font-size:12px;">' +
      '<thead><tr>' +
      '<th style="border:1px solid #cbd5e1;padding:6px 8px;background:#f8fafc;text-align:left;">Item</th>' +
      '<th style="border:1px solid #cbd5e1;padding:6px 8px;background:#f8fafc;text-align:left;">Details</th>' +
      '</tr></thead>' +
      '<tbody><tr>' +
      '<td style="border:1px solid #cbd5e1;padding:6px 8px;">Row 1</td>' +
      '<td style="border:1px solid #cbd5e1;padding:6px 8px;">Value</td>' +
      '</tr></tbody></table><p><br></p>';
    const nextHtml = (rawMode ? bodyHtml : editorRef.current?.innerHTML || bodyHtml) + tableHtml;
    setBodyHtml(nextHtml);
    if (editorRef.current && !rawMode) {
      editorRef.current.innerHTML = nextHtml;
      setBodyText(editorRef.current.innerText || '');
    }
  };

  if (!isOpen) return null;

  // Merge contacts and correspondents for autocomplete
  const mergedDirectory = [
    ...contacts.map((c) => ({ email: c.email, name: c.name })),
    ...correspondents,
  ];
  const seenEmails = new Set<string>();
  const uniqueDirectory = mergedDirectory.filter((item) => {
    const em = item.email.toLowerCase();
    if (seenEmails.has(em)) return false;
    seenEmails.add(em);
    return true;
  });

  const filteredContacts = uniqueDirectory
    .filter((c) => {
      const token = toInput.split(',').pop()?.trim().toLowerCase() || '';
      if (!token) return true;
      return c.email.toLowerCase().includes(token) || (c.name || '').toLowerCase().includes(token);
    })
    .slice(0, 7);

  const pickContact = (c: { email: string; name: string }) => {
    markDirty();
    const parts = toInput.split(',');
    parts.pop();
    const prefix = parts.map((p) => p.trim()).filter(Boolean);
    prefix.push(c.email);
    setToInput(prefix.join(', ') + ', ');
    setShowContactMenu(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3">
      <div
        className={`bg-white rounded-xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden transition-all ${
          isMaximized ? 'w-[96vw] h-[94vh]' : 'w-full max-w-3xl max-h-[92vh]'
        }`}
      >
        {/* Gmail-Inspired Composer Header */}
        <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-semibold">
              {initial?.inReplyTo ? 'Reply Message' : draftId ? `Draft #${draftId}` : 'New Message'}
            </span>
            {initial?.inReplyTo && selectedMailbox && (
              <span className="px-2 py-0.5 rounded-full bg-blue-500/20 border border-blue-400/40 text-blue-200 text-[10px] font-mono">
                Replying via {selectedMailbox.email}
              </span>
            )}
            {autosaveStatus && (
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-300 font-normal">
                <Check className="w-3 h-3 text-emerald-400" />
                <span>{autosaveStatus}</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setIsMaximized((v) => !v)}
              className="p-1 rounded hover:bg-slate-800 text-slate-300"
              title={isMaximized ? 'Restore size' : 'Maximize'}
            >
              {isMaximized ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded hover:bg-slate-800 text-slate-300"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
          {errorMsg && (
            <div className="p-2.5 rounded bg-rose-50 border border-rose-200 text-rose-800 font-mono text-[11px]">
              {errorMsg}
            </div>
          )}

          {/* From + Template selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                From (Authorized Mailbox)
              </label>
              <select
                value={mailboxId}
                disabled={Boolean(initial?.lockedFromReply)}
                onChange={(e) => {
                  markDirty();
                  setMailboxId(Number(e.target.value));
                }}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white text-xs font-medium text-slate-800 disabled:bg-slate-100 disabled:text-slate-500"
              >
                {mailboxes.map((m) => (
                  <option key={m.id} value={m.id} disabled={!m.is_active}>
                    {m.display_name} &lt;{m.email}&gt;{!m.is_active ? ' (Suspended)' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Insert Saved Template</label>
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) applyTemplate(e.target.value);
                  e.target.value = '';
                }}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white text-xs"
              >
                <option value="">-- Load Email Template --</option>
                {templates
                  .filter((t) => t.is_active)
                  .map((t) => (
                    <option key={t.id} value={t.template_key}>
                      {t.name} ({t.template_key})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {/* To Field with autocomplete */}
          <div className="relative">
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-medium text-slate-600">To (comma-separated)</label>
              <button
                type="button"
                onClick={() => setShowCcBcc((v) => !v)}
                className="text-[11px] text-[#0062E3] hover:underline font-medium"
              >
                {showCcBcc ? 'Hide Cc / Bcc' : 'Cc / Bcc'}
              </button>
            </div>
            <input
              type="text"
              value={toInput}
              onFocus={() => setShowContactMenu(true)}
              onBlur={() => setTimeout(() => setShowContactMenu(false), 180)}
              onChange={(e) => {
                markDirty();
                setToInput(e.target.value);
                setShowContactMenu(true);
              }}
              placeholder="recipient@company.com"
              className="w-full px-3 py-1.5 rounded border border-slate-200 bg-white text-xs"
            />
            {showContactMenu && filteredContacts.length > 0 && (
              <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg z-20 divide-y divide-slate-100">
                {filteredContacts.map((c) => (
                  <button
                    key={c.email}
                    type="button"
                    onMouseDown={() => pickContact(c)}
                    className="w-full px-3 py-2 text-left hover:bg-blue-50 flex items-center justify-between"
                  >
                    <span className="font-medium text-slate-800">{c.name || c.email}</span>
                    <span className="text-[11px] font-mono text-slate-500">{c.email}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {showCcBcc && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Cc</label>
                <input
                  type="text"
                  value={ccInput}
                  onChange={(e) => {
                    markDirty();
                    setCcInput(e.target.value);
                  }}
                  placeholder="cc@company.com"
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Bcc</label>
                <input
                  type="text"
                  value={bccInput}
                  onChange={(e) => {
                    markDirty();
                    setBccInput(e.target.value);
                  }}
                  placeholder="bcc@company.com"
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 text-xs"
                />
              </div>
            </div>
          )}

          {/* Subject */}
          <div>
            <input
              type="text"
              value={subject}
              onChange={(e) => {
                markDirty();
                setSubject(e.target.value);
              }}
              placeholder="Subject"
              className="w-full px-3 py-2 rounded border border-slate-200 text-xs font-semibold text-slate-900"
            />
          </div>

          {/* Formatting Toolbar & Editor */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-2.5 py-1.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-0.5">
                {!rawMode && (
                  <>
                    <button
                      type="button"
                      onClick={() => execFormat('bold')}
                      className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
                      title="Bold"
                    >
                      <Bold className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execFormat('italic')}
                      className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
                      title="Italic"
                    >
                      <Italic className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execFormat('underline')}
                      className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
                      title="Underline"
                    >
                      <Underline className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execFormat('insertUnorderedList')}
                      className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
                      title="Bulleted List"
                    >
                      <List className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execFormat('insertOrderedList')}
                      className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
                      title="Numbered List"
                    >
                      <ListOrdered className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={insertLink}
                      className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
                      title="Insert Link"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={insertTable}
                      className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
                      title="Insert Basic Table"
                    >
                      <Table className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSignature}
                    onChange={(e) => setIncludeSignature(e.target.checked)}
                  />
                  <span>Append mailbox signature</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    if (!rawMode && editorRef.current) {
                      setBodyHtml(editorRef.current.innerHTML);
                      setBodyText(editorRef.current.innerText || '');
                    } else if (rawMode && editorRef.current) {
                      setTimeout(() => {
                        if (editorRef.current) editorRef.current.innerHTML = bodyHtml;
                      }, 0);
                    }
                    setRawMode((v) => !v);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-600 hover:text-[#0062E3]"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  <span>{rawMode ? 'Visual Editor' : 'Raw HTML/Text'}</span>
                </button>
              </div>
            </div>

            {rawMode ? (
              <div className="p-2 space-y-2">
                <textarea
                  rows={8}
                  value={bodyText}
                  onChange={(e) => {
                    markDirty();
                    setBodyText(e.target.value);
                  }}
                  placeholder="Plaintext body..."
                  className="w-full p-2 border border-slate-200 rounded font-mono text-[11px]"
                />
                <textarea
                  rows={6}
                  value={bodyHtml}
                  onChange={(e) => {
                    markDirty();
                    setBodyHtml(e.target.value);
                  }}
                  placeholder="HTML body..."
                  className="w-full p-2 border border-slate-200 rounded font-mono text-[11px]"
                />
              </div>
            ) : (
              <div
                ref={editorRef}
                contentEditable
                suppressContentEditableWarning
                onInput={(e) => {
                  markDirty();
                  setBodyHtml(e.currentTarget.innerHTML);
                  setBodyText(e.currentTarget.innerText || '');
                }}
                className="min-h-[220px] p-3 text-xs text-slate-800 focus:outline-none prose prose-sm max-w-none"
              />
            )}

            {includeSignature && selectedMailbox?.signature_text && (
              <div className="px-3 py-2 bg-slate-50/70 border-t border-slate-100 text-[11px] text-slate-500">
                <span className="font-mono text-[10px] uppercase text-slate-400 block mb-0.5">
                  Auto-Appended Signature ({selectedMailbox.email})
                </span>
                <pre className="whitespace-pre-wrap font-sans text-[11px] text-slate-600">
                  {selectedMailbox.signature_text}
                </pre>
              </div>
            )}
          </div>

          {/* Attachments */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer text-[11px] font-medium">
              <Paperclip className="w-3.5 h-3.5" />
              <span>Attach Files</span>
              <input
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  const chosen = Array.from(e.target.files || []);
                  setFiles((prev) => [...prev, ...chosen]);
                }}
              />
            </label>
            {files.map((f, idx) => (
              <span
                key={`${f.name}-${idx}`}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-blue-50 text-[#0062E3] border border-blue-200 text-[11px]"
              >
                <span className="truncate max-w-[160px]">{f.name}</span>
                <span className="text-[10px] text-slate-500">({Math.ceil(f.size / 1024)} KB)</span>
                <button
                  type="button"
                  onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                  className="hover:text-rose-600"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>

          {showKmPicker && kmSnippets && (
            <div className="p-3 rounded-lg bg-blue-50/60 border border-blue-200 space-y-2 max-h-56 overflow-y-auto">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#0062E3]">
                  Insert Verified KM Pricing, Product Pitches &amp; FAQs
                </span>
                <button type="button" onClick={() => setShowKmPicker(false)} className="text-[11px] text-slate-500">
                  Close
                </button>
              </div>
              {kmSnippets.approved_pricing.length > 0 && (
                <div className="space-y-1">
                  <span className="text-[10px] font-mono uppercase text-slate-500">Approved Current Pricing</span>
                  <div className="flex flex-wrap gap-1.5">
                    {kmSnippets.approved_pricing.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => insertKmFact(p.summary_snippet)}
                        className="px-2 py-1 rounded bg-white border border-blue-200 hover:border-[#0062E3] text-[11px] text-slate-800 text-left"
                      >
                        + {p.product} {p.plan_name} ({p.price_display})
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {kmSnippets.product_pitches.length > 0 && (
                <div className="space-y-1">
                  <span className="text-[10px] font-mono uppercase text-slate-500">Verified Product Summaries</span>
                  <div className="flex flex-wrap gap-1.5">
                    {kmSnippets.product_pitches.map((pt) => (
                      <button
                        key={pt.id}
                        type="button"
                        onClick={() => insertKmFact(`${pt.title}\n${pt.summary}`)}
                        className="px-2 py-1 rounded bg-white border border-slate-200 hover:border-[#0062E3] text-[11px] text-slate-700"
                      >
                        + {pt.product}: {pt.title.slice(0, 32)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {showSchedule && (
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-end gap-3">
              <div className="w-64">
                <KDRDateTimePicker
                  label="Schedule Delivery Date & Time"
                  value={scheduledFor}
                  onChange={setScheduledFor}
                  disablePast
                />
              </div>
              <PanelButton
                type="button"
                size="sm"
                disabled={!scheduledFor || submitMutation.isPending}
                onClick={() => submitMutation.mutate({ action: 'schedule' })}
              >
                Confirm Schedule
              </PanelButton>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <PanelButton
              type="button"
              size="sm"
              disabled={submitMutation.isPending || !mailboxId}
              onClick={() => submitMutation.mutate({ action: 'send' })}
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submitMutation.isPending ? 'Sending...' : 'Send'}</span>
            </PanelButton>
            <PanelButton
              type="button"
              variant="secondary"
              size="sm"
              disabled={submitMutation.isPending}
              onClick={() => submitMutation.mutate({ action: 'draft' })}
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Draft</span>
            </PanelButton>
            <PanelButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowSchedule((v) => !v)}
            >
              <CalendarClock className="w-3.5 h-3.5" />
              <span>Schedule</span>
            </PanelButton>
            <PanelButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowKmPicker((v) => !v)}
            >
              <span>+ KM Snippet</span>
            </PanelButton>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => discardDraftMutation.mutate()}
              disabled={discardDraftMutation.isPending}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
              title="Discard draft"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Discard</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

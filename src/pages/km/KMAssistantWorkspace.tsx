import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Check,
  Copy,
  Database,
  Edit3,
  Layers,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { API_BASE_URL, ensureCsrfToken, panelApi } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { KMMessageMarkdown } from './KMMessageMarkdown';
import type {
  KMConversation,
  KMConversationMessage,
  KMProductContextKey,
  KMSuggestedPrompt,
} from './types';

interface KMAssistantWorkspaceProps {
  onOpenKnowledgeAdmin: (initialSection?: 'overview' | 'ai-settings' | 'browse', productFilter?: string) => void;
}

const PRODUCT_OPTIONS: Array<{
  key: KMProductContextKey;
  label: string;
  shortDesc: string;
}> = [
  { key: 'all', label: 'All KDR Products', shortDesc: 'Cross-product answers & comparisons' },
  { key: 'cardflow', label: 'CardFlow', shortDesc: 'ID card data, photos & roles' },
  { key: 'vidyaflow', label: 'VidyaFlow', shortDesc: 'AI-first school ERP & fees' },
  { key: 'printflow', label: 'PrintFlow', shortDesc: 'Editable PDF & print sheets' },
  { key: 'eazeflow', label: 'EazeFlow', shortDesc: '100 online/offline utilities' },
  { key: 'web_services', label: 'Web Services', shortDesc: 'Websites, bundles & hosting' },
  { key: 'corporate', label: 'KDR General Knowledge', shortDesc: 'Company, ops & tech architecture' },
];

export const KMAssistantWorkspace: React.FC<KMAssistantWorkspaceProps> = ({
  onOpenKnowledgeAdmin,
}) => {
  const { can } = useAuth();
  const qc = useQueryClient();

  const canManageKM =
    can('km.edit') || can('km.manage') || can('km.approve') || can('km.publish');
  const canConfigureAI = can('km.manage');

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [selectedConversationId, setSelectedConversationId] = useState<number | null>(null);
  const [productContext, setProductContext] = useState<KMProductContextKey>('all');
  const [languagePref, setLanguagePref] = useState<'auto' | 'en' | 'hi_en'>('auto');
  const [historySearch, setHistorySearch] = useState('');
  const [inputText, setInputText] = useState('');
  const [contextNotice, setContextNotice] = useState<string | null>(null);

  // Streaming & generation state
  const [isGenerating, setIsGenerating] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [pendingUserQuestion, setPendingUserQuestion] = useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Inline conversation rename state
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameText, setRenameText] = useState('');

  // Copy & Feedback comment state
  const [copiedMsgId, setCopiedMsgId] = useState<number | null>(null);
  const [feedbackCommentMsgId, setFeedbackCommentMsgId] = useState<number | null>(null);
  const [feedbackCommentText, setFeedbackCommentText] = useState('');

  // Quick Product Knowledge drawer state
  const [showProductDrawer, setShowProductDrawer] = useState(false);

  const chatBottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // 1. Fetch conversation history list
  const { data: conversations = [] } = useQuery<KMConversation[]>({
    queryKey: ['km-conversations', historySearch],
    queryFn: async () => {
      const qs = historySearch.trim() ? `?q=${encodeURIComponent(historySearch.trim())}` : '';
      return (await panelApi.get<KMConversation[]>(`/km/conversations/${qs}`)).data;
    },
  });

  // 2. Fetch active conversation messages
  const { data: activeConversation } = useQuery<KMConversation | null>({
    queryKey: ['km-conversation-detail', selectedConversationId],
    enabled: Boolean(selectedConversationId),
    queryFn: async () => {
      if (!selectedConversationId) return null;
      return (await panelApi.get<KMConversation>(`/km/conversations/${selectedConversationId}/`)).data;
    },
  });

  // 3. Fetch dynamically generated starter questions from backend knowledge base
  const { data: suggestionsData } = useQuery<{ suggestions: KMSuggestedPrompt[] }>({
    queryKey: ['km-suggestions', productContext],
    queryFn: async () =>
      (await panelApi.get<{ suggestions: KMSuggestedPrompt[] }>(`/km/suggestions/?product_slug=${productContext}`)).data,
  });

  // Scroll smoothly to latest output
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConversation?.messages?.length, streamingContent, pendingUserQuestion]);

  // Auto-resize multiline input
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(180, Math.max(44, el.scrollHeight))}px`;
  }, [inputText]);

  const renameMutation = useMutation({
    mutationFn: async ({ id, title }: { id: number; title: string }) =>
      (await panelApi.patch(`/km/conversations/${id}/`, { title })).data,
    onSuccess: () => {
      setRenamingId(null);
      qc.invalidateQueries({ queryKey: ['km-conversations'] });
      if (selectedConversationId) {
        qc.invalidateQueries({ queryKey: ['km-conversation-detail', selectedConversationId] });
      }
    },
  });

  const pinMutation = useMutation({
    mutationFn: async ({ id, is_pinned }: { id: number; is_pinned: boolean }) =>
      (await panelApi.patch(`/km/conversations/${id}/`, { is_pinned })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['km-conversations'] });
    },
  });

  const deleteConvMutation = useMutation({
    mutationFn: async (id: number) => panelApi.delete(`/km/conversations/${id}/`),
    onSuccess: (_, id) => {
      if (selectedConversationId === id) {
        setSelectedConversationId(null);
        setContextNotice(null);
      }
      qc.invalidateQueries({ queryKey: ['km-conversations'] });
    },
  });

  const feedbackMutation = useMutation({
    mutationFn: async ({
      messageId,
      rating,
      comment,
    }: {
      messageId: number;
      rating: 'helpful' | 'not_helpful';
      comment?: string;
    }) =>
      (
        await panelApi.post(`/km/messages/${messageId}/feedback/`, {
          rating,
          comment: comment || '',
        })
      ).data,
    onSuccess: () => {
      setFeedbackCommentMsgId(null);
      setFeedbackCommentText('');
      if (selectedConversationId) {
        qc.invalidateQueries({ queryKey: ['km-conversation-detail', selectedConversationId] });
      }
    },
  });

  const handleSelectConversation = (conv: KMConversation) => {
    setSelectedConversationId(conv.id);
    setProductContext(conv.product_context || 'all');
    setContextNotice(null);
    setErrorBanner(null);
    setLastFailedQuestion(null);
  };

  const handleNewChat = () => {
    if (isGenerating) {
      abortRef.current?.abort();
    }
    setSelectedConversationId(null);
    setPendingUserQuestion(null);
    setStreamingContent('');
    setContextNotice(null);
    setErrorBanner(null);
    setLastFailedQuestion(null);
    setTimeout(() => textareaRef.current?.focus(), 50);
  };

  const handleProductSwitch = async (nextProduct: KMProductContextKey) => {
    if (nextProduct === productContext) return;
    setProductContext(nextProduct);
    const label = PRODUCT_OPTIONS.find((p) => p.key === nextProduct)?.label || nextProduct;
    if (selectedConversationId) {
      setContextNotice(`Switched retrieval context to ${label}. Conversation history preserved.`);
      try {
        await panelApi.patch(`/km/conversations/${selectedConversationId}/`, {
          product_context: nextProduct,
        });
        qc.invalidateQueries({ queryKey: ['km-conversations'] });
      } catch {
        // Silent; will also pass product_context on next turn
      }
    }
  };

  const runStreamingEndpoint = async (
    convId: number,
    endpointPath: 'ask' | 'regenerate',
    bodyPayload: Record<string, unknown>
  ) => {
    setIsGenerating(true);
    setStreamingContent('');
    setErrorBanner(null);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const csrfToken = await ensureCsrfToken();
      const response = await fetch(`${API_BASE_URL}/panel/km/conversations/${convId}/${endpointPath}/`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken ? { 'X-CSRFToken': csrfToken } : {}),
        },
        body: JSON.stringify({ ...bodyPayload, stream: true }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errTxt = await response.text();
        throw new Error(errTxt || `HTTP ${response.status}`);
      }

      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('text/event-stream') && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';
        let accumulated = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split('\n\n');
          buffer = events.pop() || '';
          for (const evt of events) {
            const dataLine = evt
              .split('\n')
              .find((l) => l.startsWith('data: '));
            if (!dataLine) continue;
            try {
              const parsed = JSON.parse(dataLine.slice(6));
              if (parsed.type === 'delta') {
                accumulated += parsed.delta;
                setStreamingContent(accumulated);
              }
            } catch {
              // Ignore partial chunk JSON edge cases
            }
          }
        }
      }

      setLastFailedQuestion(null);
      qc.invalidateQueries({ queryKey: ['km-conversations'] });
      await qc.invalidateQueries({ queryKey: ['km-conversation-detail', convId] });
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === 'AbortError') {
        await qc.invalidateQueries({ queryKey: ['km-conversation-detail', convId] });
      } else {
        setErrorBanner(
          `Assistant request failed: ${(err as { message?: string })?.message || 'Network or AI provider error'}`
        );
        if (typeof bodyPayload.question === 'string') {
          setLastFailedQuestion(bodyPayload.question);
        }
      }
    } finally {
      setIsGenerating(false);
      setStreamingContent('');
      setPendingUserQuestion(null);
      abortRef.current = null;
    }
  };

  const handleSend = async (explicitQuestion?: string) => {
    const q = (explicitQuestion ?? inputText).trim();
    if (!q || isGenerating) return;

    if (!explicitQuestion) {
      setInputText('');
    }
    setPendingUserQuestion(q);
    setErrorBanner(null);

    try {
      let targetConvId = selectedConversationId;
      if (!targetConvId) {
        const created = (
          await panelApi.post<KMConversation>('/km/conversations/', {
            title: q.slice(0, 72),
            product_context: productContext,
            language: languagePref,
          })
        ).data;
        targetConvId = created.id;
        setSelectedConversationId(created.id);
      }

      await runStreamingEndpoint(targetConvId, 'ask', {
        question: q,
        product_context: productContext,
      });
    } catch (err: unknown) {
      setIsGenerating(false);
      setPendingUserQuestion(null);
      setLastFailedQuestion(q);
      setErrorBanner(
        `Unable to start conversation: ${(err as { message?: string })?.message || 'Error'}`
      );
    }
  };

  const handleRegenerate = async () => {
    if (!selectedConversationId || isGenerating) return;
    await runStreamingEndpoint(selectedConversationId, 'regenerate', {
      product_context: productContext,
    });
  };

  const handleStopGeneration = () => {
    abortRef.current?.abort();
  };

  const handleCopyAnswer = (msg: KMConversationMessage) => {
    navigator.clipboard?.writeText(msg.content);
    setCopiedMsgId(msg.id);
    setTimeout(() => setCopiedMsgId(null), 1800);
  };

  // Group conversations into Pinned + Today + Previous 7 Days + Older
  const groupedConversations = useMemo(() => {
    const pinned: KMConversation[] = [];
    const today: KMConversation[] = [];
    const week: KMConversation[] = [];
    const older: KMConversation[] = [];

    const now = Date.now();
    const dayMs = 86400 * 1000;

    conversations.forEach((c) => {
      if (c.is_pinned) {
        pinned.push(c);
        return;
      }
      const age = now - new Date(c.updated_at).getTime();
      if (age < dayMs) today.push(c);
      else if (age < 7 * dayMs) week.push(c);
      else older.push(c);
    });
    return { pinned, today, week, older };
  }, [conversations]);

  const messages = activeConversation?.messages || [];
  const lastAssistantMsgId = [...messages].reverse().find((m) => m.role === 'assistant')?.id;
  const currentProductMeta = PRODUCT_OPTIONS.find((p) => p.key === productContext) || PRODUCT_OPTIONS[0];
  const dynamicSuggestions = suggestionsData?.suggestions || [];

  const renderConvItem = (conv: KMConversation) => {
    const active = selectedConversationId === conv.id;
    const isRenaming = renamingId === conv.id;
    return (
      <div
        key={conv.id}
        className={`group flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-lg text-xs cursor-pointer transition-colors ${
          active
            ? 'bg-blue-50 text-[#0062E3] font-medium'
            : 'text-slate-700 hover:bg-slate-100/80'
        }`}
        onClick={() => !isRenaming && handleSelectConversation(conv)}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-70" />
          {isRenaming ? (
            <input
              type="text"
              autoFocus
              value={renameText}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setRenameText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && renameText.trim()) {
                  renameMutation.mutate({ id: conv.id, title: renameText.trim() });
                } else if (e.key === 'Escape') {
                  setRenamingId(null);
                }
              }}
              onBlur={() => {
                if (renameText.trim() && renameText.trim() !== conv.title) {
                  renameMutation.mutate({ id: conv.id, title: renameText.trim() });
                } else {
                  setRenamingId(null);
                }
              }}
              className="w-full px-1.5 py-0.5 rounded border border-[#0062E3] bg-white text-slate-900 text-xs focus:outline-none"
            />
          ) : (
            <div className="min-w-0 flex-1">
              <span className="truncate block">{conv.title}</span>
              <span className="text-[10px] font-mono text-slate-400 truncate block">
                {conv.product_display}
              </span>
            </div>
          )}
        </div>

        {!isRenaming && (
          <div
            className="hidden group-hover:flex items-center gap-0.5 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                setRenamingId(conv.id);
                setRenameText(conv.title);
              }}
              className="p-1 rounded hover:bg-white text-slate-400 hover:text-slate-800"
              title="Rename"
            >
              <Edit3 className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => pinMutation.mutate({ id: conv.id, is_pinned: !conv.is_pinned })}
              className="p-1 rounded hover:bg-white text-slate-400 hover:text-[#0062E3]"
              title={conv.is_pinned ? 'Unpin' : 'Pin'}
            >
              {conv.is_pinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
            </button>
            <button
              type="button"
              onClick={() => deleteConvMutation.mutate(conv.id)}
              className="p-1 rounded hover:bg-white text-slate-400 hover:text-rose-600"
              title="Delete"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex h-[calc(100vh-112px)] min-h-[640px] bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
      {/* AREA 1: MINIMAL GPT-STYLE CONVERSATION SIDEBAR */}
      {sidebarOpen && (
        <aside className="w-64 lg:w-72 shrink-0 border-r border-slate-200 bg-slate-50/70 flex flex-col">
          <div className="p-3 border-b border-slate-200/80 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleNewChat}
                className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#0062E3] hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>New Chat</span>
              </button>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="p-2 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900"
                title="Collapse sidebar"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search conversations..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs focus:border-[#0062E3] focus:outline-none"
              />
            </div>
          </div>

          {/* Scrollable Pinned & Recent Conversations */}
          <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
            {groupedConversations.pinned.length > 0 && (
              <div className="space-y-1">
                <span className="px-2 text-[10px] font-mono uppercase text-slate-400 flex items-center gap-1">
                  <Pin className="w-2.5 h-2.5" /> Pinned
                </span>
                {groupedConversations.pinned.map(renderConvItem)}
              </div>
            )}

            {groupedConversations.today.length > 0 && (
              <div className="space-y-1">
                <span className="px-2 text-[10px] font-mono uppercase text-slate-400">Today</span>
                {groupedConversations.today.map(renderConvItem)}
              </div>
            )}

            {groupedConversations.week.length > 0 && (
              <div className="space-y-1">
                <span className="px-2 text-[10px] font-mono uppercase text-slate-400">Previous 7 Days</span>
                {groupedConversations.week.map(renderConvItem)}
              </div>
            )}

            {groupedConversations.older.length > 0 && (
              <div className="space-y-1">
                <span className="px-2 text-[10px] font-mono uppercase text-slate-400">Older</span>
                {groupedConversations.older.map(renderConvItem)}
              </div>
            )}

            {conversations.length === 0 && (
              <div className="p-4 text-center text-[11px] text-slate-400">
                {historySearch
                  ? 'No conversations matched.'
                  : 'Your conversations will appear here automatically.'}
              </div>
            )}
          </div>

          {/* Minimal Footer Links */}
          <div className="p-2.5 border-t border-slate-200/80 space-y-1 bg-white">
            <button
              type="button"
              onClick={() => setShowProductDrawer(true)}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#0062E3]" />
              <span>Product Knowledge</span>
            </button>

            {canManageKM && (
              <button
                type="button"
                onClick={() => onOpenKnowledgeAdmin('overview')}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-[#0062E3] transition-colors"
              >
                <Database className="w-3.5 h-3.5 text-[#0062E3]" />
                <span>Knowledge Management</span>
              </button>
            )}

            {canConfigureAI && (
              <button
                type="button"
                onClick={() => onOpenKnowledgeAdmin('ai-settings')}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <Settings className="w-3.5 h-3.5 text-slate-500" />
                <span>Settings</span>
              </button>
            )}
          </div>
        </aside>
      )}

      {/* AREA 2 & 3: MAIN CONVERSATION CANVAS + TOP PRODUCT CONTEXT SWITCHER */}
      <div className="flex-1 min-w-0 flex flex-col bg-white">
        {/* Top Product Switcher Header */}
        <header className="px-4 py-2.5 border-b border-slate-200/90 flex flex-wrap items-center justify-between gap-2 bg-white sticky top-0 z-10">
          <div className="flex items-center gap-2 overflow-x-auto">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 mr-1"
                title="Open sidebar"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            )}

            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {PRODUCT_OPTIONS.map((p) => {
                const active = productContext === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => handleProductSwitch(p.key)}
                    title={p.shortDesc}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-black text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <select
              aria-label="Language Preference"
              value={languagePref}
              onChange={(e) => setLanguagePref(e.target.value as 'auto' | 'en' | 'hi_en')}
              className="px-2 py-1 rounded-md border border-slate-200 bg-white text-[11px] text-slate-700"
            >
              <option value="auto">Auto (EN / Hinglish)</option>
              <option value="en">English</option>
              <option value="hi_en">Hinglish</option>
            </select>
            <div className="hidden xl:flex items-center gap-1.5 text-slate-400">
              <Sparkles className="w-3.5 h-3.5 text-[#0062E3]" />
              <span>KDR Knowledge Assistant</span>
            </div>
          </div>
        </header>

        {/* Scrollable Conversation Area */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
          {!selectedConversationId && !pendingUserQuestion ? (
            /* LARGE INITIAL WELCOME SCREEN */
            <div className="max-w-3xl mx-auto h-full flex flex-col items-center justify-center text-center space-y-6 py-8">
              <div className="space-y-2.5">
                <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 text-[#0062E3] flex items-center justify-center mx-auto">
                  <Sparkles className="w-6 h-6" />
                </div>
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                  Welcome to KDR Knowledge Assistant
                </h2>
                <p className="text-sm text-slate-500 max-w-xl mx-auto">
                  Ask anything about KDR products, services, features, pricing, technical configuration or business operations.
                </p>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-medium">
                  <Layers className="w-3 h-3 text-[#0062E3]" />
                  <span>Active Context: {currentProductMeta.label}</span>
                </div>
              </div>

              {/* Dynamic Knowledge-Driven Suggested Questions */}
              {dynamicSuggestions.length > 0 && (
                <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left pt-2">
                  {dynamicSuggestions.map((item, idx) => (
                    <button
                      key={`${item.question}-${idx}`}
                      type="button"
                      onClick={() => handleSend(item.question)}
                      className="p-3.5 rounded-xl border border-slate-200 hover:border-[#0062E3] hover:bg-blue-50/40 transition-all group"
                    >
                      <span className="text-[10px] font-mono uppercase text-[#0062E3] block mb-1">
                        {item.category}
                      </span>
                      <span className="text-xs font-medium text-slate-800 group-hover:text-slate-950 block">
                        {item.question}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* ACTIVE CONVERSATION MESSAGES */
            <div className="max-w-3xl mx-auto space-y-6 pb-4">
              {contextNotice && (
                <div className="px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-[11px] text-[#0062E3] text-center font-medium">
                  {contextNotice}
                </div>
              )}

              {messages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[82%] rounded-2xl rounded-tr-sm bg-[#0062E3] text-white px-4 py-2.5 text-[13px] leading-relaxed shadow-xs">
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                      </div>
                    </div>
                  );
                }

                const isLastAssistant = msg.id === lastAssistantMsgId;
                return (
                  <div key={msg.id} className="flex items-start gap-3">
                    <div className="w-7 h-7 rounded-lg bg-black text-white flex items-center justify-center shrink-0 mt-0.5 text-[11px] font-bold">
                      K
                    </div>

                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-slate-400">
                        <span>{PRODUCT_OPTIONS.find((p) => p.key === msg.resolved_product)?.label || 'KDR Assistant'}</span>
                        {msg.intent && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 uppercase">
                            {msg.intent}
                          </span>
                        )}
                        {typeof msg.confidence_score === 'number' && msg.confidence_score > 0 && (
                          <span
                            className={`px-1.5 py-0.5 rounded border ${
                              msg.confidence_score >= 0.65
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {Math.round(msg.confidence_score * 100)}% Confidence
                          </span>
                        )}
                        {msg.escalated && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                            Escalation Logged
                          </span>
                        )}
                        {msg.confidence_status === 'no_match' && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                            No Verified Match
                          </span>
                        )}
                        {msg.confidence_status === 'unverified' && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                            Planned / Needs Confirmation
                          </span>
                        )}
                      </div>

                      <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl rounded-tl-sm px-4 py-3">
                        <KMMessageMarkdown content={msg.content} />
                      </div>

                      {/* Sources & Citations Pills */}
                      {msg.sources?.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-mono uppercase text-slate-400">Sources:</span>
                          {msg.sources.slice(0, 4).map((src, sIdx) => (
                            <span
                              key={`${src.source_type}-${src.source_id}-${sIdx}`}
                              className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] text-slate-600"
                              title={src.title}
                            >
                              {src.source_label || src.title}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Message Action Controls: Copy, Regenerate, Feedback */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] text-slate-500">
                        <button
                          type="button"
                          onClick={() => handleCopyAnswer(msg)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-100 hover:text-slate-900"
                          title="Copy response"
                        >
                          {copiedMsgId === msg.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>

                        {isLastAssistant && (
                          <button
                            type="button"
                            onClick={handleRegenerate}
                            disabled={isGenerating}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40"
                            title="Regenerate answer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Regenerate</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            feedbackMutation.mutate({ messageId: msg.id, rating: 'helpful' })
                          }
                          className={`p-1 rounded hover:bg-slate-100 ${
                            msg.user_feedback?.rating === 'helpful'
                              ? 'text-emerald-600 bg-emerald-50'
                              : 'text-slate-400 hover:text-emerald-600'
                          }`}
                          title="Helpful"
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setFeedbackCommentMsgId(msg.id);
                            setFeedbackCommentText('');
                          }}
                          className={`p-1 rounded hover:bg-slate-100 ${
                            msg.user_feedback?.rating === 'not_helpful'
                              ? 'text-rose-600 bg-rose-50'
                              : 'text-slate-400 hover:text-rose-600'
                          }`}
                          title="Not helpful"
                        >
                          <ThumbsDown className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Optional Feedback Comment Box */}
                      {feedbackCommentMsgId === msg.id && (
                        <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-2 text-xs">
                          <input
                            type="text"
                            value={feedbackCommentText}
                            onChange={(e) => setFeedbackCommentText(e.target.value)}
                            placeholder="What was missing or inaccurate? (Optional)"
                            className="flex-1 min-w-[200px] px-2.5 py-1 rounded border border-slate-200 bg-white"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              feedbackMutation.mutate({
                                messageId: msg.id,
                                rating: 'not_helpful',
                                comment: feedbackCommentText.trim(),
                              })
                            }
                            className="px-2.5 py-1 rounded bg-slate-900 text-white text-[11px] font-medium"
                          >
                            Submit Feedback
                          </button>
                          <button
                            type="button"
                            onClick={() => setFeedbackCommentMsgId(null)}
                            className="p-1 text-slate-400 hover:text-slate-700"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      {/* Follow-up Suggestions */}
                      {isLastAssistant && msg.suggested_followups?.length > 0 && !isGenerating && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {msg.suggested_followups.map((fq, fIdx) => (
                            <button
                              key={fIdx}
                              type="button"
                              onClick={() => handleSend(fq)}
                              className="px-2.5 py-1 rounded-full bg-white border border-slate-200 hover:border-[#0062E3] hover:text-[#0062E3] text-[11px] text-slate-600 transition-colors"
                            >
                              {fq}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Optimistic Pending User Question */}
              {pendingUserQuestion && !messages.some((m) => m.role === 'user' && m.content === pendingUserQuestion) && (
                <div className="flex justify-end">
                  <div className="max-w-[82%] rounded-2xl rounded-tr-sm bg-[#0062E3] text-white px-4 py-2.5 text-[13px] leading-relaxed shadow-xs">
                    <p className="whitespace-pre-wrap">{pendingUserQuestion}</p>
                  </div>
                </div>
              )}

              {/* Live Streaming Output */}
              {isGenerating && (
                <div className="flex items-start gap-3">
                  <div className="w-7 h-7 rounded-lg bg-black text-white flex items-center justify-center shrink-0 mt-0.5 text-[11px] font-bold">
                    K
                  </div>
                  <div className="flex-1 min-w-0 bg-slate-50/70 border border-slate-200/80 rounded-2xl rounded-tl-sm px-4 py-3">
                    {streamingContent ? (
                      <KMMessageMarkdown content={streamingContent} />
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#0062E3]" />
                        <span>Searching KDR Knowledge Base &amp; composing answer...</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Error & Retry Bar */}
              {errorBanner && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-2">
                  <span>{errorBanner}</span>
                  {lastFailedQuestion && (
                    <button
                      type="button"
                      onClick={() => handleSend(lastFailedQuestion)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-600 text-white font-medium shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Retry</span>
                    </button>
                  )}
                </div>
              )}

              <div ref={chatBottomRef} />
            </div>
          )}
        </div>

        {/* Sticky Bottom Multiline Input Composer */}
        <div className="px-4 sm:px-8 py-3 border-t border-slate-200/80 bg-white">
          <div className="max-w-3xl mx-auto">
            <div className="flex items-end gap-2 rounded-2xl border border-slate-300 bg-slate-50/70 focus-within:bg-white focus-within:border-[#0062E3] focus-within:ring-2 focus-within:ring-blue-100 p-2 transition-all">
              <textarea
                ref={textareaRef}
                rows={1}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={`Ask ${currentProductMeta.label} anything... (Enter to send, Shift+Enter for newline)`}
                className="flex-1 bg-transparent px-2 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none resize-none max-h-44"
              />

              {isGenerating ? (
                <button
                  type="button"
                  onClick={handleStopGeneration}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-semibold shrink-0"
                  title="Stop generating"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!inputText.trim()}
                  onClick={() => handleSend()}
                  className="p-2.5 rounded-xl bg-[#0062E3] hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white transition-colors shrink-0"
                  title="Send message"
                >
                  <Send className="w-4 h-4" />
                </button>
              )}
            </div>
            <p className="text-[10px] text-slate-400 text-center mt-1.5">
              Grounded in verified KDR Softwares knowledge. Verify unreleased roadmap items before external commitment.
            </p>
          </div>
        </div>
      </div>

      {/* READ-ONLY PRODUCT KNOWLEDGE QUICK PICKER MODAL */}
      {showProductDrawer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-lg bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 bg-black text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-blue-400" />
                <span className="text-xs font-semibold">KDR Product Knowledge Scopes</span>
              </div>
              <button
                type="button"
                onClick={() => setShowProductDrawer(false)}
                className="p-1 rounded hover:bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2">
              {PRODUCT_OPTIONS.map((p) => (
                <div
                  key={p.key}
                  className="p-3 rounded-lg border border-slate-200 flex items-center justify-between gap-3 hover:border-[#0062E3] hover:bg-blue-50/30"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900">{p.label}</div>
                    <div className="text-[11px] text-slate-500">{p.shortDesc}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      handleProductSwitch(p.key);
                      setShowProductDrawer(false);
                    }}
                    className="px-2.5 py-1 rounded-md bg-blue-50 text-[#0062E3] text-xs font-medium hover:bg-[#0062E3] hover:text-white transition-colors"
                  >
                    Ask About This
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

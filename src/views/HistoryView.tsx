import { useMemo, useState } from 'react';
import { ArrowUpRight, Search, Trash2 } from 'lucide-react';
import { api } from '../api';
import type { ConversationRecord, EngineeringAnalysisResult } from '../types';

interface HistoryViewProps {
  conversations: ConversationRecord[];
  analyses: EngineeringAnalysisResult[];
  loading: boolean;
  onOpenConversation: (conversationId: string) => void;
  onOpenAnalysis: (analysisId: string) => void;
  onHistoryChanged: () => void;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function HistoryView({
  conversations,
  analyses,
  loading,
  onOpenConversation,
  onOpenAnalysis,
  onHistoryChanged,
}: HistoryViewProps) {
  const [tab, setTab] = useState<'conversations' | 'analyses'>('conversations');
  const [query, setQuery] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filteredConversations = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        (c.equipmentTag ?? '').toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [conversations, query]);

  const filteredAnalyses = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return analyses;
    return analyses.filter(
      (a) =>
        a.input.equipmentTag.toLowerCase().includes(q) ||
        a.input.equipmentCategory.toLowerCase().includes(q) ||
        a.input.problemCategory.toLowerCase().includes(q) ||
        a.problemSummary.toLowerCase().includes(q)
    );
  }, [analyses, query]);

  const handleDelete = async (id: string, kind: 'conversation' | 'analysis') => {
    setDeletingId(id);
    try {
      if (kind === 'conversation') {
        await api.deleteConversation(id);
      } else {
        await api.deleteAnalysis(id);
      }
      setConfirmId(null);
      onHistoryChanged();
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-[#DCE4EC] bg-white">
        <div className="flex flex-col gap-4 border-b border-[#DCE4EC] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-xl font-semibold text-slate-900">
              Conversation & Analysis History
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Search and reopen logged AI Assistant Q&A sessions and structured engineering
              analyses.
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setTab('conversations');
                setConfirmId(null);
              }}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'conversations'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              AI Conversations ({conversations.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('analyses');
                setConfirmId(null);
              }}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'analyses'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Engineering Analyses ({analyses.length})
            </button>
          </div>
        </div>

        <div className="border-b border-[#DCE4EC] bg-slate-50 px-5 py-3">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                tab === 'conversations'
                  ? 'Filter conversations by keyword or equipment tag...'
                  : 'Filter analyses by tag, category, or summary...'
              }
              className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none"
            />
          </div>
        </div>

        {loading ? (
          <div className="px-6 py-10 text-sm text-slate-500">Loading history records...</div>
        ) : tab === 'conversations' ? (
          <div className="divide-y divide-slate-100">
            {filteredConversations.length === 0 ? (
              <div className="px-6 py-10 text-sm text-slate-500">
                No matching conversations found.
              </div>
            ) : (
              filteredConversations.map((conv) => (
                <div
                  key={conv.id}
                  className="flex flex-col gap-3 px-6 py-4 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-slate-900">{conv.title}</div>
                    <div className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
                      {formatDateTime(conv.updatedAt)} · {conv.messages.length} messages ·{' '}
                      {conv.selectedDocumentIds.length} documents in context
                    </div>
                    {conv.messages.length > 0 && (
                      <p className="mt-1.5 line-clamp-2 text-xs text-slate-600">
                        {conv.messages[conv.messages.length - 1].content}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenConversation(conv.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                    >
                      Resume
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>

                    {confirmId === conv.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={deletingId === conv.id}
                          onClick={() => handleDelete(conv.id, 'conversation')}
                          className="rounded bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmId(null)}
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-600"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmId(conv.id)}
                        className="rounded border border-[#DCE4EC] bg-white p-1.5 text-slate-500 hover:border-red-200 hover:text-red-700"
                        aria-label={`Delete ${conv.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredAnalyses.length === 0 ? (
              <div className="px-6 py-10 text-sm text-slate-500">
                No matching engineering analyses found.
              </div>
            ) : (
              filteredAnalyses.map((ana) => (
                <div
                  key={ana.id}
                  className="flex flex-col gap-3 px-6 py-4 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-slate-900">
                        {ana.input.equipmentTag}
                      </span>
                      <span className="text-xs text-slate-500">
                        · {ana.input.problemCategory} · {ana.input.equipmentCategory}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
                      {formatDateTime(ana.createdAt)} · {ana.possibleCauses.length} hypotheses ·{' '}
                      {ana.relevantTechnicalReferences.length} citations
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs text-slate-600">
                      {ana.problemSummary}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenAnalysis(ana.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                    >
                      View Report
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>

                    {confirmId === ana.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={deletingId === ana.id}
                          onClick={() => handleDelete(ana.id, 'analysis')}
                          className="rounded bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmId(null)}
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-600"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmId(ana.id)}
                        className="rounded border border-[#DCE4EC] bg-white p-1.5 text-slate-500 hover:border-red-200 hover:text-red-700"
                        aria-label={`Delete analysis for ${ana.input.equipmentTag}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </section>
    </div>
  );
}

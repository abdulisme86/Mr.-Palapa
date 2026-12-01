import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  FileCheck2,
  Loader2,
  Plus,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { api } from '../api';
import { PalapaBrandLogo } from '../components/PalapaBrandLogo';
import type {
  AssistantSettings,
  ConversationRecord,
  DocumentSummary,
  TelemetryDatasetRecord,
} from '../types';

interface AssistantViewProps {
  documents: DocumentSummary[];
  telemetryDatasets?: TelemetryDatasetRecord[];
  activeConversation: ConversationRecord | null;
  settings: AssistantSettings;
  pendingPrompt?: string | null;
  onConsumePendingPrompt?: () => void;
  onConversationUpdated: (conversation: ConversationRecord) => void;
  onNewConversation: () => void;
  onPreviewCitation: (
    documentId: string | undefined,
    documentName: string,
    pageNumber: number,
    chunkId?: string
  ) => void;
}

const STARTER_QUESTIONS = [
  'What are the documented operating limits and failure modes in the uploaded documents?',
  'What does the maintenance guide recommend checking first?',
  'Find the relevant inspection procedure in the uploaded document.',
  'Analyze this equipment issue using the uploaded technical documents.',
  'Find the maintenance history and open actions in the uploaded documents.',
];

export function AssistantView({
  documents,
  telemetryDatasets = [],
  activeConversation,
  settings,
  pendingPrompt,
  onConsumePendingPrompt,
  onConversationUpdated,
  onNewConversation,
  onPreviewCitation,
}: AssistantViewProps) {
  const processedDocs = documents.filter((d) => d.status === 'Processed');

  const [selectedDocIds, setSelectedDocIds] = useState<string[]>(() =>
    processedDocs.map((d) => d.id)
  );
  const [selectedTelemetryIds, setSelectedTelemetryIds] = useState<string[]>([]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedMessage, setLastFailedMessage] = useState<string | null>(null);
  const [showDocSelector, setShowDocSelector] = useState(false);

  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (pendingPrompt) {
      setInputText(pendingPrompt);
      if (telemetryDatasets.length > 0) {
        setSelectedTelemetryIds(telemetryDatasets.map((t) => t.id));
      }
      onConsumePendingPrompt?.();
    }
  }, [pendingPrompt, onConsumePendingPrompt, telemetryDatasets]);

  useEffect(() => {
    if (activeConversation?.selectedDocumentIds?.length) {
      setSelectedDocIds(activeConversation.selectedDocumentIds);
    } else if (selectedDocIds.length === 0 && processedDocs.length > 0) {
      setSelectedDocIds(processedDocs.map((d) => d.id));
    }
  }, [activeConversation?.id, documents.length]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConversation?.messages.length, sending]);

  const toggleDoc = (docId: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const handleSend = async (textOverride?: string) => {
    const trimmed = (textOverride ?? inputText).trim();
    if (!trimmed || sending) return;

    setSending(true);
    setError(null);
    setLastFailedMessage(null);
    if (!textOverride) {
      setInputText('');
    }

    try {
      const result = await api.sendAssistantMessage({
        conversationId: activeConversation?.id ?? null,
        message: trimmed,
        selectedDocumentIds: selectedDocIds,
        telemetryDatasetIds: selectedTelemetryIds,
        settings,
      });
      onConversationUpdated(result.conversation);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to receive AI response.');
      setLastFailedMessage(trimmed);
    } finally {
      setSending(false);
    }
  };

  const messages = activeConversation?.messages ?? [];

  return (
    <div className="flex h-[calc(100vh-8.5rem)] min-h-[560px] flex-col rounded-lg border border-[#DCE4EC] bg-white">
      {/* Assistant Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE4EC] px-5 py-3.5">
        <div className="min-w-0">
          <h1 className="truncate font-display text-base font-semibold text-slate-900">
            {activeConversation ? activeConversation.title : 'Mr. Palapa — Technical Document Assistant'}
          </h1>
          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {selectedDocIds.length} of {processedDocs.length} processed documents in context ·{' '}
            {settings.groundingMode === 'strict_document_first'
              ? 'Strict Document-First'
              : 'Hybrid Labeled Mode'}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowDocSelector((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <BookOpen className="h-3.5 w-3.5 text-cyan-700" />
            Document Scope ({selectedDocIds.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setLastFailedMessage(null);
              onNewConversation();
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#142B50] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#2776B9] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            New Session
          </button>
        </div>
      </div>

      {/* Collapsible Document Context Selector */}
      {showDocSelector && (
        <div className="border-b border-[#DCE4EC] bg-slate-50 px-5 py-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">
              Select Knowledge Hub Documents for Chunk Retrieval
            </span>
            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => setSelectedDocIds(processedDocs.map((d) => d.id))}
                className="font-medium text-cyan-700 hover:text-cyan-800"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={() => setSelectedDocIds([])}
                className="font-medium text-slate-500 hover:text-slate-700"
              >
                Clear
              </button>
            </div>
          </div>

          {processedDocs.length === 0 ? (
            <p className="text-xs text-slate-500">
              No processed documents available. Upload a technical PDF in Knowledge Hub first.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {processedDocs.map((doc) => {
                const checked = selectedDocIds.includes(doc.id);
                return (
                  <label
                    key={doc.id}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2 text-xs transition-colors ${
                      checked
                        ? 'border-cyan-600 bg-white text-slate-900'
                        : 'border-[#DCE4EC] bg-slate-100/60 text-slate-600'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDoc(doc.id)}
                      className="mt-0.5 rounded border-slate-300 text-cyan-600 focus:ring-cyan-600"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{doc.name}</span>
                      <span className="block text-slate-500 tabular-nums">
                        {doc.collection} · {doc.pageCount}p · {doc.chunkCount} chunks
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          )}

          {telemetryDatasets.length > 0 && (
            <div className="mt-3 border-t border-[#DCE4EC] pt-3">
              <div className="mb-1.5 text-xs font-semibold text-slate-700">
                Include Industrial Telemetry Context ({selectedTelemetryIds.length}/
                {telemetryDatasets.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {telemetryDatasets.map((ds) => {
                  const checked = selectedTelemetryIds.includes(ds.id);
                  return (
                    <label
                      key={ds.id}
                      className={`inline-flex cursor-pointer items-center gap-2 rounded border px-2.5 py-1.5 text-xs ${
                        checked
                          ? 'border-[#2776B9] bg-white text-[#142B50]'
                          : 'border-[#DCE4EC] bg-slate-100/60 text-slate-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedTelemetryIds((prev) =>
                            prev.includes(ds.id)
                              ? prev.filter((item) => item !== ds.id)
                              : [...prev, ds.id]
                          )
                        }
                        className="rounded border-slate-300 text-[#2776B9]"
                      />
                      <span>
                        {ds.name} ({ds.anomalies.length} anom)
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Message Thread */}
      <div className="flex-1 overflow-y-auto px-5 py-6">
        {messages.length === 0 ? (
          <div className="mx-auto max-w-3xl space-y-6 py-4">
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <PalapaBrandLogo variant="secondary" height={30} />
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Ask your technical documents
                </h2>
              </div>
              <p className="text-sm text-slate-600">
                Query equipment manuals, maintenance incident reports, and SOPs. Mr. Palapa runs
                hybrid semantic and lexical chunk retrieval, cites document names and page numbers,
                and separates documented facts from unconfirmed hypotheses.
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-500">
                Suggested Technical Queries
              </div>
              <div className="grid grid-cols-1 gap-2">
                {STARTER_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={sending}
                    onClick={() => handleSend(q)}
                    className="flex items-center justify-between gap-3 rounded-md border border-[#DCE4EC] bg-slate-50/70 px-4 py-3 text-left text-sm text-slate-800 transition-colors hover:border-cyan-600 hover:bg-white disabled:opacity-50"
                  >
                    <span>{q}</span>
                    <Send className="h-3.5 w-3.5 shrink-0 text-cyan-700" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-4xl space-y-6">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={msg.role === 'user' ? 'flex justify-end' : 'flex justify-start'}
              >
                {msg.role === 'user' ? (
                  <div className="max-w-2xl rounded-lg bg-[#142B50] px-4 py-3 text-sm leading-relaxed text-white">
                    {msg.content}
                  </div>
                ) : (
                  <div className="w-full space-y-4 rounded-lg border border-[#DCE4EC] bg-slate-50/50 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE4EC] pb-2.5">
                      <span className="font-display text-xs font-semibold text-[#142B50]">
                        Mr. Palapa Technical Response
                      </span>
                      <span className="font-mono text-xs text-slate-500 tabular-nums">
                        {msg.structured?.retrievalMode === 'hybrid'
                          ? 'Hybrid Vector+BM25 · '
                          : msg.structured?.retrievalMode === 'lexical_bm25'
                            ? 'BM25 Lexical · '
                            : ''}
                        {typeof msg.structured?.retrievedChunkCount === 'number'
                          ? `${msg.structured.retrievedChunkCount} chunks · `
                          : ''}
                        {msg.structured?.groundingStatus === 'insufficient_docs'
                          ? 'Insufficient Document Evidence'
                          : msg.structured?.groundingStatus === 'partial'
                            ? 'Partially Grounded'
                            : 'Document-Grounded'}
                      </span>
                    </div>

                    {msg.structured ? (
                      <div className="space-y-5 text-sm text-slate-800">
                        <div>
                          <div className="text-xs font-semibold text-slate-500">
                            01. Direct Technical Assessment
                          </div>
                          <p className="mt-1.5 leading-relaxed text-slate-900">
                            {msg.structured.directAnswer}
                          </p>
                        </div>

                        {msg.structured.documentEvidence.length > 0 && (
                          <div className="border-t border-[#DCE4EC] pt-4">
                            <div className="text-xs font-semibold text-slate-500">
                              02. Cited Technical References
                            </div>
                            <div className="mt-2 space-y-2.5">
                              {msg.structured.documentEvidence.map((cit, idx) => (
                                <div
                                  key={`${cit.documentName}-${cit.pageNumber}-${idx}`}
                                  className="rounded-md border border-[#DCE4EC] bg-white p-3"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onPreviewCitation(
                                          cit.documentId,
                                          cit.documentName,
                                          cit.pageNumber,
                                          cit.chunkId
                                        )
                                      }
                                      className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-cyan-700 hover:text-cyan-800 hover:underline text-left"
                                    >
                                      <FileCheck2 className="h-3.5 w-3.5 shrink-0" />
                                      <span>
                                        {cit.documentName} · Page {cit.pageNumber}
                                        {cit.chunkId ? ` (${cit.chunkId})` : ''}
                                      </span>
                                    </button>
                                  </div>
                                  <p className="mt-1.5 text-xs text-slate-700">
                                    “{cit.quotedFact}”
                                  </p>
                                  <p className="mt-1 text-xs text-slate-500">{cit.relevance}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {msg.structured.engineeringHypotheses.length > 0 && (
                          <div className="border-t border-[#DCE4EC] pt-4">
                            <div className="text-xs font-semibold text-slate-500">
                              03. Possible Causes (Unconfirmed Hypotheses)
                            </div>
                            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-800">
                              {msg.structured.engineeringHypotheses.map((hyp, idx) => (
                                <li key={idx}>{hyp}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {msg.structured.recommendedChecks.length > 0 && (
                          <div className="border-t border-[#DCE4EC] pt-4">
                            <div className="text-xs font-semibold text-slate-500">
                              04. Recommended Verification Checks
                            </div>
                            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-800">
                              {msg.structured.recommendedChecks.map((chk, idx) => (
                                <li key={idx}>{chk}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {msg.structured.informationGaps.length > 0 && (
                          <div className="border-t border-[#DCE4EC] pt-4">
                            <div className="text-xs font-semibold text-amber-800">
                              05. Missing / Unverified Information
                            </div>
                            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-700">
                              {msg.structured.informationGaps.map((gap, idx) => (
                                <li key={idx}>{gap}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div className="flex items-start gap-2.5 rounded-md border border-[#DCE4EC] bg-white p-3 text-xs text-slate-700">
                          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                          <div>
                            <span className="font-semibold text-slate-900">
                              Engineering Safety &amp; Validation Note:{' '}
                            </span>
                            {msg.structured.safetyAndValidationNote}
                          </div>
                        </div>

                        {((msg.structured.referencedStandards &&
                          msg.structured.referencedStandards.length > 0) ||
                          (msg.structured.graphContextUsed ?? 0) > 0) && (
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                            {(msg.structured.graphContextUsed ?? 0) > 0 && (
                              <span className="rounded border border-[#DCE4EC] bg-white px-2 py-0.5 font-mono text-[#142B50]">
                                Knowledge Graph: {msg.structured.graphContextUsed} entities matched
                              </span>
                            )}
                            {msg.structured.referencedStandards?.map((std) => (
                              <span
                                key={std}
                                className="rounded border border-[#DCE4EC] bg-white px-2 py-0.5 font-mono text-[#2776B9]"
                              >
                                Ref: {std}
                              </span>
                            ))}
                          </div>
                        )}

                        {msg.structured.followUpQuestions.length > 0 && (
                          <div className="border-t border-[#DCE4EC] pt-3">
                            <div className="mb-2 text-xs font-medium text-slate-500">
                              Follow-up Questions
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {msg.structured.followUpQuestions.map((fq, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  disabled={sending}
                                  onClick={() => handleSend(fq)}
                                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-left text-xs font-medium text-slate-700 transition-colors hover:border-cyan-600 hover:text-cyan-800 disabled:opacity-50"
                                >
                                  {fq}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-sm leading-relaxed text-slate-800">{msg.content}</p>
                    )}
                  </div>
                )}
              </div>
            ))}

            {sending && (
              <div className="flex items-center gap-3 rounded-lg border border-[#DCE4EC] bg-slate-50 px-4 py-3.5 text-sm text-slate-600">
                <Loader2 className="h-4 w-4 animate-spin text-cyan-700" />
                <span>
                  Retrieving indexed document chunks and generating structured technical response...
                </span>
              </div>
            )}

            {error && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                  <span>{error}</span>
                </div>
                {lastFailedMessage && (
                  <button
                    type="button"
                    onClick={() => handleSend(lastFailedMessage)}
                    className="rounded border border-red-300 bg-white px-3 py-1 text-xs font-medium text-red-800 hover:bg-red-100 whitespace-nowrap shrink-0"
                  >
                    Retry Query
                  </button>
                )}
              </div>
            )}

            <div ref={threadEndRef} />
          </div>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="border-t border-[#DCE4EC] bg-white px-5 py-3.5"
      >
        <div className="flex items-end gap-3">
          <textarea
            rows={2}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Ask Mr. Palapa..."
            aria-label="Ask Mr. Palapa..."
            className="min-h-[52px] flex-1 resize-none rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !inputText.trim()}
            className="inline-flex h-[44px] items-center gap-2 rounded-md bg-[#142B50] px-4 text-sm font-medium text-white transition-colors hover:bg-[#2776B9] disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Send className="h-4 w-4 text-cyan-400" />
            Send
          </button>
        </div>
      </form>
    </div>
  );
}

import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  FileUp,
  Loader2,
  Minus,
  Navigation,
  Paperclip,
  Pin,
  Send,
  ShieldAlert,
  Wrench,
  X,
} from 'lucide-react';
import type {
  ActiveEquipmentContext,
  ConversationRecord,
  DocumentSummary,
  NavSection,
} from '../../types';
import {
  buildEquipmentTroubleshootingPrompts,
  getContextualGreeting,
  type MrPalapaAnimationState,
  type MrPalapaMotionMode,
} from './MrPalapaAnimationController';

interface MrPalapaChatPanelProps {
  open: boolean;
  activeNav: NavSection;
  activeEquipmentContext?: ActiveEquipmentContext | null;
  animationState: MrPalapaAnimationState;
  processingMessage: string;
  motionMode: MrPalapaMotionMode;
  isMobile: boolean;
  documents: DocumentSummary[];
  selectedDocIds: string[];
  activeConversation: ConversationRecord | null;
  sending: boolean;
  error: string | null;
  lastFailedQuery: string | null;
  onToggleDocument: (docId: string) => void;
  onSelectAllDocuments: () => void;
  onClearDocuments: () => void;
  onSendMessage: (text: string) => void;
  onInputFocusOrType: () => void;
  onInputBlurEmpty: () => void;
  onToggleMotionMode: () => void;
  onMinimize: () => void;
  onClose: () => void;
  onOpenFullAssistant: () => void;
  onNavigateToKnowledge: () => void;
  onNavigateToAnalysis: () => void;
  onPreviewCitation: (
    documentId: string | undefined,
    documentName: string,
    pageNumber: number,
    chunkId?: string
  ) => void;
}

const QUICK_PROMPT_ACTIONS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Ask about a technical document',
    prompt:
      'Summarize the key technical specifications and inspection procedures from my uploaded documents.',
  },
  {
    label: 'Analyze an equipment problem',
    prompt:
      'Help me analyze an equipment problem using the uploaded troubleshooting guide and maintenance records.',
  },
  {
    label: 'Explain an engineering concept',
    prompt:
      'Explain the primary operating principles, thermal limits, or failure mechanisms described in the uploaded technical guides.',
  },
  {
    label: 'Find maintenance information',
    prompt:
      'Find the maintenance history and recommended inspection checks in the uploaded documents.',
  },
];

function renderFormattedText(text: string): ReactNode[] {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const trimmed = line.trim();
    const segments = line.split(/(\*\*[^*]+\*\*)/g);
    const renderedSegments = segments.map((seg, segIdx) => {
      if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
        return (
          <strong key={segIdx} className="font-semibold text-slate-900">
            {seg.slice(2, -2)}
          </strong>
        );
      }
      return <span key={segIdx}>{seg}</span>;
    });

    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      return (
        <div key={lineIdx} className="flex items-start gap-1.5 pl-1">
          <span aria-hidden="true" className="text-slate-400">
            •
          </span>
          <span>{renderedSegments}</span>
        </div>
      );
    }

    return (
      <p key={lineIdx} className={lineIdx > 0 ? 'mt-1.5' : undefined}>
        {renderedSegments}
      </p>
    );
  });
}

function getStateStatusText(
  animationState: MrPalapaAnimationState,
  processingMessage: string
): string {
  switch (animationState) {
    case 'thinking':
      return processingMessage;
    case 'listening':
      return 'Listening...';
    case 'success':
      return "Done! I've found the relevant information.";
    case 'error':
      return 'Unable to complete request — check details below';
    case 'speaking':
      return 'Response ready';
    default:
      return 'Your Intelligent Industrial Companion';
  }
}

export function MrPalapaChatPanel({
  open,
  activeNav,
  activeEquipmentContext,
  animationState,
  processingMessage,
  motionMode,
  isMobile,
  documents,
  selectedDocIds,
  activeConversation,
  sending,
  error,
  lastFailedQuery,
  onToggleDocument,
  onSelectAllDocuments,
  onClearDocuments,
  onSendMessage,
  onInputFocusOrType,
  onInputBlurEmpty,
  onToggleMotionMode,
  onMinimize,
  onClose,
  onOpenFullAssistant,
  onNavigateToKnowledge,
  onNavigateToAnalysis,
  onPreviewCitation,
}: MrPalapaChatPanelProps) {
  const [inputText, setInputText] = useState('');
  const [showAttachmentSelector, setShowAttachmentSelector] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  const processedDocs = documents.filter((d) => d.status === 'Processed');
  const messages = activeConversation?.messages ?? [];
  const equipmentPrompts =
    activeNav === 'analysis'
      ? buildEquipmentTroubleshootingPrompts(activeEquipmentContext, documents)
      : [];
  const activePromptList =
    equipmentPrompts.length > 0 ? equipmentPrompts : QUICK_PROMPT_ACTIONS;

  useEffect(() => {
    if (open) {
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 120);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    if (open) {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages.length, sending, error]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || sending) return;
    setInputText('');
    onSendMessage(trimmed);
  };

  return (
    <section
      role="dialog"
      aria-label="Mr. Palapa Interactive AI Assistance"
      className="fixed bottom-20 right-3 left-3 z-40 flex h-[min(520px,68dvh)] flex-col overflow-hidden rounded-xl border border-[#DCE4EC] bg-white shadow-2xl sm:left-auto sm:right-6 sm:bottom-24 sm:h-[min(540px,calc(100vh-7.5rem))] sm:w-[410px]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#234377] bg-[#142B50] px-4 py-3 text-white">
        <div className="flex min-w-0 items-center gap-2.5">
          <img
            src="/assets/aistudio/PhotoRoom-20261130_081402_67201f36.png"
            alt=""
            aria-hidden="true"
            className="h-8 w-8 shrink-0 rounded-full bg-[#1B3866] object-contain p-0.5"
          />
          <div className="min-w-0">
            <div className="font-display text-sm font-semibold text-white">Mr. Palapa</div>
            <div className="truncate text-[11px] text-[#45DDF5]">
              {getStateStatusText(animationState, processingMessage)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {activeNav !== 'assistant' && (
            <button
              type="button"
              onClick={onOpenFullAssistant}
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-sky-200 transition-colors hover:bg-slate-800 hover:text-white whitespace-nowrap"
              title="Open full AI Assistant view"
            >
              <span>Full View</span>
              <ArrowUpRight className="h-3 w-3" />
            </button>
          )}
          {!isMobile && (
            <button
              type="button"
              onClick={onToggleMotionMode}
              className="rounded p-1.5 text-slate-300 transition-colors hover:bg-slate-800 hover:text-cyan-300"
              title={
                motionMode === 'follow'
                  ? 'Dock Mr. Palapa to bottom-right corner'
                  : 'Allow Mr. Palapa to follow cursor when minimized'
              }
              aria-label="Toggle Mr. Palapa cursor follow mode"
            >
              {motionMode === 'follow' ? (
                <Pin className="h-3.5 w-3.5" />
              ) : (
                <Navigation className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onMinimize}
            className="rounded p-1.5 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
            title="Minimize Mr. Palapa"
            aria-label="Minimize Mr. Palapa"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
            title="Close Mr. Palapa"
            aria-label="Close Mr. Palapa"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Document Attachment / Context Scope Bar */}
      {showAttachmentSelector && (
        <div className="max-h-44 overflow-y-auto border-b border-slate-200 bg-slate-50 px-4 py-2.5">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-700 tabular-nums">
              Document Scope ({selectedDocIds.length}/{processedDocs.length})
            </span>
            <div className="flex items-center gap-2.5 text-[11px]">
              <button
                type="button"
                onClick={onSelectAllDocuments}
                className="font-medium text-cyan-700 hover:text-cyan-800"
              >
                All
              </button>
              <button
                type="button"
                onClick={onClearDocuments}
                className="font-medium text-slate-500 hover:text-slate-700"
              >
                None
              </button>
              <button
                type="button"
                onClick={onNavigateToKnowledge}
                className="inline-flex items-center gap-1 font-medium text-[#142B50] hover:underline"
              >
                <FileUp className="h-3 w-3" />
                Upload PDF
              </button>
            </div>
          </div>

          {processedDocs.length === 0 ? (
            <p className="text-[11px] text-slate-500">
              No processed documents uploaded yet. Upload a technical PDF in Knowledge Hub first.
            </p>
          ) : (
            <div className="space-y-1">
              {processedDocs.map((doc) => {
                const checked = selectedDocIds.includes(doc.id);
                return (
                  <label
                    key={doc.id}
                    className="flex cursor-pointer items-center gap-2 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-800"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleDocument(doc.id)}
                      className="rounded border-slate-300 text-cyan-600 focus:ring-cyan-600"
                    />
                    <span className="min-w-0 flex-1 truncate font-medium">{doc.name}</span>
                    <span className="shrink-0 font-mono text-[10px] text-slate-500 tabular-nums">
                      {doc.pageCount}p
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Messages Thread */}
      <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 p-4">
        {messages.length === 0 ? (
          <div className="space-y-3.5 rounded-lg border border-slate-200 bg-white p-4">
            <div className="space-y-1">
              <div className="font-display text-sm font-semibold text-slate-900">
                {getContextualGreeting(activeNav, activeEquipmentContext)}
              </div>
              <p className="text-xs leading-relaxed text-slate-600">
                Ask questions, explore technical knowledge, or get help with industrial engineering
                problems.
              </p>
              <div className="pt-0.5 text-[11px] text-slate-500 tabular-nums">
                {activeNav === 'analysis' && activeEquipmentContext?.equipmentTag
                  ? `Detected equipment: ${activeEquipmentContext.equipmentTag} · `
                  : ''}
                {selectedDocIds.length} of {processedDocs.length} processed documents ready
              </div>
            </div>

            <div className="space-y-1.5 border-t border-slate-100 pt-3">
              <div className="text-[11px] font-medium text-slate-500">
                {equipmentPrompts.length > 0 && activeEquipmentContext?.equipmentTag
                  ? `Troubleshooting Suggestions for ${activeEquipmentContext.equipmentTag}`
                  : 'Suggested Quick Prompts'}
              </div>
              {activePromptList.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  disabled={sending}
                  onClick={() => onSendMessage(item.prompt)}
                  className="flex w-full items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-medium text-slate-800 transition-colors hover:border-cyan-600 hover:bg-white disabled:opacity-50"
                >
                  <span>{item.label}</span>
                  <Send className="h-3 w-3 shrink-0 text-cyan-700" />
                </button>
              ))}
            </div>

            {activeNav !== 'analysis' && (
              <div className="border-t border-slate-100 pt-2.5">
                <button
                  type="button"
                  onClick={onNavigateToAnalysis}
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-cyan-800 hover:underline"
                >
                  <Wrench className="h-3 w-3" />
                  <span>Open Structured Engineering Analysis</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-lg bg-[#142B50] px-3.5 py-2.5 text-xs leading-relaxed text-white">
                    {msg.content}
                  </div>
                </div>
              );
            }

            const s = msg.structured;
            return (
              <div
                key={msg.id}
                className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3.5 text-xs text-slate-800"
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5">
                  <span className="font-display text-[11px] font-semibold text-[#142B50]">
                    Mr. Palapa
                  </span>
                  {s && (
                    <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                      {s.groundingStatus === 'insufficient_docs'
                        ? 'Insufficient Document Evidence'
                        : s.groundingStatus === 'partial'
                          ? 'Partially Grounded'
                          : 'Document-Grounded'}
                    </span>
                  )}
                </div>

                <div className="leading-relaxed text-slate-900">
                  {renderFormattedText(msg.content)}
                </div>

                {s?.documentEvidence && s.documentEvidence.length > 0 && (
                  <div className="space-y-1 border-t border-slate-100 pt-2">
                    <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                      <BookOpen className="h-3 w-3 text-cyan-700" />
                      <span>Document References</span>
                    </div>
                    <div className="flex flex-col gap-1">
                      {s.documentEvidence.map((ref, idx) => (
                        <button
                          key={`${msg.id}-ref-${idx}`}
                          type="button"
                          onClick={() =>
                            onPreviewCitation(
                              ref.documentId,
                              ref.documentName,
                              ref.pageNumber,
                              ref.chunkId
                            )
                          }
                          className="truncate text-left font-mono text-[11px] font-medium text-cyan-800 underline-offset-2 hover:underline"
                        >
                          {ref.documentName} · Page {ref.pageNumber}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {s?.engineeringHypotheses && s.engineeringHypotheses.length > 0 && (
                  <div className="space-y-1 border-t border-slate-100 pt-2">
                    <div className="text-[11px] font-semibold text-slate-600">
                      Possible Causes (Unconfirmed Hypotheses)
                    </div>
                    <ul className="list-disc space-y-1 pl-4 text-[11px] text-slate-700">
                      {s.engineeringHypotheses.slice(0, 3).map((hyp, idx) => (
                        <li key={idx}>{hyp}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {s?.recommendedChecks && s.recommendedChecks.length > 0 && (
                  <div className="space-y-1 border-t border-slate-100 pt-2">
                    <div className="text-[11px] font-semibold text-slate-600">
                      Recommended Verification Checks
                    </div>
                    <ul className="list-disc space-y-1 pl-4 text-[11px] text-slate-700">
                      {s.recommendedChecks.slice(0, 3).map((chk, idx) => (
                        <li key={idx}>{chk}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {s?.informationGaps && s.informationGaps.length > 0 && (
                  <div className="space-y-1 border-t border-slate-100 pt-2">
                    <div className="text-[11px] font-semibold text-amber-800">
                      Missing / Unverified Information
                    </div>
                    <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-slate-600">
                      {s.informationGaps.slice(0, 2).map((gap, idx) => (
                        <li key={idx}>{gap}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {s?.safetyAndValidationNote && (
                  <div className="flex items-start gap-1.5 rounded border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] text-slate-700">
                    <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>{s.safetyAndValidationNote}</span>
                  </div>
                )}

                {((s?.referencedStandards && s.referencedStandards.length > 0) ||
                  (s?.graphContextUsed ?? 0) > 0) && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-600">
                    {(s?.graphContextUsed ?? 0) > 0 && (
                      <span className="rounded border border-[#DCE4EC] bg-slate-50 px-1.5 py-0.5 font-mono text-[#142B50]">
                        Graph: {s?.graphContextUsed} nodes
                      </span>
                    )}
                    {s?.referencedStandards?.map((std) => (
                      <span
                        key={std}
                        className="rounded border border-[#DCE4EC] bg-slate-50 px-1.5 py-0.5 font-mono text-[#2776B9]"
                      >
                        {std}
                      </span>
                    ))}
                  </div>
                )}

                {s?.followUpQuestions && s.followUpQuestions.length > 0 && (
                  <div className="space-y-1 border-t border-slate-100 pt-2">
                    {s.followUpQuestions.slice(0, 2).map((fq, idx) => (
                      <button
                        key={`${msg.id}-fq-${idx}`}
                        type="button"
                        disabled={sending}
                        onClick={() => onSendMessage(fq)}
                        className="block w-full truncate rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-[11px] text-slate-700 transition-colors hover:border-cyan-600 hover:bg-white hover:text-slate-900 disabled:opacity-50"
                      >
                        {fq}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}

        {animationState === 'success' && !sending && !error && (
          <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
            <span>Done! I&apos;ve found the relevant information.</span>
          </div>
        )}

        {sending && (
          <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-700">
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-cyan-700" />
            <span>{processingMessage}</span>
          </div>
        )}

        {error && (
          <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-slate-800">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <div className="font-semibold text-slate-900">Assistance Required</div>
                <p className="mt-0.5 text-slate-700">{error}</p>
                <p className="mt-1 text-[11px] text-slate-600">
                  Next step: verify uploaded document availability in Knowledge Hub or retry your
                  question.
                </p>
              </div>
            </div>
            {lastFailedQuery && (
              <button
                type="button"
                onClick={() => onSendMessage(lastFailedQuery)}
                className="rounded border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-amber-100"
              >
                Retry Question
              </button>
            )}
          </div>
        )}

        <div ref={threadEndRef} />
      </div>

      {/* Live Equipment Context Suggestions Strip when viewing an equipment tag in Engineering Analysis */}
      {messages.length > 0 &&
        equipmentPrompts.length > 0 &&
        activeEquipmentContext?.equipmentTag && (
          <div className="border-t border-slate-200 bg-slate-50 px-3 py-2">
            <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
              <span className="truncate font-semibold text-[#142B50]">
                Troubleshooting {activeEquipmentContext.equipmentTag}
              </span>
              {activeEquipmentContext.problemCategory && (
                <span className="shrink-0 text-slate-500">
                  {activeEquipmentContext.problemCategory}
                </span>
              )}
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              {equipmentPrompts.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  disabled={sending}
                  onClick={() => onSendMessage(item.prompt)}
                  className="shrink-0 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:border-cyan-600 hover:text-cyan-900 disabled:opacity-50 whitespace-nowrap"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}

      {/* Primary Chat Composer: "Ask Mr. Palapa..." */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-1.5 border-t border-slate-200 bg-white p-3"
      >
        <button
          type="button"
          onClick={() => setShowAttachmentSelector((v) => !v)}
          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border transition-colors ${
            showAttachmentSelector
              ? 'border-cyan-600 bg-cyan-50 text-cyan-800'
              : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
          title="Select documents in context"
          aria-label="Select technical documents for Mr. Palapa"
        >
          <Paperclip className="h-4 w-4" />
        </button>

        <input
          ref={inputRef}
          type="text"
          value={inputText}
          onFocus={onInputFocusOrType}
          onBlur={() => {
            if (!inputText.trim()) onInputBlurEmpty();
          }}
          onChange={(e) => {
            setInputText(e.target.value);
            onInputFocusOrType();
          }}
          placeholder="Ask Mr. Palapa..."
          aria-label="Ask Mr. Palapa..."
          className="min-w-0 flex-1 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:border-cyan-600 focus:bg-white focus:outline-none"
        />

        <button
          type="submit"
          disabled={!inputText.trim() || sending}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-[#142B50] px-3 text-xs font-medium text-white transition-colors hover:bg-[#2776B9] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
        >
          <Send className="h-3.5 w-3.5 text-cyan-400" />
          <span>Send</span>
        </button>
      </form>
    </section>
  );
}

import { ArrowRight, FileUp, MessageSquareText } from 'lucide-react';
import { PalapaBrandLogo } from '../components/PalapaBrandLogo';
import type { DashboardData, NavSection } from '../types';

interface DashboardViewProps {
  data: DashboardData | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onNavigate: (section: NavSection) => void;
  onOpenConversation: (conversationId: string) => void;
  onOpenAnalysis: (analysisId: string) => void;
  onOpenPreferences: () => void;
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function DashboardView({
  data,
  loading,
  error,
  onRetry,
  onNavigate,
  onOpenConversation,
  onOpenAnalysis,
  onOpenPreferences,
}: DashboardViewProps) {
  return (
    <div className="space-y-6">
      {/* Welcome & Product Positioning */}
      <section className="rounded-lg border border-[#DCE4EC] bg-white p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-3xl space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <PalapaBrandLogo variant="primary" height={42} />
              <span className="text-xs font-medium text-slate-500">· By VALNUSA</span>
            </div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#142B50] sm:text-3xl [text-wrap:balance]">
              Engineering knowledge and structured problem analysis
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
              PALAPA is an AI-powered Industrial Intelligence Platform that connects engineering
              knowledge, industrial data, intelligent analysis, and human expertise to solve
              complex industrial challenges.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="inline-flex items-center gap-2 rounded-md bg-[#142B50] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#2776B9] focus-visible:outline-2 focus-visible:outline-[#2776B9] whitespace-nowrap shrink-0"
            >
              <MessageSquareText className="h-4 w-4 text-[#45DDF5]" />
              Ask Mr. Palapa
            </button>
            <button
              type="button"
              onClick={() => onNavigate('knowledge')}
              className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-cyan-600 whitespace-nowrap shrink-0"
            >
              <FileUp className="h-4 w-4 text-slate-600" />
              Upload Technical Document
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div className="flex items-center justify-between gap-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span>{error}</span>
          <button
            type="button"
            onClick={onRetry}
            className="rounded border border-red-300 bg-white px-3 py-1 text-xs font-medium text-red-800 hover:bg-red-100 whitespace-nowrap shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* 4-Column Live Workspace State Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-[#DCE4EC] bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Total Uploaded Documents</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {loading ? '—' : data?.stats.totalDocuments ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {loading
              ? 'Loading document store...'
              : (data?.stats.totalDocuments ?? 0) === 0
                ? 'No data available'
                : `${data?.stats.failedDocuments ?? 0} failed extraction`}
          </div>
        </div>

        <div className="rounded-lg border border-[#DCE4EC] bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Processed Documents</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {loading ? '—' : data?.stats.processedDocuments ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {loading
              ? 'Loading indexed chunks...'
              : (data?.stats.processedDocuments ?? 0) === 0
                ? 'No data available'
                : `${data?.stats.totalPages ?? 0} pages · ${data?.stats.totalChunks ?? 0} indexed chunks`}
          </div>
        </div>

        <div className="rounded-lg border border-[#DCE4EC] bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Engineering Cases</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {loading ? '—' : data?.stats.analysisCount ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {loading
              ? 'Loading engineering cases...'
              : (data?.stats.analysisCount ?? 0) === 0
                ? 'No data available'
                : '9-section structured diagnostic reports'}
          </div>
        </div>

        <div className="rounded-lg border border-[#DCE4EC] bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Saved Conversations</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {loading ? '—' : data?.stats.conversationCount ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {!loading && (data?.stats.conversationCount ?? 0) === 0 ? (
              <span>
                No data available ·{' '}
                <button
                  type="button"
                  onClick={onOpenPreferences}
                  className="text-cyan-700 hover:underline"
                >
                  Storage settings
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={onOpenPreferences}
                className="text-cyan-700 hover:underline"
              >
                Local server JSON persistence
              </button>
            )}
          </div>
        </div>
      </section>

      {!loading &&
        ((data?.stats.knowledgeNodeCount ?? 0) > 0 ||
          (data?.stats.pidExtractionCount ?? 0) > 0 ||
          (data?.stats.telemetryDatasetCount ?? 0) > 0) && (
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => onNavigate('knowledge')}
              className="rounded-lg border border-[#DCE4EC] bg-white px-5 py-3.5 text-left transition-colors hover:border-[#2776B9]"
            >
              <div className="text-xs font-medium text-slate-500">Knowledge Graph Entities</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#142B50] tabular-nums">
                {data?.stats.knowledgeNodeCount ?? 0}{' '}
                <span className="text-xs font-normal text-slate-500">
                  nodes · {data?.stats.knowledgeEdgeCount ?? 0} edges
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('knowledge')}
              className="rounded-lg border border-[#DCE4EC] bg-white px-5 py-3.5 text-left transition-colors hover:border-[#2776B9]"
            >
              <div className="text-xs font-medium text-slate-500">P&amp;ID Extractions</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#142B50] tabular-nums">
                {data?.stats.pidExtractionCount ?? 0}{' '}
                <span className="text-xs font-normal text-slate-500">drawings structured</span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('analysis')}
              className="rounded-lg border border-[#DCE4EC] bg-white px-5 py-3.5 text-left transition-colors hover:border-[#2776B9]"
            >
              <div className="text-xs font-medium text-slate-500">Telemetry Datasets</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#142B50] tabular-nums">
                {data?.stats.telemetryDatasetCount ?? 0}{' '}
                <span className="text-xs font-normal text-slate-500">sensor logs analyzed</span>
              </div>
            </button>
          </section>
        )}

      {/* Two-Column Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recent Engineering Cases */}
        <section className="rounded-lg border border-[#DCE4EC] bg-white">
          <div className="flex items-center justify-between border-b border-[#DCE4EC] px-6 py-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Recent Engineering Cases
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('analysis')}
              className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 hover:text-cyan-800 whitespace-nowrap shrink-0"
            >
              Open Workspace
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {loading && (
              <div className="px-6 py-8 text-sm text-slate-500">
                Loading recent engineering cases...
              </div>
            )}
            {!loading && (!data || data.recentAnalyses.length === 0) && (
              <div className="px-6 py-8 text-sm text-slate-500">
                <div className="font-medium text-slate-700">No data available</div>
                <p className="mt-1 text-xs text-slate-500">
                  Run a structured investigation in Engineering Analysis to view cases here.
                </p>
              </div>
            )}
            {!loading &&
              data?.recentAnalyses.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenAnalysis(item.id)}
                  className="block w-full px-6 py-4 text-left transition-colors hover:bg-slate-50"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-sm font-semibold text-slate-900">
                      {item.equipmentTag}
                    </span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {formatShortDate(item.createdAt)}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {item.problemCategory} · {item.equipmentCategory} · {item.hypothesisCount} hypotheses · {item.referenceCount} citations
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-700">
                    {item.problemSummary}
                  </p>
                </button>
              ))}
          </div>
        </section>

        {/* Recent Conversations */}
        <section className="rounded-lg border border-[#DCE4EC] bg-white">
          <div className="flex items-center justify-between border-b border-[#DCE4EC] px-6 py-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Recent Conversations
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 hover:text-cyan-800 whitespace-nowrap shrink-0"
            >
              View History
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {loading && (
              <div className="px-6 py-8 text-sm text-slate-500">
                Loading recent conversations...
              </div>
            )}
            {!loading && (!data || data.recentConversations.length === 0) && (
              <div className="px-6 py-8 text-sm text-slate-500">
                <div className="font-medium text-slate-700">No data available</div>
                <p className="mt-1 text-xs text-slate-500">
                  Ask Mr. Palapa a technical question to log conversations here.
                </p>
              </div>
            )}
            {!loading &&
              data?.recentConversations.map((conv) => (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => onOpenConversation(conv.id)}
                  className="block w-full px-6 py-4 text-left transition-colors hover:bg-slate-50"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate text-sm font-medium text-slate-900">
                      {conv.title}
                    </span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                      {formatShortDate(conv.updatedAt)}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-500 tabular-nums">
                    {conv.messageCount} messages · {conv.documentCount} documents in scope
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                    {conv.preview}
                  </p>
                </button>
              ))}
          </div>
        </section>
      </div>
    </div>
  );
}

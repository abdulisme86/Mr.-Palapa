import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, FileText, Search, X } from 'lucide-react';
import { api } from '../api';
import type { DocumentChunk, DocumentDetail } from '../types';

interface DocumentPreviewModalProps {
  documentId: string | null;
  initialPage?: number;
  initialChunkId?: string;
  onClose: () => void;
}

export function DocumentPreviewModal({
  documentId,
  initialPage = 1,
  initialChunkId,
  onClose,
}: DocumentPreviewModalProps) {
  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [chunks, setChunks] = useState<DocumentChunk[]>([]);
  const [viewMode, setViewMode] = useState<'pages' | 'chunks'>('pages');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activePage, setActivePage] = useState(initialPage);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!documentId) {
      setDoc(null);
      setChunks([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setActivePage(initialPage);
    setSearchQuery('');
    setViewMode(initialChunkId ? 'chunks' : 'pages');

    api
      .getDocumentDetail(documentId)
      .then((res) => {
        if (!cancelled) {
          setDoc(res.document);
          setChunks(res.chunks ?? []);
          const maxPage = res.document.pages.length || 1;
          setActivePage(Math.min(Math.max(1, initialPage), maxPage));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load document preview.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [documentId, initialPage, initialChunkId]);

  const matchingPages = useMemo(() => {
    if (!doc || !searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase();
    return doc.pages.filter((p) => p.text.toLowerCase().includes(q)).map((p) => p.pageNumber);
  }, [doc, searchQuery]);

  const filteredChunks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return chunks;
    return chunks.filter(
      (c) =>
        c.text.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        `page ${c.pageNumber}`.includes(q)
    );
  }, [chunks, searchQuery]);

  if (!documentId) return null;

  const currentPageData = doc?.pages.find((p) => p.pageNumber === activePage) ?? doc?.pages[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Technical Document Preview"
    >
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-[#142B50] px-6 py-4 text-white">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-sky-300">
              <FileText className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {doc
                  ? `${doc.collection} · ${doc.fileName} · ${chunks.length} indexed chunks`
                  : 'Loading Document'}
              </span>
            </div>
            <h2 className="mt-1 truncate font-display text-base font-semibold text-white">
              {doc?.name ?? 'Technical Document Preview'}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {doc && doc.status === 'Processed' && (
              <a
                href={`/api/documents/${encodeURIComponent(doc.id)}/download`}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-600 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Download PDF
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-400"
              aria-label="Close document preview"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {loading && (
          <div className="flex-1 p-8 text-sm text-slate-500">
            Loading extracted document pages and chunks...
          </div>
        )}

        {error && (
          <div className="m-6 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {error}
          </div>
        )}

        {!loading && !error && doc && (
          <>
            {/* Search, View Mode & Page Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-6 py-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1 rounded-md bg-slate-200/70 p-1">
                  <button
                    type="button"
                    onClick={() => setViewMode('pages')}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      viewMode === 'pages'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Extracted Pages ({doc.pages.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('chunks')}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      viewMode === 'chunks'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Indexed Chunks ({chunks.length})
                  </button>
                </div>

                <div className="relative min-w-[200px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      viewMode === 'pages' ? 'Search pages...' : 'Filter indexed chunks...'
                    }
                    className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none"
                  />
                </div>
              </div>

              {viewMode === 'pages' && searchQuery.trim() && (
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <span>
                    {matchingPages.length > 0
                      ? `Matches on page${matchingPages.length > 1 ? 's' : ''}:`
                      : 'No matches'}
                  </span>
                  {matchingPages.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setActivePage(p)}
                      className={`rounded px-2 py-0.5 font-mono text-xs tabular-nums transition-colors ${
                        activePage === p
                          ? 'bg-[#142B50] text-white'
                          : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      p.{p}
                    </button>
                  ))}
                </div>
              )}

              {viewMode === 'pages' && doc.pages.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={activePage <= 1}
                    onClick={() => setActivePage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <span className="font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                    Page {activePage} / {doc.pages.length}
                  </span>
                  <button
                    type="button"
                    disabled={activePage >= doc.pages.length}
                    onClick={() => setActivePage((p) => Math.min(doc.pages.length, p + 1))}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5">
              {doc.status === 'Failed' ? (
                <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-900">
                  <p className="font-semibold">Text Extraction Failed</p>
                  <p className="mt-1 text-xs text-red-700">
                    {doc.errorMessage || 'Document could not be parsed into readable text.'}
                  </p>
                </div>
              ) : viewMode === 'pages' ? (
                currentPageData ? (
                  <div>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 text-xs text-slate-500">
                      <span className="font-mono tabular-nums">
                        Document ID: {doc.id} · Page {currentPageData.pageNumber} of {doc.pageCount}
                      </span>
                      <span className="font-mono tabular-nums">
                        {currentPageData.text.length.toLocaleString()} characters
                      </span>
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-800">
                      {currentPageData.text}
                    </pre>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">No extracted page content available.</p>
                )
              ) : (
                <div className="space-y-3">
                  {filteredChunks.length === 0 ? (
                    <p className="text-sm text-slate-500">No matching chunks found.</p>
                  ) : (
                    filteredChunks.map((chunk) => {
                      const isHighlighted =
                        (initialChunkId && chunk.id === initialChunkId) ||
                        (!initialChunkId && chunk.pageNumber === initialPage);
                      return (
                        <div
                          key={chunk.id}
                          className={`rounded-md border p-4 ${
                            isHighlighted
                              ? 'border-cyan-600 bg-cyan-50/30'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 font-mono text-xs text-slate-500 tabular-nums">
                            <span className="font-semibold text-slate-800">
                              {chunk.id} · Page {chunk.pageNumber} · Chunk #{chunk.chunkIndex}
                            </span>
                            <span>
                              Doc: {chunk.documentId} · {chunk.charCount} chars
                            </span>
                          </div>
                          <pre className="mt-2.5 whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-800">
                            {chunk.text}
                          </pre>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {/* Page Quick Strip */}
            {viewMode === 'pages' && doc.pages.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto border-t border-slate-200 bg-slate-50 px-6 py-2.5">
                <span className="mr-2 text-xs font-medium text-slate-500 whitespace-nowrap">
                  Pages:
                </span>
                {doc.pages.map((p) => (
                  <button
                    key={p.pageNumber}
                    type="button"
                    onClick={() => setActivePage(p.pageNumber)}
                    className={`rounded px-2.5 py-1 font-mono text-xs tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                      p.pageNumber === activePage
                        ? 'bg-[#142B50] text-white'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {p.pageNumber}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

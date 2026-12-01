import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  FileUp,
  GitCompareArrows,
  Loader2,
  Search,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import { KnowledgeGraphPanel } from '../components/knowledge/KnowledgeGraphPanel';
import { PidToGraphPanel } from '../components/knowledge/PidToGraphPanel';
import { SatriaReferenceCatalogPanel } from '../components/knowledge/SatriaReferenceCatalogPanel';
import type {
  DocumentCollection,
  DocumentComparisonResult,
  DocumentSummary,
  EngineeringDiscipline,
  KnowledgeGraphEdge,
  KnowledgeGraphNode,
  PidExtractionRecord,
} from '../types';

interface KnowledgeHubViewProps {
  documents: DocumentSummary[];
  knowledgeGraph: { nodes: KnowledgeGraphNode[]; edges: KnowledgeGraphEdge[] };
  pidExtractions: PidExtractionRecord[];
  loading: boolean;
  onDocumentsChanged: () => void;
  onPreviewDocument: (documentId: string, page?: number) => void;
}

const FILTER_COLLECTIONS: Array<'All' | DocumentCollection> = [
  'All',
  'Equipment Manuals',
  'Technical Datasheets',
  'Maintenance Reports',
  'SOP & Work Instructions',
  'Inspection Reports',
  'P&ID',
  'PFD',
  'Engineering Drawings',
  'Electrical & Control Diagrams',
  'Technical Specifications',
  'Engineering Reports',
  'Standards & Codes',
];

const UPLOAD_COLLECTIONS: DocumentCollection[] = FILTER_COLLECTIONS.filter(
  (c): c is DocumentCollection => c !== 'All'
);

const DISCIPLINES: EngineeringDiscipline[] = [
  'Multidisciplinary Engineering',
  'Mechanical Engineering',
  'Electrical Engineering',
  'Instrumentation Engineering',
  'Chemical Engineering',
  'Process Engineering',
  'Industrial Engineering',
  'Control Systems Engineering',
  'Energy Engineering',
  'Civil & Structural Engineering',
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function isSupportedEngineeringFile(fileName: string): boolean {
  return /\.(pdf|png|jpe?g|webp|txt|md)$/i.test(fileName);
}

export function KnowledgeHubView({
  documents,
  knowledgeGraph,
  pidExtractions,
  loading,
  onDocumentsChanged,
  onPreviewDocument,
}: KnowledgeHubViewProps) {
  const [activeTab, setActiveTab] = useState<'documents' | 'graph' | 'pid' | 'reference'>(
    'documents'
  );
  const [selectedCollection, setSelectedCollection] = useState<'All' | DocumentCollection>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Upload state
  const [uploadCollection, setUploadCollection] =
    useState<DocumentCollection>('Equipment Manuals');
  const [uploadDiscipline, setUploadDiscipline] = useState<EngineeringDiscipline>(
    'Multidisciplinary Engineering'
  );
  const [equipmentCategory, setEquipmentCategory] = useState('');
  const [equipmentTag, setEquipmentTag] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadFeedback, setUploadFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Cross-document comparison state
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const [comparisonResult, setComparisonResult] = useState<DocumentComparisonResult | null>(null);
  const [compareError, setCompareError] = useState<string | null>(null);

  // Inline delete confirm state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      if (selectedCollection !== 'All' && doc.collection !== selectedCollection) {
        return false;
      }
      if (!q) return true;
      return (
        doc.id.toLowerCase().includes(q) ||
        doc.name.toLowerCase().includes(q) ||
        doc.fileName.toLowerCase().includes(q) ||
        doc.collection.toLowerCase().includes(q) ||
        (doc.equipmentCategory ?? '').toLowerCase().includes(q) ||
        (doc.equipmentTag ?? '').toLowerCase().includes(q) ||
        (doc.extractedTags ?? []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [documents, selectedCollection, searchQuery]);

  const handleFileSelect = (file: File | null) => {
    if (!file) return;
    setUploadFeedback(null);
    if (!isSupportedEngineeringFile(file.name)) {
      setUploadFeedback({
        type: 'error',
        message:
          'Unsupported file format. Supported formats: PDF (.pdf), Drawing Images (.png, .jpg, .jpeg, .webp), and Text/Markdown (.txt, .md).',
      });
      return;
    }
    setSelectedFile(file);
  };

  const handleUpload = async () => {
    if (!selectedFile || uploading) return;
    setUploading(true);
    setUploadFeedback(null);

    try {
      const result = await api.uploadPdf({
        file: selectedFile,
        collection: uploadCollection,
        equipmentCategory: equipmentCategory.trim() || undefined,
        equipmentTag: equipmentTag.trim() || undefined,
        discipline: uploadDiscipline,
      });

      onDocumentsChanged();
      setSelectedFile(null);
      setEquipmentCategory('');
      setEquipmentTag('');
      if (fileInputRef.current) fileInputRef.current.value = '';

      if (result.extractionFailed) {
        setUploadFeedback({
          type: 'error',
          message: `Uploaded "${result.document.fileName}", but extraction failed: ${
            result.error || 'No extractable text layer found.'
          }`,
        });
      } else {
        const ocrNote =
          result.document.extractionMethod === 'gemini_multimodal_ocr'
            ? ' via multimodal OCR'
            : '';
        setUploadFeedback({
          type: 'success',
          message: `Processed "${result.document.name}"${ocrNote} (${result.document.pageCount} pages, ${result.chunkCount ?? result.document.chunkCount} chunks indexed, ${result.document.charCount.toLocaleString()} characters).`,
        });
      }
    } catch (err) {
      setUploadFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Document upload failed.',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleToggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev.slice(-4), id]
    );
  };

  const handleRunComparison = async () => {
    if (compareIds.length < 2 || comparing) return;
    setComparing(true);
    setCompareError(null);
    try {
      const res = await api.compareDocuments(compareIds);
      setComparisonResult(res.comparison);
    } catch (err) {
      setCompareError(err instanceof Error ? err.message : 'Document comparison failed.');
    } finally {
      setComparing(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await api.deleteDocument(id);
      setConfirmDeleteId(null);
      setCompareIds((prev) => prev.filter((item) => item !== id));
      onDocumentsChanged();
    } catch (err) {
      setUploadFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to delete document.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const totalChunks = documents.reduce((sum, d) => sum + (d.chunkCount || 0), 0);

  return (
    <div className="space-y-6">
      {/* Knowledge Hub Sub-Module Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#DCE4EC] bg-white px-5 py-3">
        <div className="flex flex-wrap items-center gap-1 rounded bg-slate-100 p-1">
          {[
            { id: 'documents', label: `Documents & Drawings (${documents.length})` },
            { id: 'graph', label: `Knowledge Graph (${knowledgeGraph.nodes.length})` },
            { id: 'pid', label: `P&ID → Graph (${pidExtractions.length})` },
            { id: 'reference', label: 'Reference & Standards' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-[#142B50] text-white'
                  : 'text-slate-700 hover:bg-white hover:text-[#142B50]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="font-mono text-xs text-slate-500 tabular-nums">
          {documents.filter((d) => d.status === 'Processed').length} processed · {totalChunks}{' '}
          chunks · {knowledgeGraph.nodes.length} graph nodes
        </div>
      </div>

      {activeTab === 'graph' && (
        <KnowledgeGraphPanel
          nodes={knowledgeGraph.nodes}
          edges={knowledgeGraph.edges}
          documents={documents}
          onGraphUpdated={onDocumentsChanged}
        />
      )}

      {activeTab === 'pid' && (
        <PidToGraphPanel
          documents={documents}
          pidExtractions={pidExtractions}
          onPidChanged={onDocumentsChanged}
        />
      )}

      {activeTab === 'reference' && <SatriaReferenceCatalogPanel />}

      {activeTab === 'documents' && (
        <>
          {/* Header & Upload Panel */}
          <section className="rounded-lg border border-[#DCE4EC] bg-white p-6">
            <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h1 className="font-display text-xl font-semibold text-slate-900">
                  Technical Knowledge Hub
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Pipeline: PDF / Drawing / Text upload → native extraction or multimodal OCR →
                  chunking → vector &amp; lexical indexing → Knowledge Graph sync.
                </p>
              </div>
              <div className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                {documents.filter((d) => d.status === 'Processed').length} processed ·{' '}
                {totalChunks} chunks · {documents.length} total
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0] ?? null;
                  handleFileSelect(file);
                }}
                className={`flex flex-col items-center justify-center rounded-lg border border-dashed p-6 text-center transition-colors lg:col-span-6 ${
                  isDragging
                    ? 'border-cyan-600 bg-cyan-50/40'
                    : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
                }`}
              >
                <FileUp className="h-7 w-7 text-cyan-700" />
                <p className="mt-2 text-sm font-medium text-slate-900">
                  {selectedFile
                    ? selectedFile.name
                    : 'Select or drop a PDF, P&ID / drawing image, or TXT/MD file'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {selectedFile
                    ? `${formatBytes(selectedFile.size)} · Ready for extraction, chunking, and graph sync`
                    : 'PDF, PNG/JPG/WEBP drawings, or TXT/MD up to 20 MB'}
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md,application/pdf,image/*"
                  onChange={(e) => handleFileSelect(e.target.files?.[0] ?? null)}
                  className="sr-only"
                  id="knowledge-pdf-input"
                />
                <label
                  htmlFor="knowledge-pdf-input"
                  className="mt-4 cursor-pointer rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100"
                >
                  Browse Engineering File
                </label>
              </div>

              <div className="flex flex-col justify-between gap-4 lg:col-span-6">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="doc-collection-select"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Document Type
                    </label>
                    <select
                      id="doc-collection-select"
                      value={uploadCollection}
                      onChange={(e) => setUploadCollection(e.target.value as DocumentCollection)}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none"
                    >
                      {UPLOAD_COLLECTIONS.map((col) => (
                        <option key={col} value={col}>
                          {col}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="doc-discipline-select"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Engineering Discipline
                    </label>
                    <select
                      id="doc-discipline-select"
                      value={uploadDiscipline}
                      onChange={(e) =>
                        setUploadDiscipline(e.target.value as EngineeringDiscipline)
                      }
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none"
                    >
                      {DISCIPLINES.map((disc) => (
                        <option key={disc} value={disc}>
                          {disc}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="doc-equipment-tag"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Equipment Tag (Optional)
                    </label>
                    <input
                      id="doc-equipment-tag"
                      type="text"
                      value={equipmentTag}
                      onChange={(e) => setEquipmentTag(e.target.value)}
                      placeholder="e.g. COMP-01, PMP-102"
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="doc-equipment-category"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Equipment Category
                    </label>
                    <input
                      id="doc-equipment-category"
                      type="text"
                      value={equipmentCategory}
                      onChange={(e) => setEquipmentCategory(e.target.value)}
                      placeholder="e.g. Centrifugal Pump, Switchgear"
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!selectedFile || uploading}
                  onClick={handleUpload}
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-[#142B50] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#2776B9] disabled:opacity-40 whitespace-nowrap"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
                      Extracting, Chunking &amp; Indexing...
                    </>
                  ) : (
                    <>
                      <FileUp className="h-4 w-4 text-cyan-400" />
                      Upload &amp; Index Document
                    </>
                  )}
                </button>
              </div>
            </div>

            {uploadFeedback && (
              <div
                className={`mt-4 flex items-start gap-2.5 rounded-md border px-4 py-3 text-sm ${
                  uploadFeedback.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-red-200 bg-red-50 text-red-900'
                }`}
              >
                {uploadFeedback.type === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                )}
                <span>{uploadFeedback.message}</span>
              </div>
            )}
          </section>

          {/* Filter, Compare & Search Bar + Document Table */}
          <section className="rounded-lg border border-[#DCE4EC] bg-white">
            <div className="flex flex-col gap-3 border-b border-[#DCE4EC] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full sm:w-80">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search ID, name, category, or extracted tags..."
                    className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={compareIds.length < 2 || comparing}
                    onClick={handleRunComparison}
                    className="inline-flex items-center gap-1.5 rounded border border-[#2776B9] bg-white px-3 py-1.5 text-xs font-medium text-[#142B50] hover:bg-sky-50 disabled:opacity-40 whitespace-nowrap"
                  >
                    {comparing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2776B9]" />
                    ) : (
                      <GitCompareArrows className="h-3.5 w-3.5 text-[#2776B9]" />
                    )}
                    Compare Selected ({compareIds.length})
                  </button>
                  {compareIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setCompareIds([]);
                        setComparisonResult(null);
                      }}
                      className="text-xs text-slate-500 hover:text-slate-800"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
                {FILTER_COLLECTIONS.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setSelectedCollection(col)}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      selectedCollection === col
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {col}
                  </button>
                ))}
              </div>
            </div>

            {compareError && (
              <div className="m-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {compareError}
              </div>
            )}

            {comparisonResult && (
              <div className="m-4 space-y-4 rounded-lg border border-[#2776B9]/40 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE4EC] pb-2">
                  <div>
                    <div className="text-xs font-semibold text-[#142B50]">
                      Cross-Document Technical Comparison ({comparisonResult.documentNames.join(' vs ')})
                    </div>
                    <p className="mt-1 text-xs text-slate-700">{comparisonResult.summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setComparisonResult(null)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100"
                  >
                    Dismiss
                  </button>
                </div>

                {comparisonResult.inconsistencies.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-amber-900">
                      Detected Discrepancies &amp; Mismatches ({comparisonResult.inconsistencies.length})
                    </div>
                    {comparisonResult.inconsistencies.map((inc, idx) => (
                      <div
                        key={idx}
                        className="rounded border border-amber-200 bg-white p-3 text-xs text-slate-800"
                      >
                        <div className="flex items-center justify-between gap-2 font-semibold text-[#142B50]">
                          <span>{inc.topic}</span>
                          <span className="font-mono text-amber-700">{inc.severity} Severity</span>
                        </div>
                        <p className="mt-1 text-slate-700">{inc.detail}</p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          Verify: {inc.recommendedVerification}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {comparisonResult.consistentFindings.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-emerald-900">
                      Consistent Findings ({comparisonResult.consistentFindings.length})
                    </div>
                    {comparisonResult.consistentFindings.map((cf, idx) => (
                      <div
                        key={idx}
                        className="rounded border border-emerald-200 bg-white px-3 py-2 text-xs text-slate-700"
                      >
                        <span className="font-semibold text-[#142B50]">{cf.topic}: </span>
                        {cf.detail}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#DCE4EC] bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="px-3 py-3 text-center">Cmp</th>
                    <th className="px-4 py-3">Document Name &amp; ID</th>
                    <th className="px-4 py-3">Document Type</th>
                    <th className="px-4 py-3">Equipment / Tags</th>
                    <th className="px-4 py-3 text-right">Pages</th>
                    <th className="px-4 py-3 text-right">Chunks</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Upload Date</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading && (
                    <tr>
                      <td colSpan={9} className="px-5 py-8 text-center text-sm text-slate-500">
                        Loading Knowledge Hub documents...
                      </td>
                    </tr>
                  )}

                  {!loading && filteredDocuments.length === 0 && (
                    <tr>
                      <td colSpan={9} className="px-5 py-10 text-center text-sm text-slate-500">
                        No matching documents found. Adjust your filter or upload an engineering
                        file above.
                      </td>
                    </tr>
                  )}

                  {!loading &&
                    filteredDocuments.map((doc) => (
                      <tr key={doc.id} className="transition-colors hover:bg-slate-50/70">
                        <td className="px-3 py-3.5 text-center">
                          <input
                            type="checkbox"
                            disabled={doc.status !== 'Processed'}
                            checked={compareIds.includes(doc.id)}
                            onChange={() => handleToggleCompare(doc.id)}
                            aria-label={`Select ${doc.name} for comparison`}
                            className="rounded border-slate-300 text-[#2776B9] focus:ring-[#2776B9]"
                          />
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-medium text-slate-900">{doc.name}</div>
                          <div className="mt-0.5 font-mono text-xs text-slate-500">
                            {doc.id} · {doc.fileName} · {formatBytes(doc.fileSizeBytes)}
                            {doc.extractionMethod === 'gemini_multimodal_ocr' ? ' · OCR' : ''}
                            {typeof doc.confidenceScore === 'number'
                              ? ` · ${Math.round(doc.confidenceScore * 100)}%`
                              : ''}
                          </div>
                          {doc.status === 'Failed' && doc.errorMessage && (
                            <div className="mt-1 text-xs text-red-700">{doc.errorMessage}</div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-nowrap">
                          <div>{doc.collection}</div>
                          {doc.discipline && (
                            <div className="text-[11px] text-slate-500">{doc.discipline}</div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-700">
                          <div>{doc.equipmentCategory || 'General Industrial'}</div>
                          {doc.equipmentTag && (
                            <div className="font-mono text-[11px] text-[#142B50]">
                              {doc.equipmentTag}
                            </div>
                          )}
                          {doc.extractedTags && doc.extractedTags.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {doc.extractedTags.slice(0, 3).map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded border border-[#DCE4EC] bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-700"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          {doc.pageCount > 0 ? doc.pageCount : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          {doc.chunkCount > 0 ? doc.chunkCount : '—'}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {doc.status === 'Processed' ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Processed
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
                              <AlertCircle className="h-3.5 w-3.5" />
                              Failed
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                          {formatDate(doc.uploadedAt)}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onPreviewDocument(doc.id, 1)}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Preview
                            </button>

                            {doc.status === 'Processed' && (
                              <a
                                href={`/api/documents/${encodeURIComponent(doc.id)}/download`}
                                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                                title="Download PDF"
                              >
                                <Download className="h-3.5 w-3.5" />
                                PDF
                              </a>
                            )}

                            {confirmDeleteId === doc.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={deletingId === doc.id}
                                  onClick={() => handleDelete(doc.id)}
                                  className="rounded bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                                >
                                  {deletingId === doc.id ? '...' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-600 hover:bg-slate-100"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(doc.id)}
                                className="inline-flex items-center rounded border border-[#DCE4EC] bg-white p-1.5 text-slate-500 hover:border-red-200 hover:text-red-700"
                                aria-label={`Delete ${doc.name}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

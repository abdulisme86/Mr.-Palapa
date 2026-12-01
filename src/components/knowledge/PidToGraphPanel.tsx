import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileUp,
  Loader2,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { api } from '../../api';
import type { DocumentSummary, PidExtractionRecord } from '../../types';

interface PidToGraphPanelProps {
  documents: DocumentSummary[];
  pidExtractions: PidExtractionRecord[];
  onPidChanged: () => void;
}

export function PidToGraphPanel({
  documents,
  pidExtractions,
  onPidChanged,
}: PidToGraphPanelProps) {
  const [selectedPidId, setSelectedPidId] = useState<string>(pidExtractions[0]?.id ?? '');
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [extracting, setExtracting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verificationNotes, setVerificationNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const processedDocs = useMemo(
    () => documents.filter((d) => d.status === 'Processed'),
    [documents]
  );

  const activePid = useMemo(
    () =>
      pidExtractions.find((p) => p.id === selectedPidId) ?? pidExtractions[0] ?? null,
    [pidExtractions, selectedPidId]
  );

  const handleExtractFromDoc = async () => {
    const docId = selectedDocId || processedDocs[0]?.id;
    if (!docId || extracting) return;
    setExtracting(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await api.extractPidFromDocument(docId);
      setSelectedPidId(res.extraction.id);
      setFeedback(
        `Extracted P&ID "${res.extraction.drawingTitle}" (${Math.round(
          res.extraction.confidenceScore * 100
        )}% confidence). Added +${res.graphAdded.addedNodes} nodes and +${
          res.graphAdded.addedEdges
        } edges pending engineering review.`
      );
      onPidChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'P&ID extraction failed.');
    } finally {
      setExtracting(false);
    }
  };

  const handleDirectUpload = async (file: File | null) => {
    if (!file || extracting) return;
    setExtracting(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await api.extractPidFromFile({ file });
      setSelectedPidId(res.extraction.id);
      setFeedback(
        `Uploaded & parsed P&ID "${res.extraction.drawingTitle}" (${Math.round(
          res.extraction.confidenceScore * 100
        )}% confidence). Pending human engineering verification.`
      );
      onPidChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Direct P&ID upload extraction failed.');
    } finally {
      setExtracting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleVerify = async () => {
    if (!activePid || verifying) return;
    setVerifying(true);
    setError(null);
    try {
      const res = await api.verifyPidExtraction(activePid.id, verificationNotes);
      setVerificationNotes('');
      setFeedback(
        `Verified "${res.extraction.drawingTitle}" and updated Knowledge Graph entities as verified.`
      );
      onPidChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  const handleDelete = async (id: string) => {
    await api.deletePidExtraction(id);
    onPidChanged();
  };

  return (
    <div className="space-y-5">
      {/* Extraction Launcher */}
      <section className="rounded-lg border border-[#DCE4EC] bg-white p-5">
        <div className="border-b border-[#DCE4EC] pb-4">
          <h2 className="font-display text-base font-semibold text-[#142B50]">
            P&amp;ID to Knowledge Graph Intelligence
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Extract equipment, instruments, valves, piping lines, process connections, and control
            loops from P&amp;IDs or PDFs with explicit confidence scoring, uncertainty lists, human
            verification gate, and JSON / Markdown / DEXPI XML exports.
          </p>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-2 rounded border border-[#DCE4EC] bg-slate-50/70 p-4">
            <div className="text-xs font-semibold text-[#142B50]">
              Option A: Extract from Knowledge Hub Document
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select processed document for P&ID extraction"
                value={selectedDocId || processedDocs[0]?.id || ''}
                onChange={(e) => setSelectedDocId(e.target.value)}
                disabled={processedDocs.length === 0 || extracting}
                className="min-w-[200px] flex-1 rounded border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#2776B9] focus:outline-none disabled:opacity-50"
              >
                {processedDocs.length === 0 ? (
                  <option value="">No processed documents in Knowledge Hub</option>
                ) : (
                  processedDocs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.collection})
                    </option>
                  ))
                )}
              </select>
              <button
                type="button"
                disabled={processedDocs.length === 0 || extracting}
                onClick={handleExtractFromDoc}
                className="inline-flex items-center gap-1.5 rounded bg-[#142B50] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2776B9] disabled:opacity-45 whitespace-nowrap"
              >
                {extracting && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#45DDF5]" />}
                Extract P&amp;ID Graph
              </button>
            </div>
          </div>

          <div className="space-y-2 rounded border border-[#DCE4EC] bg-slate-50/70 p-4">
            <div className="text-xs font-semibold text-[#142B50]">
              Option B: Upload P&amp;ID Image or PDF Directly
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                id="pid-direct-file"
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                onChange={(e) => handleDirectUpload(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
              <label
                htmlFor="pid-direct-file"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-[#142B50] hover:bg-slate-100"
              >
                {extracting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2776B9]" />
                ) : (
                  <FileUp className="h-3.5 w-3.5 text-[#2776B9]" />
                )}
                Upload P&amp;ID Drawing (.png, .jpg, .pdf)
              </label>
              <span className="text-[11px] text-slate-500">
                Requires GEMINI_API_KEY for visual diagram recognition
              </span>
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-3 flex items-start gap-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {feedback && (
          <div className="mt-3 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
            {feedback}
          </div>
        )}
      </section>

      {/* Extraction Viewer */}
      {pidExtractions.length === 0 ? (
        <section className="rounded-lg border border-[#DCE4EC] bg-white p-8 text-center">
          <div className="text-sm font-semibold text-[#142B50]">No P&amp;ID extractions yet</div>
          <p className="mt-1 text-xs text-slate-600">
            Run P&amp;ID extraction on an uploaded drawing or PDF above to inspect equipment tags,
            control loops, process connections, and DEXPI exports.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Saved Extractions List */}
          <aside className="space-y-2 rounded-lg border border-[#DCE4EC] bg-white p-4 xl:col-span-4">
            <div className="text-xs font-semibold text-slate-700">
              P&amp;ID Extractions ({pidExtractions.length})
            </div>
            <div className="space-y-2">
              {pidExtractions.map((pid) => (
                <div
                  key={pid.id}
                  className={`rounded border p-3 text-xs transition-colors ${
                    activePid?.id === pid.id
                      ? 'border-[#2776B9] bg-sky-50/40'
                      : 'border-[#DCE4EC] bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedPidId(pid.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate font-semibold text-[#142B50]">
                        {pid.drawingTitle}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                        {Math.round(pid.confidenceScore * 100)}% conf ·{' '}
                        {pid.verificationStatus === 'verified' ? 'Verified' : 'Pending Review'}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(pid.id)}
                      className="rounded p-1 text-slate-400 hover:text-red-700"
                      aria-label={`Delete P&ID extraction ${pid.drawingTitle}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </aside>

          {/* Active Extraction Detail */}
          {activePid && (
            <section className="space-y-5 rounded-lg border border-[#DCE4EC] bg-white p-5 xl:col-span-8">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DCE4EC] pb-4">
                <div>
                  <div className="font-mono text-xs text-[#2776B9]">
                    {activePid.id} · Source: {activePid.documentName}
                  </div>
                  <h3 className="mt-1 font-display text-lg font-semibold text-[#142B50]">
                    {activePid.drawingTitle}
                  </h3>
                  {activePid.systemHierarchy.length > 0 && (
                    <div className="mt-1 text-xs text-slate-600">
                      Hierarchy: {activePid.systemHierarchy.join(' → ')}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <a
                    href={`/api/pid/${encodeURIComponent(activePid.id)}/export?format=json`}
                    className="inline-flex items-center gap-1 rounded border border-[#DCE4EC] px-2.5 py-1 text-xs font-medium text-[#142B50] hover:bg-slate-50"
                  >
                    <Download className="h-3 w-3 text-[#2776B9]" />
                    JSON
                  </a>
                  <a
                    href={`/api/pid/${encodeURIComponent(activePid.id)}/export?format=markdown`}
                    className="inline-flex items-center gap-1 rounded border border-[#DCE4EC] px-2.5 py-1 text-xs font-medium text-[#142B50] hover:bg-slate-50"
                  >
                    <Download className="h-3 w-3 text-[#2776B9]" />
                    Markdown
                  </a>
                  <a
                    href={`/api/pid/${encodeURIComponent(activePid.id)}/export?format=dexpi`}
                    className="inline-flex items-center gap-1 rounded border border-[#DCE4EC] px-2.5 py-1 text-xs font-medium text-[#142B50] hover:bg-slate-50"
                  >
                    <Download className="h-3 w-3 text-[#2776B9]" />
                    DEXPI XML
                  </a>
                </div>
              </div>

              {/* Human Verification Gate */}
              <div
                className={`rounded border p-3.5 text-xs ${
                  activePid.verificationStatus === 'verified'
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                    : 'border-amber-200 bg-amber-50/70 text-amber-950'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold">
                    {activePid.verificationStatus === 'verified' ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                        <span>
                          Verified by {activePid.verifiedBy} · Confidence{' '}
                          {Math.round(activePid.confidenceScore * 100)}%
                        </span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="h-4 w-4 text-amber-700" />
                        <span>
                          Pending Human Engineering Verification · Confidence{' '}
                          {Math.round(activePid.confidenceScore * 100)}%
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {activePid.verificationStatus === 'pending_review' && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={verificationNotes}
                      onChange={(e) => setVerificationNotes(e.target.value)}
                      placeholder="Optional engineer verification notes (e.g. checked against Rev C)..."
                      className="min-w-[220px] flex-1 rounded border border-amber-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#2776B9] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={verifying}
                      onClick={handleVerify}
                      className="inline-flex items-center gap-1.5 rounded bg-[#142B50] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2776B9] disabled:opacity-50 whitespace-nowrap"
                    >
                      {verifying && <Loader2 className="h-3 w-3 animate-spin" />}
                      Verify &amp; Mark Graph Validated
                    </button>
                  </div>
                )}

                {activePid.uncertainties.length > 0 && (
                  <div className="mt-2.5 border-t border-amber-200/70 pt-2">
                    <div className="font-semibold">Flagged Uncertainties:</div>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4">
                      {activePid.uncertainties.map((u, idx) => (
                        <li key={idx}>{u}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Entities Grid */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded border border-[#DCE4EC] p-3">
                  <div className="text-xs font-semibold text-[#142B50]">
                    Equipment Tags ({activePid.equipmentTags.length})
                  </div>
                  <div className="mt-2 space-y-1 text-xs">
                    {activePid.equipmentTags.map((e, i) => (
                      <div key={i} className="flex justify-between gap-2 border-b border-slate-100 pb-1">
                        <span className="font-mono font-medium text-[#142B50]">{e.tag}</span>
                        <span className="truncate text-slate-600">{e.name}</span>
                      </div>
                    ))}
                    {activePid.equipmentTags.length === 0 && (
                      <span className="text-slate-500">None detected</span>
                    )}
                  </div>
                </div>

                <div className="rounded border border-[#DCE4EC] p-3">
                  <div className="text-xs font-semibold text-[#142B50]">
                    Instruments &amp; Valves ({activePid.instrumentTags.length + activePid.valveTags.length})
                  </div>
                  <div className="mt-2 space-y-1 text-xs">
                    {activePid.instrumentTags.map((inst, i) => (
                      <div key={`i-${i}`} className="flex justify-between gap-2 border-b border-slate-100 pb-1">
                        <span className="font-mono font-medium text-[#2776B9]">{inst.tag}</span>
                        <span className="truncate text-slate-600">
                          {inst.functionType} ({inst.parameter})
                        </span>
                      </div>
                    ))}
                    {activePid.valveTags.map((val, i) => (
                      <div key={`v-${i}`} className="flex justify-between gap-2 border-b border-slate-100 pb-1">
                        <span className="font-mono font-medium text-slate-900">{val.tag}</span>
                        <span className="truncate text-slate-600">
                          {val.valveType}
                          {val.failPosition ? ` · ${val.failPosition}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Process Connections & Control Loops */}
              <div className="space-y-3">
                <div className="text-xs font-semibold text-[#142B50]">
                  Process Connections ({activePid.processConnections.length}) &amp; Control Loops (
                  {activePid.controlLoops.length})
                </div>
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  {activePid.processConnections.map((c, idx) => (
                    <div
                      key={idx}
                      className="rounded border border-[#DCE4EC] bg-slate-50 px-3 py-2 text-xs text-slate-800"
                    >
                      <span className="font-mono font-semibold text-[#142B50]">{c.fromTag}</span>{' '}
                      <span className="font-mono text-[#2776B9]">—[{c.relation}]→</span>{' '}
                      <span className="font-mono font-semibold text-[#142B50]">{c.toTag}</span>
                      {(c.lineNumber || c.medium) && (
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {[c.lineNumber, c.medium].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </div>
                  ))}
                  {activePid.controlLoops.map((loop, idx) => (
                    <div
                      key={`loop-${idx}`}
                      className="rounded border border-[#DCE4EC] bg-white px-3 py-2 text-xs text-slate-800"
                    >
                      <div className="font-mono font-semibold text-[#2776B9]">
                        Loop {loop.loopId} · {loop.measuredVariable}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-600">
                        {loop.sensorTag} → {loop.controllerTag || 'Controller'} →{' '}
                        {loop.finalElementTag}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

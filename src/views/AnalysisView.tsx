import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  FileCheck2,
  Loader2,
  Play,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { api } from '../api';
import { PalapaBrandLogo } from '../components/PalapaBrandLogo';
import { EngineeringCalculatorsPanel } from '../components/analysis/EngineeringCalculatorsPanel';
import { TelemetryAnalyticsPanel } from '../components/analysis/TelemetryAnalyticsPanel';
import type {
  ActiveEquipmentContext,
  AnalysisFramework,
  DocumentSummary,
  EngineeringAnalysisRequest,
  EngineeringAnalysisResult,
  EngineeringDiscipline,
  ProblemCategory,
  TelemetryDatasetRecord,
} from '../types';

interface AnalysisViewProps {
  documents: DocumentSummary[];
  telemetryDatasets: TelemetryDatasetRecord[];
  analyses: EngineeringAnalysisResult[];
  activeAnalysis: EngineeringAnalysisResult | null;
  onAnalysisCreated: (analysis: EngineeringAnalysisResult) => void;
  onSelectAnalysis: (analysis: EngineeringAnalysisResult | null) => void;
  onTelemetryChanged: () => void;
  onPreviewCitation: (
    documentId: string | undefined,
    documentName: string,
    pageNumber: number,
    chunkId?: string
  ) => void;
  onEquipmentContextChange?: (context: ActiveEquipmentContext | null) => void;
  onAskMrPalapa?: (prompt: string) => void;
}

const PROBLEM_CATEGORIES: ProblemCategory[] = [
  'Mechanical',
  'Electrical',
  'Instrumentation & Control',
  'Process',
  'Production & Quality',
  'Utilities',
];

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

const ANALYSIS_FRAMEWORKS: AnalysisFramework[] = [
  'General Diagnostic',
  'FMEA',
  'RCA',
  'RCM',
  'CBM & PdM',
  'Technology Selection',
  'Design Review & Sizing',
];

function createEmptyAnalysisInput(docIds: string[]): EngineeringAnalysisRequest {
  return {
    equipmentTag: '',
    equipmentCategory: '',
    problemCategory: 'Mechanical',
    discipline: 'Multidisciplinary Engineering',
    analysisFramework: 'General Diagnostic',
    telemetryDatasetId: '',
    problemDescription: '',
    reportedSymptoms: '',
    operatingConditions: '',
    availableMeasurements: '',
    additionalObservations: '',
    selectedDocumentIds: docIds,
  };
}

export function AnalysisView({
  documents,
  telemetryDatasets,
  analyses,
  activeAnalysis,
  onAnalysisCreated,
  onSelectAnalysis,
  onTelemetryChanged,
  onPreviewCitation,
  onEquipmentContextChange,
  onAskMrPalapa,
}: AnalysisViewProps) {
  const processedDocs = documents.filter((d) => d.status === 'Processed');

  const [activeSubTab, setActiveSubTab] = useState<'diagnostic' | 'telemetry' | 'calculators'>(
    'diagnostic'
  );
  const [form, setForm] = useState<EngineeringAnalysisRequest>(() =>
    createEmptyAnalysisInput(processedDocs.map((d) => d.id))
  );
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (form.selectedDocumentIds.length === 0 && processedDocs.length > 0) {
      setForm((prev) => ({
        ...prev,
        selectedDocumentIds: processedDocs.map((d) => d.id),
      }));
    }
  }, [documents.length]);

  useEffect(() => {
    if (!onEquipmentContextChange) return;
    const effectiveTag = (activeAnalysis?.input.equipmentTag ?? form.equipmentTag).trim();
    if (!effectiveTag) {
      onEquipmentContextChange(null);
      return;
    }

    const effectiveCategory = (
      activeAnalysis?.input.equipmentCategory ?? form.equipmentCategory
    ).trim();
    const effectiveProblem =
      activeAnalysis?.input.problemCategory ?? form.problemCategory;
    const effectiveSymptoms = (
      activeAnalysis?.input.reportedSymptoms ?? form.reportedSymptoms
    ).trim();

    onEquipmentContextChange({
      equipmentTag: effectiveTag,
      equipmentCategory: effectiveCategory || undefined,
      problemCategory: effectiveProblem,
      reportedSymptoms: effectiveSymptoms || undefined,
      source: activeAnalysis ? 'report' : 'form',
    });
  }, [
    activeAnalysis,
    form.equipmentTag,
    form.equipmentCategory,
    form.problemCategory,
    form.reportedSymptoms,
    onEquipmentContextChange,
  ]);

  const toggleDoc = (docId: string) => {
    setForm((prev) => ({
      ...prev,
      selectedDocumentIds: prev.selectedDocumentIds.includes(docId)
        ? prev.selectedDocumentIds.filter((id) => id !== docId)
        : [...prev.selectedDocumentIds, docId],
    }));
  };

  const handleResetEmpty = () => {
    setForm(createEmptyAnalysisInput(processedDocs.map((d) => d.id)));
    onSelectAnalysis(null);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (running) return;
    if (!form.equipmentTag.trim() || !form.reportedSymptoms.trim()) {
      setError('Equipment Name / Tag and Observed Symptoms are required.');
      return;
    }

    setRunning(true);
    setError(null);
    try {
      const res = await api.runEngineeringAnalysis({
        ...form,
        telemetryDatasetId: form.telemetryDatasetId || undefined,
      });
      onAnalysisCreated(res.analysis);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Engineering analysis failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleCopyReport = async () => {
    if (!activeAnalysis) return;
    const summaryText = [
      `PALAPA ENGINEERING ANALYSIS REPORT — ${activeAnalysis.input.equipmentTag}`,
      `Category: ${activeAnalysis.input.problemCategory} | Discipline: ${
        activeAnalysis.input.discipline ?? 'Multidisciplinary Engineering'
      } | Framework: ${activeAnalysis.input.analysisFramework ?? 'General Diagnostic'}`,
      '',
      `01. PROBLEM SUMMARY`,
      activeAnalysis.problemSummary,
      '',
      `02. AVAILABLE EVIDENCE & INTERPRETATION`,
      activeAnalysis.technicalExplanation,
      '',
      `03. POSSIBLE CAUSES (UNCONFIRMED HYPOTHESES)`,
      ...activeAnalysis.possibleCauses.map(
        (c, i) => `${i + 1}. [${c.likelihood}] ${c.hypothesis} — ${c.supportingEvidence}`
      ),
      '',
      `04. RECOMMENDED INITIAL CHECKS`,
      ...activeAnalysis.recommendedVerificationChecks.map(
        (v) => `- ${v.step}: ${v.purpose} (Safety: ${v.safetyPrecaution})`
      ),
      '',
      `08. SUGGESTED NEXT STEPS & ENGINEERING VALIDATION`,
      ...(activeAnalysis.suggestedNextSteps ?? []).map((s) => `- ${s}`),
      activeAnalysis.engineeringValidationNote,
    ].join('\n');

    await navigator.clipboard.writeText(summaryText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Top Action & Sub-Tab Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#DCE4EC] bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded bg-slate-100 p-1">
            {[
              { id: 'diagnostic', label: 'Diagnostic & Reliability Report' },
              { id: 'telemetry', label: `Industrial Data & Anomalies (${telemetryDatasets.length})` },
              { id: 'calculators', label: 'Engineering Calculators' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id as typeof activeSubTab)}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeSubTab === tab.id
                    ? 'bg-[#142B50] text-white'
                    : 'text-slate-700 hover:bg-white hover:text-[#142B50]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {activeSubTab === 'diagnostic' && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {analyses.length > 0 && (
              <select
                aria-label="Load saved engineering analysis"
                value={activeAnalysis?.id ?? ''}
                onChange={(e) => {
                  const found = analyses.find((a) => a.id === e.target.value) ?? null;
                  onSelectAnalysis(found);
                }}
                className="max-w-[260px] rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-cyan-600 focus:outline-none"
              >
                <option value="">New Analysis Form</option>
                {analyses.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.input.equipmentTag} · {a.input.analysisFramework ?? a.input.problemCategory}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={handleResetEmpty}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear Form
            </button>
          </div>
        )}
      </div>

      {activeSubTab === 'telemetry' && (
        <TelemetryAnalyticsPanel
          datasets={telemetryDatasets}
          onDatasetsChanged={onTelemetryChanged}
          onUseInDiagnostic={(dataset) => {
            setForm((prev) => ({
              ...prev,
              equipmentTag: prev.equipmentTag || dataset.equipmentTag || dataset.name,
              equipmentCategory: prev.equipmentCategory || dataset.systemDomain || '',
              telemetryDatasetId: dataset.id,
              availableMeasurements:
                prev.availableMeasurements ||
                dataset.stats
                  .slice(0, 4)
                  .map((s) => `${s.column}: latest=${s.latest}, mean=${s.mean}, trend=${s.trend}`)
                  .join('; '),
            }));
            setActiveSubTab('diagnostic');
          }}
          onAskMrPalapa={onAskMrPalapa}
        />
      )}

      {activeSubTab === 'calculators' && <EngineeringCalculatorsPanel />}

      {activeSubTab === 'diagnostic' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <form
            onSubmit={handleSubmit}
            className="h-fit space-y-4 rounded-lg border border-[#DCE4EC] bg-white p-5 xl:col-span-5"
          >
            <div className="border-b border-slate-100 pb-3">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Equipment &amp; Problem Parameters
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Select engineering discipline, reliability framework, telemetry dataset, and
                technical documents.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="ana-equip-tag"
                  className="block text-xs font-medium text-slate-700"
                >
                  Equipment Name / Tag *
                </label>
                <input
                  id="ana-equip-tag"
                  type="text"
                  required
                  value={form.equipmentTag}
                  onChange={(e) => setForm({ ...form, equipmentTag: e.target.value })}
                  placeholder="e.g. COMP-01 or PMP-102"
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-cyan-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="ana-equip-cat"
                  className="block text-xs font-medium text-slate-700"
                >
                  Equipment Category
                </label>
                <input
                  id="ana-equip-cat"
                  type="text"
                  value={form.equipmentCategory}
                  onChange={(e) => setForm({ ...form, equipmentCategory: e.target.value })}
                  placeholder="e.g. Centrifugal Pump"
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="ana-prob-cat"
                  className="block text-xs font-medium text-slate-700"
                >
                  Problem Category
                </label>
                <select
                  id="ana-prob-cat"
                  value={form.problemCategory}
                  onChange={(e) =>
                    setForm({ ...form, problemCategory: e.target.value as ProblemCategory })
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none"
                >
                  {PROBLEM_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="ana-framework"
                  className="block text-xs font-medium text-slate-700"
                >
                  Analysis Framework
                </label>
                <select
                  id="ana-framework"
                  value={form.analysisFramework ?? 'General Diagnostic'}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      analysisFramework: e.target.value as AnalysisFramework,
                    })
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none"
                >
                  {ANALYSIS_FRAMEWORKS.map((fw) => (
                    <option key={fw} value={fw}>
                      {fw}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="ana-discipline"
                  className="block text-xs font-medium text-slate-700"
                >
                  Engineering Discipline
                </label>
                <select
                  id="ana-discipline"
                  value={form.discipline ?? 'Multidisciplinary Engineering'}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      discipline: e.target.value as EngineeringDiscipline,
                    })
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
                  htmlFor="ana-telemetry"
                  className="block text-xs font-medium text-slate-700"
                >
                  Linked Telemetry (Optional)
                </label>
                <select
                  id="ana-telemetry"
                  value={form.telemetryDatasetId ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, telemetryDatasetId: e.target.value })
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none"
                >
                  <option value="">None linked</option>
                  {telemetryDatasets.map((ds) => (
                    <option key={ds.id} value={ds.id}>
                      {ds.name} ({ds.anomalies.length} anom)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="ana-prob-desc"
                className="block text-xs font-medium text-slate-700"
              >
                Problem Description
              </label>
              <textarea
                id="ana-prob-desc"
                rows={2}
                value={form.problemDescription}
                onChange={(e) => setForm({ ...form, problemDescription: e.target.value })}
                placeholder="Briefly summarize the engineering issue and operational context..."
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="ana-symptoms"
                className="block text-xs font-medium text-slate-700"
              >
                Observed Symptoms *
              </label>
              <textarea
                id="ana-symptoms"
                rows={2}
                required
                value={form.reportedSymptoms}
                onChange={(e) => setForm({ ...form, reportedSymptoms: e.target.value })}
                placeholder="Describe alarms, temperature/pressure anomalies, or noise/vibration..."
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="ana-conditions"
                className="block text-xs font-medium text-slate-700"
              >
                Operating Conditions
              </label>
              <textarea
                id="ana-conditions"
                rows={2}
                value={form.operatingConditions}
                onChange={(e) => setForm({ ...form, operatingConditions: e.target.value })}
                placeholder="Load state, running equipment status, fan/pump indication..."
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="ana-measurements"
                className="block text-xs font-medium text-slate-700"
              >
                Available Measurements
              </label>
              <textarea
                id="ana-measurements"
                rows={2}
                value={form.availableMeasurements}
                onChange={(e) => setForm({ ...form, availableMeasurements: e.target.value })}
                placeholder="Gauge readings, panel temps, IR pyrometer checks, ΔP values..."
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="ana-observations"
                className="block text-xs font-medium text-slate-700"
              >
                Additional Observations
              </label>
              <textarea
                id="ana-observations"
                rows={2}
                value={form.additionalObservations}
                onChange={(e) => setForm({ ...form, additionalObservations: e.target.value })}
                placeholder="Visual inspection checks, recent maintenance notes, missing instruments..."
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700">
                  Relevant Documents ({form.selectedDocumentIds.length} selected)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      selectedDocumentIds: processedDocs.map((d) => d.id),
                    }))
                  }
                  className="text-xs font-medium text-cyan-700 hover:text-cyan-800"
                >
                  Select All
                </button>
              </div>
              <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-md border border-[#DCE4EC] bg-slate-50 p-2.5">
                {processedDocs.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No processed documents available in Knowledge Hub.
                  </p>
                ) : (
                  processedDocs.map((doc) => (
                    <label
                      key={doc.id}
                      className="flex cursor-pointer items-start gap-2 text-xs text-slate-800"
                    >
                      <input
                        type="checkbox"
                        checked={form.selectedDocumentIds.includes(doc.id)}
                        onChange={() => toggleDoc(doc.id)}
                        className="mt-0.5 rounded border-slate-300 text-cyan-600 focus:ring-cyan-600"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{doc.name}</span>
                        <span className="text-slate-500 tabular-nums">
                          {doc.collection} · {doc.pageCount}p · {doc.chunkCount} chunks
                        </span>
                      </span>
                    </label>
                  ))
                )}
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={running}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#142B50] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#2776B9] disabled:opacity-50"
            >
              {running ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-[#45DDF5]" />
                  Running Structured Engineering Analysis...
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 text-[#45DDF5]" />
                  Run Engineering Analysis
                </>
              )}
            </button>
          </form>

          {/* Right: Structured Report Output */}
          <div className="xl:col-span-7">
            {running && (
              <div className="rounded-lg border border-[#DCE4EC] bg-white p-8 text-center">
                <Loader2 className="mx-auto h-6 w-6 animate-spin text-cyan-700" />
                <p className="mt-3 font-display text-sm font-semibold text-slate-900">
                  Retrieving technical chunks, Knowledge Graph &amp; engineering references
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Cross-checking equipment observations against manuals, telemetry, and codes...
                </p>
              </div>
            )}

            {!running && !activeAnalysis && (
              <div className="rounded-lg border border-[#DCE4EC] bg-white p-8">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Analysis Report Output
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Submit the engineering problem parameters on the left—or select an existing saved
                  case from the selector above—to generate PALAPA&apos;s structured diagnostic and
                  reliability analysis separating facts, evidence-based interpretation, and
                  unconfirmed hypotheses.
                </p>
              </div>
            )}

            {!running && activeAnalysis && (
              <article className="space-y-6 rounded-lg border border-[#DCE4EC] bg-white p-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#DCE4EC] pb-4">
                  <div className="flex items-start gap-3">
                    <PalapaBrandLogo variant="secondary" height={34} className="mt-0.5" />
                    <div>
                      <div className="font-mono text-xs text-cyan-700">
                        {activeAnalysis.input.equipmentTag} · {activeAnalysis.input.problemCategory}
                        {activeAnalysis.input.analysisFramework
                          ? ` · ${activeAnalysis.input.analysisFramework}`
                          : ''}
                      </div>
                      <h2 className="mt-1 font-display text-xl font-semibold text-slate-900">
                        {activeAnalysis.input.equipmentCategory || 'Industrial Equipment Analysis'}
                      </h2>
                      <div className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
                        Case ID: {activeAnalysis.id} ·{' '}
                        {new Date(activeAnalysis.createdAt).toLocaleString()}
                        {activeAnalysis.retrievalMode === 'hybrid'
                          ? ' · Hybrid Vector+BM25'
                          : activeAnalysis.retrievalMode === 'lexical_bm25'
                            ? ' · BM25 Lexical'
                            : ''}
                        {activeAnalysis.retrievedChunkIds
                          ? ` · ${activeAnalysis.retrievedChunkIds.length} chunks`
                          : ''}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyReport}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-700" />
                        Copied Summary
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Report
                      </>
                    )}
                  </button>
                </div>

                {/* 01. Problem Summary */}
                <section className="space-y-1.5">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    01. Problem Summary
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-700">
                    {activeAnalysis.problemSummary}
                  </p>
                </section>

                {/* 02. Available Evidence */}
                <section className="space-y-3 border-t border-slate-100 pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      02. Available Evidence
                    </h3>
                    <span className="font-mono text-xs text-slate-500">
                      Facts &amp; Evidence-Based Interpretation
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="rounded-md border border-[#DCE4EC] bg-slate-50 p-3.5">
                      <div className="text-xs font-semibold text-slate-700">
                        User-Reported Facts &amp; Measurements
                      </div>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-700">
                        {activeAnalysis.availableInformation.reportedFieldData.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-md border border-[#DCE4EC] bg-slate-50 p-3.5">
                      <div className="text-xs font-semibold text-slate-700">
                        Documented Technical Facts
                      </div>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-700">
                        {activeAnalysis.availableInformation.documentedSystemFacts.map(
                          (item, i) => (
                            <li key={i}>{item}</li>
                          )
                        )}
                      </ul>
                    </div>
                  </div>

                  <div className="rounded-md border border-[#DCE4EC] bg-white p-3.5">
                    <div className="text-xs font-semibold text-slate-800">
                      Evidence-Based Interpretation
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                      {activeAnalysis.technicalExplanation}
                    </p>
                  </div>
                </section>

                {/* Framework & Standards Insights (when available) */}
                {activeAnalysis.frameworkSpecificInsights && (
                  <section className="space-y-3 border-t border-slate-100 pt-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-semibold text-slate-900">
                        Reliability Framework &amp; Standards Context (
                        {activeAnalysis.frameworkSpecificInsights.framework})
                      </h3>
                    </div>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div className="rounded border border-[#DCE4EC] bg-slate-50 p-3 text-xs">
                        <div className="font-semibold text-[#142B50]">Applicable Standards</div>
                        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-700">
                          {activeAnalysis.frameworkSpecificInsights.applicableStandards.map(
                            (st, idx) => (
                              <li key={idx}>{st}</li>
                            )
                          )}
                        </ul>
                      </div>
                      <div className="rounded border border-[#DCE4EC] bg-slate-50 p-3 text-xs">
                        <div className="font-semibold text-[#142B50]">
                          Condition Monitoring / PdM Methods
                        </div>
                        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-700">
                          {activeAnalysis.frameworkSpecificInsights.conditionMonitoringMethods.map(
                            (m, idx) => (
                              <li key={idx}>{m}</li>
                            )
                          )}
                        </ul>
                      </div>
                    </div>
                    {activeAnalysis.frameworkSpecificInsights.solutionEvaluationCriteria &&
                      activeAnalysis.frameworkSpecificInsights.solutionEvaluationCriteria.length >
                        0 && (
                        <div className="rounded border border-[#DCE4EC] bg-white p-3 text-xs">
                          <div className="font-semibold text-[#142B50]">
                            Solution &amp; Engineering Tradeoff Criteria
                          </div>
                          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-700">
                            {activeAnalysis.frameworkSpecificInsights.solutionEvaluationCriteria.map(
                              (c, idx) => (
                                <li key={idx}>{c}</li>
                              )
                            )}
                          </ul>
                        </div>
                      )}
                  </section>
                )}

                {/* 03. Possible Causes */}
                <section className="space-y-2.5 border-t border-slate-100 pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      03. Possible Causes
                    </h3>
                    <span className="font-mono text-xs text-amber-700">
                      Unconfirmed Hypotheses Requiring Verification
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {activeAnalysis.possibleCauses.map((cause, idx) => (
                      <div
                        key={idx}
                        className="rounded-md border border-[#DCE4EC] bg-white p-3.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="text-sm font-semibold text-slate-900">
                            {idx + 1}. {cause.hypothesis}
                          </div>
                          <span
                            className={`font-mono text-xs font-medium whitespace-nowrap ${
                              cause.likelihood === 'High'
                                ? 'text-amber-700'
                                : cause.likelihood === 'Medium'
                                  ? 'text-cyan-700'
                                  : 'text-slate-500'
                            }`}
                          >
                            Hypothesis · {cause.likelihood} Likelihood
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                          <span className="font-semibold text-slate-900">Supporting Evidence: </span>
                          {cause.supportingEvidence}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          <span className="font-semibold text-slate-800">Verification Test: </span>
                          {cause.distinguishingTest}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>

                {/* 04. Recommended Initial Checks */}
                <section className="space-y-2.5 border-t border-slate-100 pt-5">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    04. Recommended Initial Checks
                  </h3>
                  <div className="overflow-x-auto rounded-md border border-[#DCE4EC]">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#DCE4EC] bg-slate-50 font-semibold text-slate-600">
                          <th className="px-3.5 py-2.5">Check Step</th>
                          <th className="px-3.5 py-2.5">Purpose</th>
                          <th className="px-3.5 py-2.5">Safety Precaution</th>
                          <th className="px-3.5 py-2.5">Expected Observation</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeAnalysis.recommendedVerificationChecks.map((chk, idx) => (
                          <tr key={idx}>
                            <td className="px-3.5 py-2.5 font-medium text-slate-900">{chk.step}</td>
                            <td className="px-3.5 py-2.5 text-slate-700">{chk.purpose}</td>
                            <td className="px-3.5 py-2.5 text-amber-800">{chk.safetyPrecaution}</td>
                            <td className="px-3.5 py-2.5 text-slate-700">
                              {chk.expectedObservation}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* 05. Missing Information */}
                <section className="space-y-2 border-t border-slate-100 pt-5">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    05. Missing Information
                  </h3>
                  <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed text-slate-700">
                    {activeAnalysis.missingInformation.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </section>

                {/* 06. Safety Considerations */}
                <section className="space-y-2 border-t border-slate-100 pt-5">
                  <h3 className="font-display text-sm font-semibold text-red-900">
                    06. Safety Considerations
                  </h3>
                  <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed text-red-900">
                    {activeAnalysis.riskAndSafetyConsiderations.map((risk, idx) => (
                      <li key={idx}>{risk}</li>
                    ))}
                  </ul>
                </section>

                {/* 07. References */}
                <section className="space-y-2.5 border-t border-slate-100 pt-5">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    07. References
                  </h3>
                  {activeAnalysis.relevantTechnicalReferences.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No matching document references found in the selected scope.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {activeAnalysis.relevantTechnicalReferences.map((ref, idx) => (
                        <div
                          key={idx}
                          className="rounded-md border border-[#DCE4EC] bg-slate-50/70 p-3"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              onPreviewCitation(
                                ref.documentId,
                                ref.documentName,
                                ref.pageNumber,
                                ref.chunkId
                              )
                            }
                            className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-cyan-700 hover:text-cyan-800 hover:underline text-left"
                          >
                            <FileCheck2 className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              {ref.documentName} · Page {ref.pageNumber}
                              {ref.chunkId ? ` (${ref.chunkId})` : ''}
                            </span>
                          </button>
                          <p className="mt-1 text-xs text-slate-800">“{ref.quotedFact}”</p>
                          <p className="mt-1 text-xs text-slate-500">{ref.relevance}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* 08. Suggested Next Steps & Engineering Validation Note */}
                <section className="space-y-3 border-t border-slate-100 pt-5">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    08. Suggested Next Steps
                  </h3>
                  {activeAnalysis.suggestedNextSteps &&
                    activeAnalysis.suggestedNextSteps.length > 0 && (
                      <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed text-slate-700">
                        {activeAnalysis.suggestedNextSteps.map((step, idx) => (
                          <li key={idx}>{step}</li>
                        ))}
                      </ul>
                    )}

                  <div className="rounded-md border border-amber-200 bg-amber-50/70 p-4">
                    <div className="flex items-start gap-2.5">
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                      <div>
                        <div className="font-display text-xs font-semibold text-amber-950">
                          Engineering Validation Note
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-amber-900">
                          {activeAnalysis.engineeringValidationNote}
                        </p>
                      </div>
                    </div>
                  </div>
                </section>
              </article>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

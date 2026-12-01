import { useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  FileUp,
  Loader2,
  MessageSquareText,
  Trash2,
  Wrench,
} from 'lucide-react';
import { api } from '../../api';
import type { TelemetryDatasetRecord } from '../../types';

interface TelemetryAnalyticsPanelProps {
  datasets: TelemetryDatasetRecord[];
  onDatasetsChanged: () => void;
  onUseInDiagnostic: (dataset: TelemetryDatasetRecord) => void;
  onAskMrPalapa?: (prompt: string) => void;
}

export function TelemetryAnalyticsPanel({
  datasets,
  onDatasetsChanged,
  onUseInDiagnostic,
  onAskMrPalapa,
}: TelemetryAnalyticsPanelProps) {
  const [selectedId, setSelectedId] = useState<string>(datasets[0]?.id ?? '');
  const [selectedColumn, setSelectedColumn] = useState<string>('');
  const [equipmentTag, setEquipmentTag] = useState('');
  const [systemDomain, setSystemDomain] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const activeDataset = useMemo(
    () => datasets.find((d) => d.id === selectedId) ?? datasets[0] ?? null,
    [datasets, selectedId]
  );

  const activeCol = useMemo(() => {
    if (!activeDataset) return '';
    if (selectedColumn && activeDataset.columns.includes(selectedColumn)) {
      return selectedColumn;
    }
    return activeDataset.columns[0] ?? '';
  }, [activeDataset, selectedColumn]);

  const chartPoints = useMemo(() => {
    if (!activeDataset || !activeCol) return [];
    return activeDataset.sampleSeries
      .map((pt) => ({ ts: pt.timestamp, val: pt.values[activeCol] }))
      .filter((p) => typeof p.val === 'number' && Number.isFinite(p.val));
  }, [activeDataset, activeCol]);

  const handleUpload = async (file: File | null) => {
    if (!file || uploading) return;
    setUploading(true);
    setError(null);
    try {
      const res = await api.uploadTelemetryFile({
        file,
        equipmentTag: equipmentTag.trim() || undefined,
        systemDomain: systemDomain.trim() || undefined,
      });
      setSelectedId(res.dataset.id);
      setEquipmentTag('');
      setSystemDomain('');
      onDatasetsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Telemetry ingestion failed.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleDelete = async (id: string) => {
    await api.deleteTelemetryDataset(id);
    onDatasetsChanged();
  };

  const svgPolyline = useMemo(() => {
    if (chartPoints.length < 2) return '';
    const min = Math.min(...chartPoints.map((p) => p.val));
    const max = Math.max(...chartPoints.map((p) => p.val));
    const span = max - min || 1;
    const width = 620;
    const height = 140;
    return chartPoints
      .map((p, idx) => {
        const x = (idx / (chartPoints.length - 1)) * (width - 24) + 12;
        const y = height - 16 - ((p.val - min) / span) * (height - 32);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [chartPoints]);

  return (
    <div className="space-y-5">
      {/* Ingestion Bar */}
      <section className="rounded-lg border border-[#DCE4EC] bg-white p-5">
        <div className="border-b border-[#DCE4EC] pb-4">
          <h2 className="font-display text-base font-semibold text-[#142B50]">
            Industrial Telemetry, Trend &amp; Z-Score Anomaly Analytics
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Ingest CSV or JSON sensor, SCADA, vibration, temperature, flow, or energy time-series
            datasets to compute descriptive statistics, linear drift trends, and Z-score anomalies.
          </p>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-12">
          <input
            type="text"
            value={equipmentTag}
            onChange={(e) => setEquipmentTag(e.target.value)}
            placeholder="Equipment Tag (e.g. PMP-102)"
            className="rounded border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 md:col-span-3"
          />
          <input
            type="text"
            value={systemDomain}
            onChange={(e) => setSystemDomain(e.target.value)}
            placeholder="System (e.g. Cooling Water, Compressor)"
            className="rounded border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 md:col-span-4"
          />
          <div className="md:col-span-5">
            <input
              ref={fileRef}
              id="telemetry-file-input"
              type="file"
              accept=".csv,.json"
              onChange={(e) => handleUpload(e.target.files?.[0] ?? null)}
              className="sr-only"
            />
            <label
              htmlFor="telemetry-file-input"
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded bg-[#142B50] px-4 py-2 text-xs font-medium text-white hover:bg-[#2776B9]"
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#45DDF5]" />
              ) : (
                <FileUp className="h-4 w-4 text-[#45DDF5]" />
              )}
              Upload CSV / JSON Telemetry File
            </label>
          </div>
        </div>

        {error && (
          <div className="mt-3 flex items-start gap-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {datasets.length === 0 ? (
        <section className="rounded-lg border border-[#DCE4EC] bg-white p-8 text-center">
          <Activity className="mx-auto h-6 w-6 text-[#2776B9]" />
          <div className="mt-2 text-sm font-semibold text-[#142B50]">
            No telemetry datasets ingested yet
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Upload a CSV or JSON sensor log above to inspect statistical KPIs, trend curves, and
            anomalies, then link it directly to Engineering Analysis or Mr. Palapa.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Dataset Selector */}
          <aside className="space-y-2 rounded-lg border border-[#DCE4EC] bg-white p-4 xl:col-span-4">
            <div className="text-xs font-semibold text-slate-700">
              Saved Datasets ({datasets.length})
            </div>
            {datasets.map((ds) => (
              <div
                key={ds.id}
                className={`rounded border p-3 text-xs ${
                  activeDataset?.id === ds.id
                    ? 'border-[#2776B9] bg-sky-50/40'
                    : 'border-[#DCE4EC] bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedId(ds.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate font-semibold text-[#142B50]">{ds.name}</div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                      {ds.rowCount} rows · {ds.columns.length} params · {ds.anomalies.length}{' '}
                      anomalies
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(ds.id)}
                    className="rounded p-1 text-slate-400 hover:text-red-700"
                    aria-label={`Delete telemetry dataset ${ds.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </aside>

          {/* Active Dataset Analytics */}
          {activeDataset && (
            <section className="space-y-5 rounded-lg border border-[#DCE4EC] bg-white p-5 xl:col-span-8">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DCE4EC] pb-4">
                <div>
                  <div className="font-mono text-xs text-[#2776B9]">
                    {activeDataset.equipmentTag || 'General Plant Asset'} · {activeDataset.fileName}
                  </div>
                  <h3 className="mt-1 font-display text-lg font-semibold text-[#142B50]">
                    {activeDataset.name}
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onUseInDiagnostic(activeDataset)}
                    className="inline-flex items-center gap-1.5 rounded bg-[#142B50] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2776B9]"
                  >
                    <Wrench className="h-3.5 w-3.5 text-[#45DDF5]" />
                    Run Diagnostic Report
                  </button>
                  {onAskMrPalapa && (
                    <button
                      type="button"
                      onClick={() =>
                        onAskMrPalapa(
                          `Analyze the telemetry trends and ${activeDataset.anomalies.length} Z-score anomalies detected in "${activeDataset.name}"${
                            activeDataset.equipmentTag
                              ? ` for equipment ${activeDataset.equipmentTag}`
                              : ''
                          }. What failure mechanisms could explain these deviations and what field checks are recommended?`
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded border border-[#DCE4EC] bg-white px-3 py-1.5 text-xs font-medium text-[#142B50] hover:bg-slate-50"
                    >
                      <MessageSquareText className="h-3.5 w-3.5 text-[#2776B9]" />
                      Ask Mr. Palapa
                    </button>
                  )}
                </div>
              </div>

              {/* Trend Chart */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#142B50]">
                    Time-Series Trend Preview
                  </span>
                  <select
                    aria-label="Select parameter to plot"
                    value={activeCol}
                    onChange={(e) => setSelectedColumn(e.target.value)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800"
                  >
                    {activeDataset.columns.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {chartPoints.length >= 2 && (
                  <div className="rounded border border-[#DCE4EC] bg-slate-50 p-3">
                    <svg viewBox="0 0 620 140" className="h-36 w-full">
                      <polyline
                        fill="none"
                        stroke="#2776B9"
                        strokeWidth="2.2"
                        points={svgPolyline}
                      />
                    </svg>
                    <div className="mt-1 flex justify-between font-mono text-[11px] text-slate-500 tabular-nums">
                      <span>{chartPoints[0]?.ts}</span>
                      <span>{activeCol} ({chartPoints.length} plotted points)</span>
                      <span>{chartPoints[chartPoints.length - 1]?.ts}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Parameter Stats Table */}
              <div className="overflow-x-auto rounded border border-[#DCE4EC]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DCE4EC] bg-slate-50 font-semibold text-slate-600">
                      <th className="px-3 py-2">Parameter</th>
                      <th className="px-3 py-2 text-right">Min</th>
                      <th className="px-3 py-2 text-right">Mean</th>
                      <th className="px-3 py-2 text-right">Max</th>
                      <th className="px-3 py-2 text-right">Latest</th>
                      <th className="px-3 py-2">Trend</th>
                      <th className="px-3 py-2 text-right">Anomalies</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {activeDataset.stats.map((st) => (
                      <tr key={st.column}>
                        <td className="px-3 py-2 font-mono font-medium text-[#142B50]">
                          {st.column}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">{st.min}</td>
                        <td className="px-3 py-2 text-right font-mono">{st.mean}</td>
                        <td className="px-3 py-2 text-right font-mono">{st.max}</td>
                        <td className="px-3 py-2 text-right font-mono font-semibold">{st.latest}</td>
                        <td className="px-3 py-2 font-mono text-[#2776B9]">{st.trend}</td>
                        <td
                          className={`px-3 py-2 text-right font-mono font-semibold ${
                            st.anomalyCount > 0 ? 'text-amber-700' : 'text-slate-600'
                          }`}
                        >
                          {st.anomalyCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Anomalies List */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#142B50]">
                  Detected Z-Score Anomalies ({activeDataset.anomalies.length})
                </div>
                {activeDataset.anomalies.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No observations exceeded |z| ≥ 2.3 standard deviations.
                  </p>
                ) : (
                  <div className="max-h-48 space-y-1.5 overflow-y-auto">
                    {activeDataset.anomalies.slice(0, 20).map((anom, idx) => (
                      <div
                        key={idx}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded border px-3 py-2 text-xs ${
                          anom.severity === 'Critical'
                            ? 'border-red-200 bg-red-50/70 text-red-950'
                            : 'border-amber-200 bg-amber-50/70 text-amber-950'
                        }`}
                      >
                        <div>
                          <span className="font-mono font-semibold">
                            [{anom.severity}] {anom.column} = {anom.value}
                          </span>{' '}
                          <span className="text-slate-700">({anom.reason})</span>
                        </div>
                        <span className="font-mono text-[11px] tabular-nums">
                          {anom.timestamp} · z={anom.zScore}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

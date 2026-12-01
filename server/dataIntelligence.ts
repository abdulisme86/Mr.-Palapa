import crypto from 'node:crypto';
import type {
  TelemetryAnomalyItem,
  TelemetryDatasetRecord,
  TelemetryMetricStats,
} from './types.ts';

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseTelemetryDataset(params: {
  rawText: string;
  fileName: string;
  name?: string;
  equipmentTag?: string;
  systemDomain?: string;
}): TelemetryDatasetRecord {
  const trimmed = params.rawText.trim();
  if (!trimmed) {
    throw new Error('Uploaded telemetry file is empty.');
  }

  let rawRows: Array<Record<string, unknown>> = [];

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as unknown;
    if (Array.isArray(parsed)) {
      rawRows = parsed.filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'));
    } else if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { rows?: unknown }).rows)) {
      rawRows = ((parsed as { rows: unknown[] }).rows).filter(
        (r): r is Record<string, unknown> => Boolean(r && typeof r === 'object')
      );
    } else {
      throw new Error('JSON telemetry must be an array of objects or { "rows": [...] }.');
    }
  } else {
    const lines = trimmed
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 3) {
      throw new Error('CSV telemetry requires a header row and at least 2 data rows.');
    }
    const headers = splitCsvLine(lines[0]);
    for (let i = 1; i < lines.length; i++) {
      const cells = splitCsvLine(lines[i]);
      const obj: Record<string, unknown> = {};
      headers.forEach((h, idx) => {
        obj[h] = cells[idx] ?? '';
      });
      rawRows.push(obj);
    }
  }

  if (rawRows.length < 2) {
    throw new Error('Telemetry dataset must contain at least 2 observations.');
  }

  const allKeys = Array.from(
    new Set(rawRows.flatMap((r) => Object.keys(r)))
  ).filter(Boolean);

  const timestampColumn =
    allKeys.find((k) => /^(timestamp|time|date|datetime|ts|created_at)$/i.test(k)) ??
    allKeys.find((k) => {
      const sample = String(rawRows[0][k] ?? '');
      return Number.isNaN(Number(sample)) && sample.length > 0;
    }) ??
    'row';

  const numericColumns = allKeys.filter((k) => {
    if (k === timestampColumn) return false;
    let numericCount = 0;
    for (const row of rawRows.slice(0, 50)) {
      const val = Number(row[k]);
      if (row[k] !== '' && row[k] !== null && row[k] !== undefined && Number.isFinite(val)) {
        numericCount++;
      }
    }
    return numericCount >= Math.max(2, Math.floor(Math.min(rawRows.length, 50) * 0.5));
  });

  if (numericColumns.length === 0) {
    throw new Error('No numeric sensor/parameter columns were detected in the uploaded telemetry file.');
  }

  const stats: TelemetryMetricStats[] = [];
  const anomalies: TelemetryAnomalyItem[] = [];

  for (const col of numericColumns) {
    const points: Array<{ rowIndex: number; timestamp: string; value: number }> = [];
    rawRows.forEach((row, idx) => {
      const val = Number(row[col]);
      if (row[col] !== '' && row[col] !== null && row[col] !== undefined && Number.isFinite(val)) {
        const ts =
          timestampColumn === 'row'
            ? `Sample ${idx + 1}`
            : String(row[timestampColumn] ?? `Sample ${idx + 1}`);
        points.push({ rowIndex: idx + 1, timestamp: ts, value: val });
      }
    });

    if (points.length === 0) continue;

    const vals = points.map((p) => p.value);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
    const variance =
      vals.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / Math.max(1, vals.length);
    const stdDev = Math.sqrt(variance);
    const latest = vals[vals.length - 1];

    // Linear regression slope across sample index
    const n = vals.length;
    const xMean = (n - 1) / 2;
    let numSlope = 0;
    let denSlope = 0;
    for (let i = 0; i < n; i++) {
      numSlope += (i - xMean) * (vals[i] - mean);
      denSlope += Math.pow(i - xMean, 2);
    }
    const slopePerSample = denSlope > 0 ? numSlope / denSlope : 0;
    const totalDrift = slopePerSample * n;
    const refScale = Math.max(Math.abs(mean) * 0.03, stdDev * 0.5, 1e-6);
    const trend: 'rising' | 'falling' | 'stable' =
      totalDrift > refScale ? 'rising' : totalDrift < -refScale ? 'falling' : 'stable';

    let colAnomalyCount = 0;
    if (stdDev > 1e-9) {
      for (const p of points) {
        const z = (p.value - mean) / stdDev;
        if (Math.abs(z) >= 2.3) {
          colAnomalyCount++;
          anomalies.push({
            rowIndex: p.rowIndex,
            timestamp: p.timestamp,
            column: col,
            value: Number(p.value.toFixed(3)),
            zScore: Number(z.toFixed(2)),
            severity: Math.abs(z) >= 3.2 ? 'Critical' : 'Warning',
            reason: `${col} deviated ${Math.abs(z).toFixed(1)}σ ${z > 0 ? 'above' : 'below'} dataset mean (${mean.toFixed(2)}).`,
          });
        }
      }
    }

    stats.push({
      column: col,
      count: points.length,
      min: Number(min.toFixed(3)),
      max: Number(max.toFixed(3)),
      mean: Number(mean.toFixed(3)),
      stdDev: Number(stdDev.toFixed(3)),
      latest: Number(latest.toFixed(3)),
      trend,
      slopePerSample: Number(slopePerSample.toFixed(4)),
      anomalyCount: colAnomalyCount,
    });
  }

  // Downsample up to 40 points for clean SVG trend visualization
  const step = Math.max(1, Math.floor(rawRows.length / 40));
  const sampleSeries: TelemetryDatasetRecord['sampleSeries'] = [];
  for (let i = 0; i < rawRows.length; i += step) {
    const row = rawRows[i];
    const values: Record<string, number> = {};
    for (const col of numericColumns) {
      const v = Number(row[col]);
      if (Number.isFinite(v)) values[col] = Number(v.toFixed(3));
    }
    sampleSeries.push({
      timestamp:
        timestampColumn === 'row'
          ? `#${i + 1}`
          : String(row[timestampColumn] ?? `#${i + 1}`),
      values,
    });
  }

  const baseName = params.fileName.replace(/\.(csv|json)$/i, '').replace(/[_-]+/g, ' ');

  return {
    id: `tel-${crypto.randomUUID().slice(0, 8)}`,
    name: params.name?.trim() || baseName,
    equipmentTag: params.equipmentTag?.trim() || undefined,
    systemDomain: params.systemDomain?.trim() || undefined,
    fileName: params.fileName,
    uploadedAt: new Date().toISOString(),
    rowCount: rawRows.length,
    timestampColumn,
    columns: numericColumns,
    stats,
    anomalies: anomalies.slice(0, 60),
    sampleSeries,
  };
}

export function formatTelemetryContextForPrompt(datasets: TelemetryDatasetRecord[]): string {
  if (datasets.length === 0) return '';

  const lines: string[] = ['INDUSTRIAL TELEMETRY & SENSOR ANALYTICS CONTEXT:'];
  for (const ds of datasets) {
    lines.push(
      `- Dataset "${ds.name}" (${ds.rowCount} rows${ds.equipmentTag ? `, Equipment Tag: ${ds.equipmentTag}` : ''}${ds.systemDomain ? `, System: ${ds.systemDomain}` : ''}):`
    );
    for (const st of ds.stats.slice(0, 8)) {
      lines.push(
        `  * ${st.column}: min=${st.min}, max=${st.max}, mean=${st.mean}, latest=${st.latest}, trend=${st.trend}, anomalies=${st.anomalyCount}`
      );
    }
    if (ds.anomalies.length > 0) {
      lines.push(
        `  * Notable Anomalies: ${ds.anomalies
          .slice(0, 5)
          .map((a) => `[${a.severity}] ${a.column}=${a.value} at ${a.timestamp} (z=${a.zScore})`)
          .join('; ')}`
      );
    }
  }
  return lines.join('\n');
}

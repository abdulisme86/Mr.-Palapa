import crypto from 'node:crypto';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  DocumentCollection,
  DocumentComparisonResult,
  DocumentPage,
  DocumentRecord,
  EngineeringDiscipline,
  PidExtractionRecord,
} from './types.ts';

const MODEL_NAME = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const error = new Error(
      'GEMINI_API_KEY is not configured in the server environment. Set it in Settings > Secrets to enable multimodal document & P&ID intelligence.'
    ) as Error & { status?: number; code?: string };
    error.status = 503;
    error.code = 'MISSING_API_KEY';
    throw error;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export interface MultimodalExtractionOutput {
  success: boolean;
  pages: DocumentPage[];
  pageCount: number;
  charCount: number;
  classifiedType?: string;
  discipline?: EngineeringDiscipline;
  extractedTags: string[];
  confidenceScore: number;
  uncertainties: string[];
  errorMessage?: string;
}

export function extractTagCandidatesFromText(text: string): string[] {
  const matches =
    text.match(
      /\b(?:[A-Z]{1,5}[-_]\d{2,5}(?:[-_][A-Z0-9]{1,5})?)\b/g
    ) ?? [];
  return Array.from(new Set(matches)).slice(0, 30);
}

/**
 * Uses Gemini multimodal understanding to extract structured technical text, tags,
 * classification, and uncertainties from scanned PDFs or engineering drawing images (P&ID/PFD/SLD).
 */
export async function extractDocumentWithGeminiVision(params: {
  buffer: Buffer;
  mimeType: string;
  fileName: string;
  collectionHint: DocumentCollection;
}): Promise<MultimodalExtractionOutput> {
  try {
    const ai = getGeminiClient();
    const base64Data = params.buffer.toString('base64');

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: params.mimeType,
              data: base64Data,
            },
          },
          {
            text: `You are PALAPA Engineering Document Intelligence.
Analyze this uploaded industrial engineering file (${params.fileName}, user category hint: ${params.collectionHint}).
Perform thorough OCR and technical interpretation:
1. Transcribe all readable text, notes, tables, equipment tags, instrument tags, valve tags, line numbers, specifications, and title-block details page-by-page.
2. Classify the engineering document type (e.g., P&ID, PFD, Electrical SLD, Equipment Datasheet, O&M Manual, Inspection Report, General Arrangement).
3. Identify the primary engineering discipline.
4. List all clearly legible tag numbers.
5. Assign a realistic confidenceScore (0.0 to 1.0). Never overstate confidence if text or symbols are blurry, cropped, or illegible — explicitly list every uncertainty.`,
          },
        ],
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            classifiedType: { type: Type.STRING },
            discipline: { type: Type.STRING },
            pages: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  pageNumber: { type: Type.INTEGER },
                  text: { type: Type.STRING },
                },
                required: ['pageNumber', 'text'],
              },
            },
            extractedTags: { type: Type.ARRAY, items: { type: Type.STRING } },
            confidenceScore: { type: Type.NUMBER },
            uncertainties: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['classifiedType', 'pages', 'extractedTags', 'confidenceScore', 'uncertainties'],
        },
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      return {
        success: false,
        pages: [],
        pageCount: 0,
        charCount: 0,
        extractedTags: [],
        confidenceScore: 0,
        uncertainties: ['Model returned empty extraction output.'],
        errorMessage: 'Multimodal extraction returned no readable content.',
      };
    }

    const parsed = JSON.parse(rawText) as {
      classifiedType?: string;
      discipline?: EngineeringDiscipline;
      pages?: Array<{ pageNumber: number; text: string }>;
      extractedTags?: string[];
      confidenceScore?: number;
      uncertainties?: string[];
    };

    const pages: DocumentPage[] = (parsed.pages ?? [])
      .filter((p) => typeof p.text === 'string' && p.text.trim().length > 0)
      .map((p, idx) => ({
        pageNumber: p.pageNumber || idx + 1,
        text: p.text.trim(),
      }));

    const charCount = pages.reduce((s, p) => s + p.text.length, 0);
    if (pages.length === 0 || charCount < 10) {
      return {
        success: false,
        pages: [],
        pageCount: 0,
        charCount: 0,
        extractedTags: [],
        confidenceScore: 0,
        uncertainties: parsed.uncertainties ?? ['No legible engineering text or tags detected.'],
        errorMessage: 'No legible engineering text or symbols could be extracted from the uploaded file.',
      };
    }

    return {
      success: true,
      pages,
      pageCount: pages.length,
      charCount,
      classifiedType: parsed.classifiedType,
      discipline: parsed.discipline,
      extractedTags: Array.from(new Set(parsed.extractedTags ?? [])).slice(0, 40),
      confidenceScore: Math.min(1, Math.max(0, Number(parsed.confidenceScore ?? 0.72))),
      uncertainties: parsed.uncertainties ?? [],
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Multimodal OCR extraction failed.';
    return {
      success: false,
      pages: [],
      pageCount: 0,
      charCount: 0,
      extractedTags: [],
      confidenceScore: 0,
      uncertainties: [msg],
      errorMessage: msg,
    };
  }
}

/**
 * Extracts structured P&ID entities, process connections, piping lines, and control loops
 * with explicit confidence scoring and uncertainty reporting for human verification.
 */
export async function extractPidToStructure(params: {
  document: DocumentRecord;
  rawBuffer?: Buffer;
  mimeType?: string;
}): Promise<PidExtractionRecord> {
  const ai = getGeminiClient();

  const textContext = params.document.pages
    .map((p) => `[Page ${p.pageNumber}]\n${p.text}`)
    .join('\n\n')
    .slice(0, 24000);

  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (params.rawBuffer && params.mimeType) {
    parts.push({
      inlineData: {
        mimeType: params.mimeType,
        data: params.rawBuffer.toString('base64'),
      },
    });
  }

  parts.push({
    text: `You are PALAPA P&ID-to-Knowledge-Graph Intelligence Engine.
Analyze the provided engineering drawing / document "${params.document.name}" (${params.document.collection}).

EXTRACTED DOCUMENT TEXT CONTEXT:
${textContext || '(No pre-extracted text; rely on visual drawing)'}

REQUIREMENTS:
1. Extract ONLY entities, tags, piping lines, flow directions, process connections, and control loops actually observed in the drawing or text.
2. NEVER invent missing equipment tags, instrument tags, valve fail positions, or process connections.
3. Provide realistic per-entity and overall confidenceScore (0.0 to 1.0).
4. List every illegible symbol, truncated tag, ambiguous flow arrow, or missing legend detail in uncertainties.
5. Set systemHierarchy from Plant -> Process -> System if discernible.`,
  });

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: { parts },
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          drawingTitle: { type: Type.STRING },
          systemHierarchy: { type: Type.ARRAY, items: { type: Type.STRING } },
          equipmentTags: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                tag: { type: Type.STRING },
                name: { type: Type.STRING },
                category: { type: Type.STRING },
                confidence: { type: Type.NUMBER },
              },
              required: ['tag', 'name', 'category', 'confidence'],
            },
          },
          instrumentTags: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                tag: { type: Type.STRING },
                functionType: { type: Type.STRING },
                parameter: { type: Type.STRING },
                confidence: { type: Type.NUMBER },
              },
              required: ['tag', 'functionType', 'parameter', 'confidence'],
            },
          },
          valveTags: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                tag: { type: Type.STRING },
                valveType: { type: Type.STRING },
                failPosition: { type: Type.STRING },
                confidence: { type: Type.NUMBER },
              },
              required: ['tag', 'valveType', 'confidence'],
            },
          },
          pipingLines: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                lineNumber: { type: Type.STRING },
                size: { type: Type.STRING },
                fluid: { type: Type.STRING },
                spec: { type: Type.STRING },
              },
              required: ['lineNumber'],
            },
          },
          processConnections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                fromTag: { type: Type.STRING },
                toTag: { type: Type.STRING },
                lineNumber: { type: Type.STRING },
                medium: { type: Type.STRING },
                flowDirection: { type: Type.STRING },
                relation: { type: Type.STRING },
                confidence: { type: Type.NUMBER },
              },
              required: ['fromTag', 'toTag', 'relation', 'confidence'],
            },
          },
          controlLoops: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                loopId: { type: Type.STRING },
                sensorTag: { type: Type.STRING },
                controllerTag: { type: Type.STRING },
                finalElementTag: { type: Type.STRING },
                measuredVariable: { type: Type.STRING },
                description: { type: Type.STRING },
              },
              required: ['loopId', 'sensorTag', 'finalElementTag', 'measuredVariable', 'description'],
            },
          },
          confidenceScore: { type: Type.NUMBER },
          uncertainties: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'drawingTitle',
          'systemHierarchy',
          'equipmentTags',
          'instrumentTags',
          'valveTags',
          'pipingLines',
          'processConnections',
          'controlLoops',
          'confidenceScore',
          'uncertainties',
        ],
      },
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('P&ID extraction returned an empty response.');
  }

  const parsed = JSON.parse(rawText) as Omit<
    PidExtractionRecord,
    'id' | 'documentId' | 'documentName' | 'createdAt' | 'verificationStatus' | 'graphSynced'
  >;

  const confidenceScore = Math.min(1, Math.max(0, Number(parsed.confidenceScore ?? 0.6)));
  const uncertainties = [...(parsed.uncertainties ?? [])];
  if (confidenceScore < 0.85 && !uncertainties.some((u) => u.toLowerCase().includes('confidence'))) {
    uncertainties.push(
      `Extraction confidence is ${Math.round(confidenceScore * 100)}%; qualified engineering review is required before treating drawing relationships as verified.`
    );
  }

  return {
    id: `pid-${crypto.randomUUID().slice(0, 8)}`,
    documentId: params.document.id,
    documentName: params.document.name,
    createdAt: new Date().toISOString(),
    drawingTitle: parsed.drawingTitle || params.document.name,
    systemHierarchy: parsed.systemHierarchy ?? [],
    equipmentTags: parsed.equipmentTags ?? [],
    instrumentTags: parsed.instrumentTags ?? [],
    valveTags: parsed.valveTags ?? [],
    pipingLines: parsed.pipingLines ?? [],
    processConnections: parsed.processConnections ?? [],
    controlLoops: parsed.controlLoops ?? [],
    confidenceScore,
    uncertainties,
    verificationStatus: 'pending_review',
    graphSynced: false,
  };
}

export function exportPidAsMarkdown(pid: PidExtractionRecord): string {
  const lines: string[] = [
    `# P&ID Engineering Extraction — ${pid.drawingTitle}`,
    `- **Source Document:** ${pid.documentName} (${pid.documentId})`,
    `- **Extraction ID:** ${pid.id}`,
    `- **Confidence Score:** ${Math.round(pid.confidenceScore * 100)}%`,
    `- **Verification Status:** ${pid.verificationStatus === 'verified' ? `Verified (${pid.verifiedBy ?? 'Engineer'})` : 'Pending Human Verification'}`,
    '',
  ];
  if (pid.systemHierarchy.length > 0) {
    lines.push(`## System Hierarchy`, pid.systemHierarchy.join(' → '), '');
  }
  lines.push(`## Equipment Tags (${pid.equipmentTags.length})`);
  pid.equipmentTags.forEach((e) =>
    lines.push(`- **${e.tag}** — ${e.name} (${e.category}, ${Math.round(e.confidence * 100)}%)`)
  );
  lines.push('', `## Instrument Tags (${pid.instrumentTags.length})`);
  pid.instrumentTags.forEach((i) =>
    lines.push(`- **${i.tag}** — ${i.functionType} [${i.parameter}] (${Math.round(i.confidence * 100)}%)`)
  );
  lines.push('', `## Valve Tags (${pid.valveTags.length})`);
  pid.valveTags.forEach((v) =>
    lines.push(`- **${v.tag}** — ${v.valveType}${v.failPosition ? ` (Fail: ${v.failPosition})` : ''}`)
  );
  lines.push('', `## Piping Lines (${pid.pipingLines.length})`);
  pid.pipingLines.forEach((l) =>
    lines.push(`- **${l.lineNumber}**${l.size ? ` | Size: ${l.size}` : ''}${l.fluid ? ` | Fluid: ${l.fluid}` : ''}`)
  );
  lines.push('', `## Process Connections (${pid.processConnections.length})`);
  pid.processConnections.forEach((c) =>
    lines.push(`- ${c.fromTag} —[${c.relation}${c.lineNumber ? ` via ${c.lineNumber}` : ''}]→ ${c.toTag}`)
  );
  lines.push('', `## Control Loops (${pid.controlLoops.length})`);
  pid.controlLoops.forEach((cl) =>
    lines.push(`- **${cl.loopId}**: ${cl.sensorTag} → ${cl.controllerTag || 'Controller'} → ${cl.finalElementTag} (${cl.measuredVariable})`)
  );
  if (pid.uncertainties.length > 0) {
    lines.push('', `## Uncertainties & Review Items`);
    pid.uncertainties.forEach((u) => lines.push(`- ${u}`));
  }
  return lines.join('\n');
}

export function exportPidAsDexpiXml(pid: PidExtractionRecord): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const lines: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<PlantModel SchemaVersion="1.3-PALAPA-DEXPI" OriginatingSystem="PALAPA-SATRIA" Date="${esc(pid.createdAt)}">`,
    `  <PlantInformation ApplicationName="PALAPA Industrial Intelligence Platform" DrawingTitle="${esc(pid.drawingTitle)}" VerificationStatus="${esc(pid.verificationStatus)}" ConfidenceScore="${pid.confidenceScore.toFixed(2)}" />`,
  ];

  for (const eq of pid.equipmentTags) {
    lines.push(
      `  <Equipment ID="${esc(eq.tag)}" TagName="${esc(eq.tag)}" ComponentName="${esc(eq.name)}" ComponentClass="${esc(eq.category)}" />`
    );
  }
  for (const inst of pid.instrumentTags) {
    lines.push(
      `  <ProcessInstrumentationFunction ID="${esc(inst.tag)}" TagName="${esc(inst.tag)}" FunctionType="${esc(inst.functionType)}" MeasuredVariable="${esc(inst.parameter)}" />`
    );
  }
  for (const val of pid.valveTags) {
    lines.push(
      `  <PipingComponent ID="${esc(val.tag)}" TagName="${esc(val.tag)}" ComponentClass="Valve" ComponentType="${esc(val.valveType)}"${val.failPosition ? ` FailAction="${esc(val.failPosition)}"` : ''} />`
    );
  }
  for (const line of pid.pipingLines) {
    lines.push(
      `  <PipingNetworkSystem ID="${esc(line.lineNumber)}" TagName="${esc(line.lineNumber)}"${line.size ? ` NominalDiameter="${esc(line.size)}"` : ''}${line.fluid ? ` FluidCode="${esc(line.fluid)}"` : ''}${line.spec ? ` PipingClass="${esc(line.spec)}"` : ''} />`
    );
  }
  for (const conn of pid.processConnections) {
    lines.push(
      `  <ProcessConnection FromID="${esc(conn.fromTag)}" ToID="${esc(conn.toTag)}" Relation="${esc(conn.relation)}"${conn.lineNumber ? ` LineNumber="${esc(conn.lineNumber)}"` : ''} Confidence="${conn.confidence.toFixed(2)}" />`
    );
  }
  for (const loop of pid.controlLoops) {
    lines.push(
      `  <InstrumentationLoopFunction ID="${esc(loop.loopId)}" SensorTag="${esc(loop.sensorTag)}"${loop.controllerTag ? ` ControllerTag="${esc(loop.controllerTag)}"` : ''} FinalElementTag="${esc(loop.finalElementTag)}" MeasuredVariable="${esc(loop.measuredVariable)}" />`
    );
  }

  lines.push(`</PlantModel>`);
  return lines.join('\n');
}

export async function compareTechnicalDocuments(
  docs: DocumentRecord[]
): Promise<DocumentComparisonResult> {
  const ai = getGeminiClient();

  const docPayloads = docs.map((doc) => {
    const excerpt = doc.pages
      .map((p) => `[Page ${p.pageNumber}] ${p.text}`)
      .join('\n')
      .slice(0, 8000);
    return `=== DOCUMENT: ${doc.name} (ID: ${doc.id}, Type: ${doc.collection}, Tag: ${doc.equipmentTag ?? 'N/A'}) ===\n${excerpt}`;
  });

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Compare these industrial engineering documents for technical consistency, discrepancies (such as mismatched tag numbers, operating limits, pressure/temperature ratings, maintenance findings), shared tags, and information gaps:\n\n${docPayloads.join('\n\n')}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          sharedEquipmentTags: { type: Type.ARRAY, items: { type: Type.STRING } },
          consistentFindings: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                topic: { type: Type.STRING },
                detail: { type: Type.STRING },
                citations: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['topic', 'detail', 'citations'],
            },
          },
          inconsistencies: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                topic: { type: Type.STRING },
                severity: { type: Type.STRING },
                detail: { type: Type.STRING },
                sources: { type: Type.ARRAY, items: { type: Type.STRING } },
                recommendedVerification: { type: Type.STRING },
              },
              required: ['topic', 'severity', 'detail', 'sources', 'recommendedVerification'],
            },
          },
          informationGaps: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'summary',
          'sharedEquipmentTags',
          'consistentFindings',
          'inconsistencies',
          'informationGaps',
        ],
      },
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Document comparison returned an empty response.');
  }

  const parsed = JSON.parse(rawText) as Omit<
    DocumentComparisonResult,
    'documentIds' | 'documentNames'
  >;

  return {
    documentIds: docs.map((d) => d.id),
    documentNames: docs.map((d) => d.name),
    summary: parsed.summary,
    sharedEquipmentTags: parsed.sharedEquipmentTags ?? [],
    consistentFindings: parsed.consistentFindings ?? [],
    inconsistencies: (parsed.inconsistencies ?? []).map((item) => ({
      ...item,
      severity:
        item.severity === 'High' || item.severity === 'Medium' || item.severity === 'Low'
          ? item.severity
          : 'Medium',
    })),
    informationGaps: parsed.informationGaps ?? [],
  };
}

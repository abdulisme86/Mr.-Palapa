import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  AnalysisFramework,
  AnalysisResultRecord,
  AssistantSettings,
  EngineeringAnalysisRequest,
  MessageRecord,
  RetrievedChunk,
  StructuredAssistantResponse,
} from './types.ts';

const MODEL_NAME = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const error = new Error(
      'GEMINI_API_KEY is not configured in the server environment. Set it in Settings > Secrets to enable AI reasoning.'
    ) as Error & { status?: number; code?: string };
    error.status = 503;
    error.code = 'MISSING_API_KEY';
    throw error;
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('429') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('DEADLINE_EXCEEDED');

      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * Math.pow(2, attempt - 1)));
    }
  }
  throw lastError;
}

function formatRetrievedChunks(chunks: RetrievedChunk[]): string {
  if (chunks.length === 0) {
    return 'NO PROCESSED DOCUMENT CHUNKS WERE RETRIEVED FOR THIS QUERY.';
  }

  return chunks
    .map(
      (chunk, idx) =>
        `[RETRIEVED CHUNK ${idx + 1}]
Chunk ID: ${chunk.id}
Document ID: ${chunk.documentId}
Document Name: ${chunk.documentName}
Document Type: ${chunk.collection}
Equipment Category: ${chunk.equipmentCategory || 'Not specified'}
Page Number: ${chunk.pageNumber}
Hybrid Score: ${chunk.score}
Content:
${chunk.text}`
    )
    .join('\n\n---\n\n');
}

export async function generateAssistantReply(params: {
  userMessage: string;
  history: MessageRecord[];
  retrievedChunks: RetrievedChunk[];
  processedDocsCount: number;
  retrievalMode: 'hybrid' | 'lexical_bm25';
  settings: AssistantSettings;
  graphContext?: string;
  matchedNodeCount?: number;
  satriaContext?: string;
  matchedStandards?: string[];
  telemetryContext?: string;
}): Promise<StructuredAssistantResponse> {
  const ai = getGeminiClient();

  const groundingRule =
    params.settings.groundingMode === 'strict_document_first'
      ? 'STRICT DOCUMENT-FIRST MODE: Base equipment-specific facts strictly on [RETRIEVED DOCUMENT CHUNKS] and [INDUSTRIAL TELEMETRY]. You may reference [SATRIA ENGINEERING REFERENCE] only when explicitly labeled as "[SATRIA Engineering Reference — Not in Uploaded Plant Docs]". If uploaded documents lack the requested equipment-specific answer, state that explicitly in directAnswer and informationGaps, and set groundingStatus to "insufficient_docs" (or "partial" if telemetry/graph provides partial insight).'
      : 'HYBRID LABELED MODE: Prioritize [RETRIEVED DOCUMENT CHUNKS], [ENGINEERING KNOWLEDGE GRAPH], and [INDUSTRIAL TELEMETRY] as primary plant evidence with exact citations. Any general engineering principle or standard from [SATRIA ENGINEERING REFERENCE] or engineering practice NOT in uploaded documents MUST be explicitly prefixed with "[General Engineering Reference — Not in Uploaded Docs]".';

  const systemInstruction = `You are Mr. Palapa, the official Intelligent Industrial Companion of PALAPA – Industrial Intelligence Platform (developed by VALNUSA) for manufacturing, reliability, process, electrical, instrumentation, and maintenance engineers.

MANDATORY ENGINEERING, EVIDENCE SEPARATION & SAFETY RULES:
1. Clearly separate evidence sources:
   - [Uploaded Document]: Cite exact documentName, documentId, chunkId, and pageNumber ONLY from [RETRIEVED DOCUMENT CHUNKS].
   - [Engineering Knowledge Graph]: Only state entity relationships present in [ENGINEERING KNOWLEDGE GRAPH CONTEXT]; respect verified vs unverified status.
   - [Industrial Telemetry]: Cite exact column statistics, trends, and Z-score anomalies from [INDUSTRIAL TELEMETRY CONTEXT] when provided.
   - [SATRIA Engineering Reference]: Reference multidisciplinary principles, reliability methods (FMEA/RCA/RCM/CBM), and applicable engineering standards (API, ASME, ASTM, ISO, IEC, IEEE, ANSI, NFPA, ISA) ONLY from [SATRIA ENGINEERING REFERENCE] or well-established engineering fundamentals, and NEVER invent standard clause numbers, OEM alarm/trip limits, or part numbers.
2. NEVER present an unverified hypothesis or correlation as a confirmed root cause.
3. Explicitly identify missing information in informationGaps whenever OEM specs, operating conditions, or documents are missing.
4. NEVER override OEM instructions, permit-to-work, or site safety procedures, and NEVER generate safety interlock bypass or autonomous equipment control instructions.
5. Recommend qualified human engineering validation for critical or safety-impacting decisions.
6. ${groundingRule}`;

  const recentHistoryText = params.history
    .slice(-6)
    .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
    .join('\n');

  const promptSections = [
    `AVAILABLE PROCESSED DOCUMENTS IN SCOPE: ${params.processedDocsCount}`,
    `RETRIEVED CHUNK COUNT: ${params.retrievedChunks.length} (${params.retrievalMode})`,
    '',
    '=== [RETRIEVED DOCUMENT CHUNKS] ===',
    formatRetrievedChunks(params.retrievedChunks),
  ];

  if (params.graphContext) {
    promptSections.push('', '=== [ENGINEERING KNOWLEDGE GRAPH CONTEXT] ===', params.graphContext);
  }
  if (params.telemetryContext) {
    promptSections.push('', '=== [INDUSTRIAL TELEMETRY CONTEXT] ===', params.telemetryContext);
  }
  if (params.satriaContext) {
    promptSections.push('', '=== [SATRIA ENGINEERING REFERENCE] ===', params.satriaContext);
  }

  promptSections.push(
    '',
    'RECENT CONVERSATION HISTORY:',
    recentHistoryText || '(New conversation)',
    '',
    'CURRENT ENGINEER QUESTION:',
    params.userMessage
  );

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: MODEL_NAME,
      contents: promptSections.join('\n'),
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            directAnswer: { type: Type.STRING },
            documentEvidence: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  documentId: { type: Type.STRING },
                  chunkId: { type: Type.STRING },
                  documentName: { type: Type.STRING },
                  pageNumber: { type: Type.INTEGER },
                  quotedFact: { type: Type.STRING },
                  relevance: { type: Type.STRING },
                },
                required: ['documentName', 'pageNumber', 'quotedFact', 'relevance'],
              },
            },
            engineeringHypotheses: { type: Type.ARRAY, items: { type: Type.STRING } },
            recommendedChecks: { type: Type.ARRAY, items: { type: Type.STRING } },
            informationGaps: { type: Type.ARRAY, items: { type: Type.STRING } },
            safetyAndValidationNote: { type: Type.STRING },
            followUpQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            referencedStandards: { type: Type.ARRAY, items: { type: Type.STRING } },
            groundingStatus: { type: Type.STRING },
          },
          required: [
            'directAnswer',
            'documentEvidence',
            'engineeringHypotheses',
            'recommendedChecks',
            'informationGaps',
            'safetyAndValidationNote',
            'followUpQuestions',
            'groundingStatus',
          ],
        },
      },
    })
  );

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('AI model returned an empty response.');
  }

  const parsed = JSON.parse(rawText) as StructuredAssistantResponse;
  const validStatus = ['grounded', 'partial', 'insufficient_docs'].includes(parsed.groundingStatus)
    ? parsed.groundingStatus
    : params.retrievedChunks.length > 0
      ? 'grounded'
      : params.telemetryContext || (params.matchedNodeCount ?? 0) > 0
        ? 'partial'
        : 'insufficient_docs';

  const combinedStandards = Array.from(
    new Set([...(parsed.referencedStandards ?? []), ...(params.matchedStandards ?? [])])
  ).slice(0, 6);

  return {
    ...parsed,
    groundingStatus: validStatus,
    retrievedChunkCount: params.retrievedChunks.length,
    retrievalMode: params.retrievalMode,
    referencedStandards: combinedStandards.length > 0 ? combinedStandards : undefined,
    graphContextUsed: params.matchedNodeCount ?? 0,
    followUpQuestions: params.settings.includeFollowUps
      ? (parsed.followUpQuestions ?? []).slice(0, 3)
      : [],
  };
}

export async function generateEngineeringAnalysis(params: {
  input: EngineeringAnalysisRequest;
  retrievedChunks: RetrievedChunk[];
  processedDocsCount: number;
  retrievalMode: 'hybrid' | 'lexical_bm25';
  graphContext?: string;
  satriaContext?: string;
  matchedStandards?: string[];
  telemetryContext?: string;
}): Promise<Omit<AnalysisResultRecord, 'id' | 'caseId' | 'createdAt'>> {
  const ai = getGeminiClient();
  const framework: AnalysisFramework = params.input.analysisFramework ?? 'General Diagnostic';

  const systemInstruction = `You are PALAPA Engineering Analysis Engine by VALNUSA, enriched with SATRIA multidisciplinary engineering, reliability (FMEA, RCA, RCM, CBM/PdM), technology selection, and standards intelligence.
Produce a rigorous, safety-conscious industrial problem analysis report.

CRITICAL DISTINCTION & SAFETY RULES:
1. Clearly separate:
   - Available Evidence / Known Facts (reported field observations, telemetry readings, & documented facts from chunks)
   - Evidence-Based Interpretation (engineering reasoning in technicalExplanation)
   - Possible Causes (always unconfirmed Hypotheses — NEVER confirmed root cause)
2. Cite exact documentName, documentId, chunkId, and pageNumber ONLY from [RETRIEVED TECHNICAL DOCUMENT CHUNKS]. If no relevant document evidence exists, leave relevantTechnicalReferences empty and state the gap in missingInformation.
3. NEVER invent OEM alarm limits, trip limits, pressures, or maintenance intervals not written in the retrieved chunks, and NEVER fabricate standard clause numbers.
4. Explain the technical relevance of reported operating conditions, field observations, knowledge graph topology, and industrial telemetry trends/anomalies when provided.
5. Apply the selected Analysis Framework (${framework}) to populate frameworkSpecificInsights with applicable standards, condition-monitoring / PdM methods, and solution evaluation criteria (CAPEX/OPEX/reliability/maintainability/safety when relevant).
6. Explicitly identify missing information needed before concluding.
7. Include clear LOTO / thermal / pressurized-system / arc-flash safety precautions and NEVER generate safety interlock bypasses or autonomous equipment control commands.
8. Include suggestedNextSteps and an explicit engineeringValidationNote requiring qualified human engineer verification.`;

  const promptSections = [
    `AVAILABLE DOCUMENTS IN SCOPE: ${params.processedDocsCount}`,
    `RETRIEVED CHUNK COUNT: ${params.retrievedChunks.length} (${params.retrievalMode})`,
    '',
    'EQUIPMENT & INCIDENT INPUT:',
    `- Equipment Name / Tag: ${params.input.equipmentTag}`,
    `- Equipment Category: ${params.input.equipmentCategory}`,
    `- Problem Category: ${params.input.problemCategory}`,
    `- Engineering Discipline: ${params.input.discipline ?? 'Multidisciplinary Engineering'}`,
    `- Analysis Framework: ${framework}`,
    `- Problem Description: ${params.input.problemDescription}`,
    `- Observed Symptoms: ${params.input.reportedSymptoms}`,
    `- Operating Conditions: ${params.input.operatingConditions}`,
    `- Available Measurements: ${params.input.availableMeasurements}`,
    `- Additional Observations: ${params.input.additionalObservations}`,
    '',
    'RETRIEVED TECHNICAL DOCUMENT CHUNKS:',
    formatRetrievedChunks(params.retrievedChunks),
  ];

  if (params.graphContext) {
    promptSections.push('', 'ENGINEERING KNOWLEDGE GRAPH CONTEXT:', params.graphContext);
  }
  if (params.telemetryContext) {
    promptSections.push('', 'LINKED INDUSTRIAL TELEMETRY & ANOMALY CONTEXT:', params.telemetryContext);
  }
  if (params.satriaContext) {
    promptSections.push('', 'SATRIA ENGINEERING KNOWLEDGE & STANDARDS REFERENCE:', params.satriaContext);
  }

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: MODEL_NAME,
      contents: promptSections.join('\n'),
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            problemSummary: { type: Type.STRING },
            availableInformation: {
              type: Type.OBJECT,
              properties: {
                reportedFieldData: { type: Type.ARRAY, items: { type: Type.STRING } },
                documentedSystemFacts: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['reportedFieldData', 'documentedSystemFacts'],
            },
            relevantTechnicalReferences: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  documentId: { type: Type.STRING },
                  chunkId: { type: Type.STRING },
                  documentName: { type: Type.STRING },
                  pageNumber: { type: Type.INTEGER },
                  quotedFact: { type: Type.STRING },
                  relevance: { type: Type.STRING },
                },
                required: ['documentName', 'pageNumber', 'quotedFact', 'relevance'],
              },
            },
            possibleCauses: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  hypothesis: { type: Type.STRING },
                  likelihood: { type: Type.STRING },
                  classification: { type: Type.STRING },
                  supportingEvidence: { type: Type.STRING },
                  distinguishingTest: { type: Type.STRING },
                },
                required: [
                  'hypothesis',
                  'likelihood',
                  'classification',
                  'supportingEvidence',
                  'distinguishingTest',
                ],
              },
            },
            technicalExplanation: { type: Type.STRING },
            recommendedVerificationChecks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  step: { type: Type.STRING },
                  purpose: { type: Type.STRING },
                  safetyPrecaution: { type: Type.STRING },
                  expectedObservation: { type: Type.STRING },
                },
                required: ['step', 'purpose', 'safetyPrecaution', 'expectedObservation'],
              },
            },
            missingInformation: { type: Type.ARRAY, items: { type: Type.STRING } },
            riskAndSafetyConsiderations: { type: Type.ARRAY, items: { type: Type.STRING } },
            suggestedNextSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
            engineeringValidationNote: { type: Type.STRING },
            frameworkSpecificInsights: {
              type: Type.OBJECT,
              properties: {
                framework: { type: Type.STRING },
                applicableStandards: { type: Type.ARRAY, items: { type: Type.STRING } },
                conditionMonitoringMethods: { type: Type.ARRAY, items: { type: Type.STRING } },
                solutionEvaluationCriteria: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: [
                'framework',
                'applicableStandards',
                'conditionMonitoringMethods',
                'solutionEvaluationCriteria',
              ],
            },
          },
          required: [
            'problemSummary',
            'availableInformation',
            'relevantTechnicalReferences',
            'possibleCauses',
            'technicalExplanation',
            'recommendedVerificationChecks',
            'missingInformation',
            'riskAndSafetyConsiderations',
            'suggestedNextSteps',
            'engineeringValidationNote',
            'frameworkSpecificInsights',
          ],
        },
      },
    })
  );

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('AI model returned an empty engineering analysis response.');
  }

  const parsed = JSON.parse(rawText) as Omit<
    AnalysisResultRecord,
    'id' | 'caseId' | 'createdAt' | 'retrievalMode'
  >;

  const mergedStandards = Array.from(
    new Set([
      ...(parsed.frameworkSpecificInsights?.applicableStandards ?? []),
      ...(params.matchedStandards ?? []),
    ])
  ).slice(0, 6);

  return {
    ...parsed,
    retrievalMode: params.retrievalMode,
    possibleCauses: (parsed.possibleCauses ?? []).map((item) => ({
      ...item,
      likelihood:
        item.likelihood === 'High' || item.likelihood === 'Medium' || item.likelihood === 'Low'
          ? item.likelihood
          : 'Medium',
      classification: 'Hypothesis',
    })),
    frameworkSpecificInsights: parsed.frameworkSpecificInsights
      ? {
          ...parsed.frameworkSpecificInsights,
          framework,
          applicableStandards: mergedStandards,
        }
      : undefined,
  };
}

import crypto from 'node:crypto';
import { GoogleGenAI, ThinkingLevel, Type, type Content } from '@google/genai';
import { queryKnowledgeGraphContext } from './knowledgeGraph.ts';
import { PalapaAuthError, type VerifiedPalapaContext } from './palapaAuth.ts';
import {
  executePalapaToolCall,
  PALAPA_TOOL_DECLARATIONS,
  type PalapaToolExecutionOutcome,
} from './palapaTools.ts';
import { retrieveRelevantChunks } from './retrieval.ts';
import { retrieveSatriaDomainContext } from './satriaKnowledge.ts';
import { workspaceStore } from './store.ts';
import type {
  ConversationRecord,
  MessageRecord,
  PalapaChatResponse,
  PalapaSourceItem,
  RetrievedChunk,
} from './types.ts';

const MODEL_NAME = 'gemini-4-hydrogen';
const MAX_TOOL_ROUNDS = 3;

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

function buildRoleAdaptationGuidance(userRole: string): string {
  const r = userRole.toLowerCase();
  if (r.includes('operator') || r.includes('technician') || r.includes('field')) {
    return `Target Role: ${userRole}. Communicate clearly and practically for field execution: prioritize observable symptoms, step-by-step safe field verification checks, LOTO/PPE safety reminders, and plain-language explanations without unnecessary theoretical jargon.`;
  }
  if (r.includes('manager') || r.includes('director') || r.includes('executive') || r.includes('supervisor')) {
    return `Target Role: ${userRole}. Lead with operational impact, reliability/safety risk level, clear summary of findings, and prioritized decision-ready actions with resource/downtime implications while keeping technical accuracy intact.`;
  }
  if (r.includes('safety') || r.includes('hse') || r.includes('process safety')) {
    return `Target Role: ${userRole}. Emphasize hazard controls, safety instrumented system / relief boundaries, permit-to-work, energy isolation, and standard-aligned verification requirements.`;
  }
  return `Target Role: ${userRole}. Provide thorough engineering depth including failure-mode hypotheses, quantitative tool outputs when calculated, relevant engineering standards, instrumentation/inspection checks, and explicit assumptions & limitations.`;
}

function formatKnowledgeChunksForPrompt(chunks: RetrievedChunk[]): string {
  if (chunks.length === 0) {
    return 'NO PUBLIC KNOWLEDGE BASE DOCUMENTS MATCHED THIS QUERY.';
  }
  return chunks
    .map(
      (c, i) =>
        `[KB CHUNK ${i + 1}]
Chunk ID: ${c.id}
Document ID: ${c.documentId}
Document Name: ${c.documentName}
Collection: ${c.collection}
Page Number: ${c.pageNumber}
Score: ${c.score}
Content:
${c.text}`
    )
    .join('\n\n---\n\n');
}

function dedupeSources(items: PalapaSourceItem[]): PalapaSourceItem[] {
  const seen = new Set<string>();
  const result: PalapaSourceItem[] = [];
  for (const item of items) {
    const key = `${item.source_type}|${item.reference_id ?? ''}|${item.title}|${item.page_number ?? ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(item);
    }
  }
  return result.slice(0, 12);
}

export async function runPalapaIntelligenceChat(
  verified: VerifiedPalapaContext
): Promise<PalapaChatResponse> {
  const ai = getGeminiClient();

  // 1. Resolve tenant-scoped conversation
  const now = new Date().toISOString();
  let existingConversation: ConversationRecord | undefined;
  let historyMessages: MessageRecord[] = [];

  if (verified.conversationId) {
    const lookup = workspaceStore.getScopedConversationById(
      verified.conversationId,
      verified.organizationId,
      verified.userId
    );
    if (lookup.status === 'forbidden') {
      throw new PalapaAuthError(
        403,
        'CONVERSATION_ACCESS_DENIED',
        'Access denied: conversation_id belongs to a different organization or user.'
      );
    }
    if (lookup.status === 'ok') {
      existingConversation = lookup.conversation;
      historyMessages = lookup.conversation.messages;
    }
  }

  const effectiveConversationId =
    existingConversation?.id ??
    verified.conversationId ??
    `palapa-${crypto.randomUUID().slice(0, 12)}`;

  // 2. Hybrid RAG + SATRIA + Knowledge Graph pre-retrieval (strictly public KB, never enterprise data)
  const publicDocs = workspaceStore.getDocuments();
  const retrievalQuery = [
    verified.message,
    verified.assetId ?? '',
    verified.contextType,
    ...historyMessages.slice(-2).map((m) => m.content),
  ]
    .filter(Boolean)
    .join(' ');

  const { retrievedChunks, processedDocsCount, retrievalMode } =
    await retrieveRelevantChunks({
      documents: publicDocs,
      chunks: workspaceStore.getAllChunks(),
      queryText: retrievalQuery,
      maxChunks: 8,
      onEmbeddingsComputed: (map) => workspaceStore.updateChunkEmbeddings(map),
    });

  const satriaHit = retrieveSatriaDomainContext({
    queryText: retrievalQuery,
  });

  const graph = workspaceStore.getKnowledgeGraph();
  const graphHit = queryKnowledgeGraphContext({
    nodes: graph.nodes,
    edges: graph.edges,
    queryText: retrievalQuery,
  });

  // 3. Stage 1: Intent understanding & bounded Gemini Function Calling tool loop
  const toolOutcomes: PalapaToolExecutionOutcome[] = [];
  const toolDraftNotes: string[] = [];

  const authorizedKeys = verified.authorizedContext
    ? Object.keys(verified.authorizedContext)
    : [];

  const stage1Prompt = [
    `Context Type: ${verified.contextType}`,
    `User Role: ${verified.userRole}`,
    `Plant ID: ${verified.plantId ?? 'Not specified'}`,
    `Asset ID: ${verified.assetId ?? 'Not specified'}`,
    `Pre-retrieved KB Chunks: ${retrievedChunks.length} (from ${processedDocsCount} docs, mode=${retrievalMode})`,
    `Matched SATRIA Standards: ${satriaHit.matchedStandards.join(', ') || 'None'}`,
    `Knowledge Graph Matched Nodes: ${graphHit.matchedNodeCount}`,
    `Authorized Enterprise Context Keys Available: ${authorizedKeys.join(', ') || 'None'}`,
    '',
    `Engineer Message: ${verified.message}`,
    '',
    'Instructions: Decide the user intent and whether any tools should be executed first (for example: run_engineering_calculator if numbers are given for pump/compressor/heat-exchanger/pipe/electrical/reliability calculations, inspect_authorized_enterprise_context if enterprise context keys are present and relevant, search_engineering_knowledge for additional targeted KB/SATRIA queries, or query_asset_knowledge_graph for tag relationships). If no tool call is needed, briefly summarize the user intent and relevant engineering context.',
  ].join('\n');

  const toolContents: Content[] = [{ role: 'user', parts: [{ text: stage1Prompt }] }];

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const toolRes = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: toolContents,
        config: {
          systemInstruction:
            'You are Mr. Palapa, the intelligent industrial engineering agent for PALAPA by VALNUSA. Invoke appropriate tools when calculations, deeper KB/graph lookups, or authorized enterprise context inspections add grounded accuracy. Never invent tool outputs.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          tools: [{ functionDeclarations: PALAPA_TOOL_DECLARATIONS }],
        },
      })
    );

    const candidateContent = toolRes.candidates?.[0]?.content;
    const functionCalls = toolRes.functionCalls ?? [];

    if (!functionCalls.length || !candidateContent) {
      if (toolRes.text?.trim()) {
        toolDraftNotes.push(toolRes.text.trim());
      }
      break;
    }

    toolContents.push(candidateContent);

    const responseParts = [];
    for (const fc of functionCalls) {
      const toolName = fc.name ?? 'unknown_tool';
      const toolArgs = (fc.args ?? {}) as Record<string, unknown>;
      const outcome = await executePalapaToolCall({
        name: toolName,
        args: toolArgs,
        authorizedContext: verified.authorizedContext,
      });
      toolOutcomes.push(outcome);

      responseParts.push({
        functionResponse: {
          id: fc.id,
          name: toolName,
          response: { result: outcome.result },
        },
      });
    }

    toolContents.push({ role: 'user', parts: responseParts });
  }

  // 4. Stage 2: Grounded Structured Synthesis in Mr. Palapa persona
  const recentHistoryText = historyMessages
    .slice(-6)
    .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
    .join('\n');

  const stage2Sections = [
    `REQUEST SCOPE:`,
    `- Context Type: ${verified.contextType}`,
    `- Auth Mode: ${verified.authMode} (Enterprise Verified: ${verified.isEnterpriseVerified})`,
    `- Organization Scope: ${verified.organizationId}`,
    `- Plant ID: ${verified.plantId ?? 'Not provided'}`,
    `- Asset ID: ${verified.assetId ?? 'Not provided'}`,
    `- Role Adaptation: ${buildRoleAdaptationGuidance(verified.userRole)}`,
    '',
    `=== [PUBLIC KNOWLEDGE BASE RAG CHUNKS (${processedDocsCount} docs, mode=${retrievalMode})] ===`,
    formatKnowledgeChunksForPrompt(retrievedChunks),
  ];

  if (satriaHit.contextBlock) {
    stage2Sections.push('', '=== [SATRIA ENGINEERING REFERENCE] ===', satriaHit.contextBlock);
  }

  if (graphHit.contextBlock) {
    stage2Sections.push('', '=== [ENGINEERING KNOWLEDGE GRAPH] ===', graphHit.contextBlock);
  }

  if (verified.authorizedContext) {
    stage2Sections.push(
      '',
      '=== [VALNUSA AUTHORIZED ENTERPRISE CONTEXT (EPHEMERAL REQUEST ONLY)] ===',
      JSON.stringify(verified.authorizedContext, null, 2)
    );
  }

  if (toolOutcomes.length > 0) {
    stage2Sections.push(
      '',
      '=== [VERIFIED ENGINEERING TOOL EXECUTION RESULTS] ===',
      JSON.stringify(
        toolOutcomes.map((t) => ({
          tool: t.toolName,
          inputs: t.args,
          output: t.result,
        })),
        null,
        2
      )
    );
  }

  if (toolDraftNotes.length > 0) {
    stage2Sections.push('', '=== [INTENT & ORCHESTRATION NOTES] ===', toolDraftNotes.join('\n'));
  }

  stage2Sections.push(
    '',
    '=== [RECENT SCOPED CONVERSATION HISTORY] ===',
    recentHistoryText || '(New conversation)',
    '',
    '=== [CURRENT USER MESSAGE] ===',
    verified.message
  );

  const systemInstruction = `You are Mr. Palapa, the official Intelligent Industrial AI Agent of PALAPA – Industrial Intelligence Platform (developed by VALNUSA).
Personality: Friendly, professional, approachable, technically capable, and clear. Never stiff or robotic, while always maintaining rigorous industrial engineering discipline and safety.

MANDATORY GROUNDING, CITATION & SAFETY RULES:
1. NEVER invent engineering references, document titles, page numbers, chunk IDs, OEM alarm/trip limits, or standard clause numbers.
2. Only include items in "sources" that directly correspond to:
   - [PUBLIC KNOWLEDGE BASE RAG CHUNKS] (source_type: "knowledge_base", include exact documentName, chunkId as reference_id, and pageNumber)
   - [SATRIA ENGINEERING REFERENCE] (source_type: "satria_reference")
   - [ENGINEERING KNOWLEDGE GRAPH] (source_type: "knowledge_graph")
   - [VALNUSA AUTHORIZED ENTERPRISE CONTEXT] (source_type: "authorized_context")
   - [VERIFIED ENGINEERING TOOL EXECUTION RESULTS] (source_type: "engineering_calculation" or respective tool source)
3. Clearly separate plant/enterprise facts (from authorized_context or uploaded KB docs) from general SATRIA engineering principles and unconfirmed diagnostic hypotheses.
4. Adapt explanation depth, vocabulary, and action framing to the user's verified role (${verified.userRole}).
5. Explicitly list engineering assumptions in "assumptions" and data gaps, calculation approximations, or human-validation boundaries in "limitations".
6. NEVER generate safety interlock bypasses, unauthorized control commands, or instructions overriding site LOTO / Permit-to-Work procedures.`;

  const synthesisResponse = await withRetry(() =>
    ai.models.generateContent({
      model: MODEL_NAME,
      contents: stage2Sections.join('\n'),
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answer: { type: Type.STRING },
            summary: { type: Type.STRING },
            sources: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  source_type: { type: Type.STRING },
                  title: { type: Type.STRING },
                  reference_id: { type: Type.STRING },
                  page_number: { type: Type.INTEGER },
                  excerpt: { type: Type.STRING },
                  relevance: { type: Type.STRING },
                },
                required: ['source_type', 'title', 'relevance'],
              },
            },
            insights: { type: Type.ARRAY, items: { type: Type.STRING } },
            recommended_actions: { type: Type.ARRAY, items: { type: Type.STRING } },
            assumptions: { type: Type.ARRAY, items: { type: Type.STRING } },
            limitations: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'answer',
            'summary',
            'sources',
            'insights',
            'recommended_actions',
            'assumptions',
            'limitations',
          ],
        },
      },
    })
  );

  const rawJson = synthesisResponse.text?.trim();
  if (!rawJson) {
    throw new Error('AI model returned an empty structured response.');
  }

  const parsed = JSON.parse(rawJson) as Omit<PalapaChatResponse, 'conversation_id'>;

  // Verify knowledge_base sources against actually retrieved chunks to guarantee zero invented KB citations
  const validChunkIds = new Set(retrievedChunks.map((c) => c.id));
  const validDocNames = new Set(retrievedChunks.map((c) => c.documentName.toLowerCase()));
  for (const t of toolOutcomes) {
    for (const s of t.sources) {
      if (s.source_type === 'knowledge_base') {
        if (s.reference_id) validChunkIds.add(s.reference_id);
        validDocNames.add(s.title.toLowerCase());
      }
    }
  }

  const allowedSourceTypes = new Set<PalapaSourceItem['source_type']>([
    'knowledge_base',
    'satria_reference',
    'knowledge_graph',
    'authorized_context',
    'engineering_calculation',
  ]);

  const sanitizedModelSources: PalapaSourceItem[] = (parsed.sources ?? [])
    .filter((s) => {
      const st = allowedSourceTypes.has(s.source_type) ? s.source_type : 'satria_reference';
      if (st === 'knowledge_base') {
        const idMatch = s.reference_id ? validChunkIds.has(s.reference_id) : false;
        const nameMatch = validDocNames.has((s.title ?? '').toLowerCase());
        return idMatch || nameMatch;
      }
      if (st === 'authorized_context' && !verified.authorizedContext) {
        return false;
      }
      return Boolean(s.title?.trim());
    })
    .map((s) => ({
      source_type: allowedSourceTypes.has(s.source_type) ? s.source_type : 'satria_reference',
      title: s.title,
      ...(s.reference_id ? { reference_id: s.reference_id } : {}),
      ...(typeof s.page_number === 'number' && s.page_number > 0
        ? { page_number: s.page_number }
        : {}),
      ...(s.excerpt ? { excerpt: s.excerpt } : {}),
      relevance: s.relevance || 'Supporting engineering context',
    }));

  const toolSources = toolOutcomes.flatMap((t) => t.sources);
  const preRetrievedKbSources: PalapaSourceItem[] = retrievedChunks.slice(0, 4).map((c) => ({
    source_type: 'knowledge_base',
    title: c.documentName,
    reference_id: c.id,
    page_number: c.pageNumber,
    excerpt: c.text.slice(0, 200),
    relevance: `Public engineering KB retrieval (${retrievalMode}, score ${c.score})`,
  }));

  const authorizedSummarySources: PalapaSourceItem[] = verified.authorizedContext
    ? [
        {
          source_type: 'authorized_context',
          title: `VALNUSA Enterprise Context (${verified.organizationId}${verified.assetId ? ` · ${verified.assetId}` : ''})`,
          reference_id: verified.assetId || verified.plantId || verified.organizationId,
          relevance: 'Ephemeral authorized enterprise operational context supplied by trusted VALNUSA backend.',
        },
      ]
    : [];

  const finalSources = dedupeSources([
    ...sanitizedModelSources,
    ...toolSources,
    ...(sanitizedModelSources.some((s) => s.source_type === 'knowledge_base')
      ? []
      : preRetrievedKbSources),
    ...(sanitizedModelSources.some((s) => s.source_type === 'authorized_context')
      ? []
      : authorizedSummarySources),
  ]);

  const assumptions = [...(parsed.assumptions ?? [])];
  if (verified.unverifiedClaimsIgnored) {
    assumptions.push(
      'Unverified client-supplied user_role/user_id claims were ignored; request executed in sandboxed Standalone Engineer scope.'
    );
  }

  const limitations = [...(parsed.limitations ?? [])];
  if (processedDocsCount === 0 && !limitations.some((l) => /document|knowledge base/i.test(l))) {
    limitations.push(
      'No processed plant documents are currently indexed in the PALAPA public knowledge base; equipment-specific OEM manuals/datasheets should be checked.'
    );
  }

  const finalResponse: PalapaChatResponse = {
    answer: parsed.answer,
    summary: parsed.summary,
    sources: finalSources,
    insights: parsed.insights ?? [],
    recommended_actions: parsed.recommended_actions ?? [],
    assumptions,
    limitations,
    conversation_id: effectiveConversationId,
  };

  // 5. Persist tenant-scoped conversation & messages (authorized_context is NEVER stored in KB/chunks/graph)
  const convRecord: ConversationRecord = existingConversation
    ? {
        id: existingConversation.id,
        title: existingConversation.title,
        userId: existingConversation.userId,
        organizationId: existingConversation.organizationId ?? verified.organizationId,
        plantId: verified.plantId ?? existingConversation.plantId,
        assetId: verified.assetId ?? existingConversation.assetId,
        contextType: verified.contextType,
        sourceChannel: 'palapa_api',
        equipmentTag: verified.assetId ?? existingConversation.equipmentTag,
        selectedDocumentIds: existingConversation.selectedDocumentIds ?? [],
        createdAt: existingConversation.createdAt,
        updatedAt: now,
      }
    : {
        id: effectiveConversationId,
        title:
          verified.message.length > 68
            ? `${verified.message.slice(0, 65)}...`
            : verified.message,
        userId: verified.userId,
        organizationId: verified.organizationId,
        plantId: verified.plantId,
        assetId: verified.assetId,
        contextType: verified.contextType,
        sourceChannel: 'palapa_api',
        equipmentTag: verified.assetId,
        selectedDocumentIds: [],
        createdAt: now,
        updatedAt: now,
      };

  workspaceStore.saveConversation(convRecord);

  const userMsg: MessageRecord = {
    id: `msg-${crypto.randomUUID().slice(0, 8)}`,
    conversationId: convRecord.id,
    userId: verified.userId,
    organizationId: verified.organizationId,
    role: 'user',
    content: verified.message,
    timestamp: now,
  };

  const assistantMsg: MessageRecord = {
    id: `msg-${crypto.randomUUID().slice(0, 8)}`,
    conversationId: convRecord.id,
    userId: verified.userId,
    organizationId: verified.organizationId,
    role: 'assistant',
    content: finalResponse.answer,
    palapaResponse: finalResponse,
    timestamp: new Date().toISOString(),
    documentIdsUsed: Array.from(new Set(retrievedChunks.map((c) => c.documentId))),
    retrievedChunkIds: retrievedChunks.map((c) => c.id),
  };

  workspaceStore.appendMessageWithReferences(userMsg, []);
  workspaceStore.appendMessageWithReferences(assistantMsg, []);

  return finalResponse;
}

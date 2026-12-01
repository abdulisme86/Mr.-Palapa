import fs from 'node:fs';
import path from 'node:path';
import type {
  AnalysisResultRecord,
  ConversationRecord,
  DocumentChunk,
  DocumentRecord,
  DocumentSummary,
  EngineeringCaseRecord,
  HydratedConversation,
  HydratedEngineeringCase,
  KnowledgeGraphEdge,
  KnowledgeGraphNode,
  MessageRecord,
  PidExtractionRecord,
  SourceReferenceRecord,
  StorageStatus,
  TelemetryDatasetRecord,
  UserRecord,
  WorkspaceSnapshot,
} from './types.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_FILE = path.join(DATA_DIR, 'palapa-store.json');

const DEFAULT_WORKSPACE_USER: UserRecord = {
  id: 'usr-lead-eng',
  name: 'Engineering Workspace',
  email: 'engineering@valnusa-industrial.local',
  role: 'Reliability & Maintenance Engineering',
  department: 'Plant Operations',
  createdAt: new Date().toISOString(),
};

function createEmptyWorkspaceSnapshot(): WorkspaceSnapshot {
  return {
    version: 2,
    users: [{ ...DEFAULT_WORKSPACE_USER }],
    documents: [],
    documentChunks: [],
    conversations: [],
    messages: [],
    engineeringCases: [],
    analysisResults: [],
    sourceReferences: [],
    knowledgeNodes: [],
    knowledgeEdges: [],
    pidExtractions: [],
    telemetryDatasets: [],
  };
}

class WorkspaceStore {
  private snapshot: WorkspaceSnapshot;

  constructor() {
    this.snapshot = this.loadOrSeed();
  }

  private loadOrSeed(): WorkspaceSnapshot {
    try {
      if (fs.existsSync(STORE_FILE)) {
        const raw = fs.readFileSync(STORE_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<WorkspaceSnapshot>;
        if (
          parsed &&
          parsed.version === 2 &&
          Array.isArray(parsed.users) &&
          Array.isArray(parsed.documents) &&
          Array.isArray(parsed.documentChunks) &&
          Array.isArray(parsed.conversations) &&
          Array.isArray(parsed.messages) &&
          Array.isArray(parsed.engineeringCases) &&
          Array.isArray(parsed.analysisResults) &&
          Array.isArray(parsed.sourceReferences)
        ) {
          return {
            ...(parsed as WorkspaceSnapshot),
            knowledgeNodes: Array.isArray(parsed.knowledgeNodes) ? parsed.knowledgeNodes : [],
            knowledgeEdges: Array.isArray(parsed.knowledgeEdges) ? parsed.knowledgeEdges : [],
            pidExtractions: Array.isArray(parsed.pidExtractions) ? parsed.pidExtractions : [],
            telemetryDatasets: Array.isArray(parsed.telemetryDatasets) ? parsed.telemetryDatasets : [],
          };
        }
      }
    } catch {
      // Fall back to fresh seeded snapshot if unreadable or older schema version
    }

    const emptySnapshot = createEmptyWorkspaceSnapshot();
    this.persistSnapshot(emptySnapshot);
    return emptySnapshot;
  }

  private persistSnapshot(data: WorkspaceSnapshot = this.snapshot): void {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tempFile = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tempFile, STORE_FILE);
  }

  getStorageStatus(): StorageStatus {
    return {
      mode: 'local_file_json',
      persistencePath: '.data/palapa-store.json',
      isDurableAcrossContainerRebuild: false,
      disclosure:
        'All 8 PRD data entities (users, documents, document chunks, conversations, messages, engineering cases, analysis results, and source references) are persisted locally at .data/palapa-store.json across server restarts. For Stage 3 multi-user pilot deployment, migrate to PostgreSQL/Firestore with authenticated per-user access isolation.',
      counts: {
        users: this.snapshot.users.length,
        documents: this.snapshot.documents.length,
        documentChunks: this.snapshot.documentChunks.length,
        conversations: this.snapshot.conversations.length,
        messages: this.snapshot.messages.length,
        engineeringCases: this.snapshot.engineeringCases.length,
        analysisResults: this.snapshot.analysisResults.length,
        sourceReferences: this.snapshot.sourceReferences.length,
        knowledgeNodes: this.snapshot.knowledgeNodes.length,
        knowledgeEdges: this.snapshot.knowledgeEdges.length,
        pidExtractions: this.snapshot.pidExtractions.length,
        telemetryDatasets: this.snapshot.telemetryDatasets.length,
      },
    };
  }

  // Users
  getUsers(): UserRecord[] {
    return this.snapshot.users;
  }

  getDefaultUser(): UserRecord {
    return this.snapshot.users[0];
  }

  // Documents & DocumentChunks (scoped by userId ownership)
  getDocuments(userId?: string): DocumentRecord[] {
    if (!userId) return this.snapshot.documents;
    return this.snapshot.documents.filter((d) => d.uploadedByUserId === userId);
  }

  getDocumentSummaries(userId?: string): DocumentSummary[] {
    return this.getDocuments(userId)
      .slice()
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
      .map((doc) => ({
        id: doc.id,
        name: doc.name,
        fileName: doc.fileName,
        collection: doc.collection,
        equipmentCategory: doc.equipmentCategory,
        equipmentTag: doc.equipmentTag,
        discipline: doc.discipline,
        mimeType: doc.mimeType,
        extractionMethod: doc.extractionMethod,
        classifiedType: doc.classifiedType,
        extractedTags: doc.extractedTags,
        confidenceScore: doc.confidenceScore,
        uncertainties: doc.uncertainties,
        uploadedByUserId: doc.uploadedByUserId,
        status: doc.status,
        errorMessage: doc.errorMessage,
        pageCount: doc.pageCount,
        chunkCount: doc.chunkCount,
        charCount: doc.charCount,
        fileSizeBytes: doc.fileSizeBytes,
        uploadedAt: doc.uploadedAt,
      }));
  }

  getDocumentById(id: string, userId?: string): DocumentRecord | undefined {
    const doc = this.snapshot.documents.find((d) => d.id === id);
    if (!doc) return undefined;
    if (userId && doc.uploadedByUserId !== userId) return undefined;
    return doc;
  }

  getChunksForDocument(documentId: string): Array<Omit<DocumentChunk, 'embedding'>> {
    return this.snapshot.documentChunks
      .filter((c) => c.documentId === documentId)
      .sort((a, b) => a.pageNumber - b.pageNumber || a.chunkIndex - b.chunkIndex)
      .map(({ embedding: _emb, ...rest }) => rest);
  }

  getAllChunks(): DocumentChunk[] {
    return this.snapshot.documentChunks;
  }

  updateChunkEmbeddings(embeddingsById: Map<string, number[]>): void {
    if (embeddingsById.size === 0) return;
    let updated = false;
    for (const chunk of this.snapshot.documentChunks) {
      const emb = embeddingsById.get(chunk.id);
      if (emb) {
        chunk.embedding = emb;
        updated = true;
      }
    }
    if (updated) {
      this.persistSnapshot();
    }
  }

  addDocumentWithChunks(doc: DocumentRecord, chunks: DocumentChunk[]): void {
    this.snapshot.documents.unshift(doc);
    if (chunks.length > 0) {
      this.snapshot.documentChunks.push(...chunks);
    }
    this.persistSnapshot();
  }

  deleteDocument(id: string, userId?: string): boolean {
    const idx = this.snapshot.documents.findIndex(
      (d) => d.id === id && (!userId || d.uploadedByUserId === userId)
    );
    if (idx === -1) return false;
    this.snapshot.documents.splice(idx, 1);
    this.snapshot.documentChunks = this.snapshot.documentChunks.filter(
      (c) => c.documentId !== id
    );
    this.persistSnapshot();
    return true;
  }

  // Conversations & Messages (standalone UI excludes enterprise VALNUSA tenant conversations)
  getHydratedConversations(userId?: string): HydratedConversation[] {
    return this.snapshot.conversations
      .filter(
        (c) =>
          (!c.organizationId || c.organizationId === 'standalone') &&
          (!userId || c.userId === userId)
      )
      .slice()
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((conv) => ({
        ...conv,
        messages: this.snapshot.messages
          .filter((m) => m.conversationId === conv.id)
          .sort((a, b) => a.timestamp.localeCompare(b.timestamp)),
      }));
  }

  getHydratedConversationById(id: string, userId?: string): HydratedConversation | undefined {
    const conv = this.snapshot.conversations.find(
      (c) =>
        c.id === id &&
        (!c.organizationId || c.organizationId === 'standalone') &&
        (!userId || c.userId === userId)
    );
    if (!conv) return undefined;
    return {
      ...conv,
      messages: this.snapshot.messages
        .filter((m) => m.conversationId === conv.id)
        .sort((a, b) => a.timestamp.localeCompare(b.timestamp)),
    };
  }

  /**
   * Strict multi-tenant lookup for /api/palapa/chat.
   * Prevents cross-organization and cross-user conversation_id access or collision.
   */
  getScopedConversationById(
    id: string,
    organizationId: string,
    userId: string
  ):
    | { status: 'not_found' }
    | { status: 'forbidden' }
    | { status: 'ok'; conversation: HydratedConversation } {
    const conv = this.snapshot.conversations.find((c) => c.id === id);
    if (!conv) {
      return { status: 'not_found' };
    }

    const convOrg = conv.organizationId || 'standalone';
    if (convOrg !== organizationId || conv.userId !== userId) {
      return { status: 'forbidden' };
    }

    return {
      status: 'ok',
      conversation: {
        ...conv,
        messages: this.snapshot.messages
          .filter(
            (m) =>
              m.conversationId === conv.id &&
              (!m.organizationId || m.organizationId === organizationId)
          )
          .sort((a, b) => a.timestamp.localeCompare(b.timestamp)),
      },
    };
  }

  saveConversation(conv: ConversationRecord): void {
    const existingIdx = this.snapshot.conversations.findIndex((c) => c.id === conv.id);
    if (existingIdx >= 0) {
      this.snapshot.conversations[existingIdx] = conv;
    } else {
      this.snapshot.conversations.unshift(conv);
    }
    this.persistSnapshot();
  }

  appendMessageWithReferences(
    message: MessageRecord,
    references: SourceReferenceRecord[]
  ): void {
    this.snapshot.messages.push(message);
    if (references.length > 0) {
      this.snapshot.sourceReferences.push(...references);
    }
    this.persistSnapshot();
  }

  deleteConversation(id: string, userId?: string): boolean {
    const idx = this.snapshot.conversations.findIndex(
      (c) => c.id === id && (!userId || c.userId === userId)
    );
    if (idx === -1) return false;
    this.snapshot.conversations.splice(idx, 1);
    const deletedMsgIds = new Set(
      this.snapshot.messages.filter((m) => m.conversationId === id).map((m) => m.id)
    );
    this.snapshot.messages = this.snapshot.messages.filter((m) => m.conversationId !== id);
    this.snapshot.sourceReferences = this.snapshot.sourceReferences.filter(
      (r) => !(r.parentType === 'message' && deletedMsgIds.has(r.parentId))
    );
    this.persistSnapshot();
    return true;
  }

  // Engineering Cases & Analysis Results
  private hydrateCase(caseRec: EngineeringCaseRecord): HydratedEngineeringCase | undefined {
    const result = this.snapshot.analysisResults.find((r) => r.caseId === caseRec.id);
    if (!result) return undefined;
    return {
      ...caseRec,
      problemSummary: result.problemSummary,
      availableInformation: result.availableInformation,
      relevantTechnicalReferences: result.relevantTechnicalReferences,
      possibleCauses: result.possibleCauses,
      technicalExplanation: result.technicalExplanation,
      recommendedVerificationChecks: result.recommendedVerificationChecks,
      missingInformation: result.missingInformation,
      riskAndSafetyConsiderations: result.riskAndSafetyConsiderations,
      suggestedNextSteps: result.suggestedNextSteps,
      engineeringValidationNote: result.engineeringValidationNote,
      retrievalMode: result.retrievalMode,
      frameworkSpecificInsights: result.frameworkSpecificInsights,
    };
  }

  getEngineeringCases(userId?: string): HydratedEngineeringCase[] {
    return this.snapshot.engineeringCases
      .filter((c) => !userId || c.userId === userId)
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((c) => this.hydrateCase(c))
      .filter((c): c is HydratedEngineeringCase => Boolean(c));
  }

  getEngineeringCaseById(id: string, userId?: string): HydratedEngineeringCase | undefined {
    const caseRec = this.snapshot.engineeringCases.find(
      (c) => c.id === id && (!userId || c.userId === userId)
    );
    if (!caseRec) return undefined;
    return this.hydrateCase(caseRec);
  }

  addEngineeringCaseWithResult(
    engineeringCase: EngineeringCaseRecord,
    analysisResult: AnalysisResultRecord,
    references: SourceReferenceRecord[]
  ): void {
    this.snapshot.engineeringCases.unshift(engineeringCase);
    this.snapshot.analysisResults.unshift(analysisResult);
    if (references.length > 0) {
      this.snapshot.sourceReferences.push(...references);
    }
    this.persistSnapshot();
  }

  deleteEngineeringCase(id: string, userId?: string): boolean {
    const idx = this.snapshot.engineeringCases.findIndex(
      (c) => c.id === id && (!userId || c.userId === userId)
    );
    if (idx === -1) return false;
    this.snapshot.engineeringCases.splice(idx, 1);
    this.snapshot.analysisResults = this.snapshot.analysisResults.filter((r) => r.caseId !== id);
    this.snapshot.sourceReferences = this.snapshot.sourceReferences.filter(
      (r) => !(r.parentType === 'engineering_case' && r.parentId === id)
    );
    this.persistSnapshot();
    return true;
  }

  // SATRIA Domain 4: Knowledge Graph
  getKnowledgeGraph(): { nodes: KnowledgeGraphNode[]; edges: KnowledgeGraphEdge[] } {
    return {
      nodes: this.snapshot.knowledgeNodes,
      edges: this.snapshot.knowledgeEdges,
    };
  }

  mergeKnowledgeGraph(
    newNodes: KnowledgeGraphNode[],
    newEdges: KnowledgeGraphEdge[]
  ): { addedNodes: number; addedEdges: number } {
    const existingById = new Map(this.snapshot.knowledgeNodes.map((n) => [n.id, n]));
    const existingByKey = new Map(
      this.snapshot.knowledgeNodes.map((n) => [
        `${n.type}:${(n.tag || n.label).trim().toLowerCase()}`,
        n,
      ])
    );

    const idRemap = new Map<string, string>();
    let addedNodes = 0;

    for (const node of newNodes) {
      const key = `${node.type}:${(node.tag || node.label).trim().toLowerCase()}`;
      const match = existingById.get(node.id) ?? existingByKey.get(key);
      if (match) {
        idRemap.set(node.id, match.id);
        if (node.verified && !match.verified) match.verified = true;
        if (node.confidence > match.confidence) match.confidence = node.confidence;
        if (!match.description && node.description) match.description = node.description;
      } else {
        this.snapshot.knowledgeNodes.push(node);
        existingById.set(node.id, node);
        existingByKey.set(key, node);
        idRemap.set(node.id, node.id);
        addedNodes++;
      }
    }

    const existingEdgeKeys = new Set(
      this.snapshot.knowledgeEdges.map(
        (e) => `${e.sourceId}->${e.relation.toLowerCase()}->${e.targetId}`
      )
    );
    let addedEdges = 0;

    for (const edge of newEdges) {
      const sourceId = idRemap.get(edge.sourceId) ?? edge.sourceId;
      const targetId = idRemap.get(edge.targetId) ?? edge.targetId;
      if (sourceId === targetId) continue;
      const key = `${sourceId}->${edge.relation.toLowerCase()}->${targetId}`;
      if (!existingEdgeKeys.has(key)) {
        this.snapshot.knowledgeEdges.push({
          ...edge,
          sourceId,
          targetId,
        });
        existingEdgeKeys.add(key);
        addedEdges++;
      }
    }

    if (addedNodes > 0 || addedEdges > 0) {
      this.persistSnapshot();
    }
    return { addedNodes, addedEdges };
  }

  deleteKnowledgeNode(id: string): boolean {
    const idx = this.snapshot.knowledgeNodes.findIndex((n) => n.id === id);
    if (idx === -1) return false;
    this.snapshot.knowledgeNodes.splice(idx, 1);
    this.snapshot.knowledgeEdges = this.snapshot.knowledgeEdges.filter(
      (e) => e.sourceId !== id && e.targetId !== id
    );
    this.persistSnapshot();
    return true;
  }

  // SATRIA Domain 5: P&ID Extractions
  getPidExtractions(): PidExtractionRecord[] {
    return this.snapshot.pidExtractions
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getPidExtractionById(id: string): PidExtractionRecord | undefined {
    return this.snapshot.pidExtractions.find((p) => p.id === id);
  }

  savePidExtraction(record: PidExtractionRecord): void {
    const idx = this.snapshot.pidExtractions.findIndex((p) => p.id === record.id);
    if (idx >= 0) {
      this.snapshot.pidExtractions[idx] = record;
    } else {
      this.snapshot.pidExtractions.unshift(record);
    }
    this.persistSnapshot();
  }

  deletePidExtraction(id: string): boolean {
    const idx = this.snapshot.pidExtractions.findIndex((p) => p.id === id);
    if (idx === -1) return false;
    this.snapshot.pidExtractions.splice(idx, 1);
    this.persistSnapshot();
    return true;
  }

  // SATRIA Domain 9: Telemetry Datasets
  getTelemetryDatasets(): TelemetryDatasetRecord[] {
    return this.snapshot.telemetryDatasets
      .slice()
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  }

  getTelemetryDatasetById(id: string): TelemetryDatasetRecord | undefined {
    return this.snapshot.telemetryDatasets.find((t) => t.id === id);
  }

  addTelemetryDataset(dataset: TelemetryDatasetRecord): void {
    this.snapshot.telemetryDatasets.unshift(dataset);
    this.persistSnapshot();
  }

  deleteTelemetryDataset(id: string): boolean {
    const idx = this.snapshot.telemetryDatasets.findIndex((t) => t.id === id);
    if (idx === -1) return false;
    this.snapshot.telemetryDatasets.splice(idx, 1);
    this.persistSnapshot();
    return true;
  }

  clearWorkspace(): void {
    this.snapshot = createEmptyWorkspaceSnapshot();
    this.persistSnapshot();
  }
}

export const workspaceStore = new WorkspaceStore();

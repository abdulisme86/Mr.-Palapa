import type {
  AssistantSettings,
  ConversationRecord,
  DashboardData,
  DocumentChunk,
  DocumentCollection,
  DocumentComparisonResult,
  DocumentDetail,
  DocumentSummary,
  EngineeringAnalysisRequest,
  EngineeringAnalysisResult,
  EngineeringCalculationResult,
  EngineeringDiscipline,
  KnowledgeGraphEdge,
  KnowledgeGraphNode,
  PidExtractionRecord,
  SatriaKnowledgeCatalog,
  StorageStatus,
  TelemetryDatasetRecord,
  UserRecord,
} from './types';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || `Request failed with status ${response.status}`);
  }
  return data;
}

export const api = {
  getDashboard(): Promise<DashboardData> {
    return requestJson<DashboardData>('/api/dashboard');
  },

  getStorageStatus(): Promise<{ storage: StorageStatus }> {
    return requestJson<{ storage: StorageStatus }>('/api/storage/status');
  },

  getUsers(): Promise<{ users: UserRecord[] }> {
    return requestJson<{ users: UserRecord[] }>('/api/users');
  },

  getSatriaCatalog(): Promise<{ catalog: SatriaKnowledgeCatalog }> {
    return requestJson<{ catalog: SatriaKnowledgeCatalog }>('/api/satria/catalog');
  },

  runEngineeringCalculation(params: {
    calculatorId:
      | 'pump_hydraulic_power'
      | 'compressor_power_ratio'
      | 'heat_exchanger_lmtd'
      | 'pipe_velocity_reynolds'
      | 'electrical_3phase_power'
      | 'reliability_availability';
    inputs: Record<string, number>;
  }): Promise<{ result: EngineeringCalculationResult }> {
    return requestJson<{ result: EngineeringCalculationResult }>('/api/engineering/calculate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
  },

  getDocuments(): Promise<{ documents: DocumentSummary[] }> {
    return requestJson<{ documents: DocumentSummary[] }>('/api/documents');
  },

  getDocumentDetail(
    id: string
  ): Promise<{ document: DocumentDetail; chunks: DocumentChunk[] }> {
    return requestJson<{ document: DocumentDetail; chunks: DocumentChunk[] }>(
      `/api/documents/${encodeURIComponent(id)}`
    );
  },

  async uploadPdf(params: {
    file: File;
    collection: DocumentCollection;
    name?: string;
    equipmentCategory?: string;
    equipmentTag?: string;
    discipline?: EngineeringDiscipline;
  }): Promise<{
    document: DocumentSummary;
    chunkCount?: number;
    extractionFailed: boolean;
    error?: string;
  }> {
    const formData = new FormData();
    formData.append('file', params.file);
    formData.append('collection', params.collection);
    if (params.name) formData.append('name', params.name);
    if (params.equipmentCategory) formData.append('equipmentCategory', params.equipmentCategory);
    if (params.equipmentTag) formData.append('equipmentTag', params.equipmentTag);
    if (params.discipline) formData.append('discipline', params.discipline);

    const response = await fetch('/api/documents/upload', {
      method: 'POST',
      body: formData,
    });
    const data = (await response.json().catch(() => ({}))) as {
      document?: DocumentSummary;
      chunkCount?: number;
      error?: string;
    };

    if (response.status === 422 && data.document) {
      return {
        document: data.document,
        chunkCount: data.chunkCount,
        extractionFailed: true,
        error: data.error,
      };
    }

    if (!response.ok || !data.document) {
      throw new Error(data.error || `Upload failed (${response.status})`);
    }

    return {
      document: data.document,
      chunkCount: data.chunkCount,
      extractionFailed: false,
    };
  },

  compareDocuments(documentIds: string[]): Promise<{ comparison: DocumentComparisonResult }> {
    return requestJson<{ comparison: DocumentComparisonResult }>('/api/documents/compare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ documentIds }),
    });
  },

  deleteDocument(id: string): Promise<{ deleted: boolean; id: string }> {
    return requestJson<{ deleted: boolean; id: string }>(
      `/api/documents/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
  },

  // Domain 4: Knowledge Graph
  getKnowledgeGraph(): Promise<{ nodes: KnowledgeGraphNode[]; edges: KnowledgeGraphEdge[] }> {
    return requestJson<{ nodes: KnowledgeGraphNode[]; edges: KnowledgeGraphEdge[] }>(
      '/api/knowledge-graph'
    );
  },

  extractKnowledgeGraphFromDocument(documentId: string): Promise<{
    addedNodes: number;
    addedEdges: number;
    graph: { nodes: KnowledgeGraphNode[]; edges: KnowledgeGraphEdge[] };
  }> {
    return requestJson('/api/knowledge-graph/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ documentId }),
    });
  },

  deleteKnowledgeNode(id: string): Promise<{
    deleted: boolean;
    id: string;
    graph: { nodes: KnowledgeGraphNode[]; edges: KnowledgeGraphEdge[] };
  }> {
    return requestJson(`/api/knowledge-graph/nodes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // Domain 5: P&ID -> Knowledge Graph
  getPidExtractions(): Promise<{ extractions: PidExtractionRecord[] }> {
    return requestJson<{ extractions: PidExtractionRecord[] }>('/api/pid');
  },

  extractPidFromDocument(documentId: string): Promise<{
    extraction: PidExtractionRecord;
    graphAdded: { addedNodes: number; addedEdges: number };
  }> {
    return requestJson('/api/pid/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ documentId }),
    });
  },

  async extractPidFromFile(params: {
    file: File;
    name?: string;
    equipmentTag?: string;
  }): Promise<{
    extraction: PidExtractionRecord;
    graphAdded: { addedNodes: number; addedEdges: number };
  }> {
    const formData = new FormData();
    formData.append('file', params.file);
    if (params.name) formData.append('name', params.name);
    if (params.equipmentTag) formData.append('equipmentTag', params.equipmentTag);
    const response = await fetch('/api/pid/extract', {
      method: 'POST',
      body: formData,
    });
    const data = (await response.json().catch(() => ({}))) as {
      extraction?: PidExtractionRecord;
      graphAdded?: { addedNodes: number; addedEdges: number };
      error?: string;
    };
    if (!response.ok || !data.extraction) {
      throw new Error(data.error || `P&ID extraction failed (${response.status})`);
    }
    return {
      extraction: data.extraction,
      graphAdded: data.graphAdded ?? { addedNodes: 0, addedEdges: 0 },
    };
  },

  verifyPidExtraction(
    id: string,
    verificationNotes?: string
  ): Promise<{ extraction: PidExtractionRecord }> {
    return requestJson<{ extraction: PidExtractionRecord }>(
      `/api/pid/${encodeURIComponent(id)}/verify`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verificationNotes }),
      }
    );
  },

  deletePidExtraction(id: string): Promise<{ deleted: boolean; id: string }> {
    return requestJson<{ deleted: boolean; id: string }>(
      `/api/pid/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
  },

  // Domain 9: Industrial Data & Telemetry
  getTelemetryDatasets(): Promise<{ datasets: TelemetryDatasetRecord[] }> {
    return requestJson<{ datasets: TelemetryDatasetRecord[] }>('/api/telemetry');
  },

  async uploadTelemetryFile(params: {
    file: File;
    name?: string;
    equipmentTag?: string;
    systemDomain?: string;
  }): Promise<{ dataset: TelemetryDatasetRecord }> {
    const formData = new FormData();
    formData.append('file', params.file);
    if (params.name) formData.append('name', params.name);
    if (params.equipmentTag) formData.append('equipmentTag', params.equipmentTag);
    if (params.systemDomain) formData.append('systemDomain', params.systemDomain);
    const response = await fetch('/api/telemetry/upload', {
      method: 'POST',
      body: formData,
    });
    const data = (await response.json().catch(() => ({}))) as {
      dataset?: TelemetryDatasetRecord;
      error?: string;
    };
    if (!response.ok || !data.dataset) {
      throw new Error(data.error || `Telemetry upload failed (${response.status})`);
    }
    return { dataset: data.dataset };
  },

  deleteTelemetryDataset(id: string): Promise<{ deleted: boolean; id: string }> {
    return requestJson<{ deleted: boolean; id: string }>(
      `/api/telemetry/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
  },

  sendAssistantMessage(params: {
    conversationId?: string | null;
    message: string;
    selectedDocumentIds: string[];
    telemetryDatasetIds?: string[];
    discipline?: string;
    settings: AssistantSettings;
  }): Promise<{ conversation: ConversationRecord }> {
    return requestJson<{ conversation: ConversationRecord }>('/api/assistant/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
  },

  getConversations(): Promise<{ conversations: ConversationRecord[] }> {
    return requestJson<{ conversations: ConversationRecord[] }>('/api/conversations');
  },

  deleteConversation(id: string): Promise<{ deleted: boolean }> {
    return requestJson<{ deleted: boolean }>(`/api/conversations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  runEngineeringAnalysis(
    input: EngineeringAnalysisRequest
  ): Promise<{ analysis: EngineeringAnalysisResult }> {
    return requestJson<{ analysis: EngineeringAnalysisResult }>('/api/analysis/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  getAnalyses(): Promise<{ analyses: EngineeringAnalysisResult[] }> {
    return requestJson<{ analyses: EngineeringAnalysisResult[] }>('/api/analyses');
  },

  deleteAnalysis(id: string): Promise<{ deleted: boolean }> {
    return requestJson<{ deleted: boolean }>(`/api/analyses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  resetWorkspace(): Promise<{ reset: boolean }> {
    return requestJson<{ reset: boolean }>('/api/workspace/reset', {
      method: 'POST',
    });
  },
};

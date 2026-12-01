export type DocumentCollection =
  | 'Equipment Manuals'
  | 'Technical Datasheets'
  | 'Maintenance Reports'
  | 'SOP & Work Instructions'
  | 'Inspection Reports'
  | 'P&ID'
  | 'PFD'
  | 'Engineering Drawings'
  | 'Electrical & Control Diagrams'
  | 'Technical Specifications'
  | 'Engineering Reports'
  | 'Standards & Codes';

export type DocumentStatus = 'Processed' | 'Processing' | 'Failed';

export type EngineeringDiscipline =
  | 'Mechanical Engineering'
  | 'Electrical Engineering'
  | 'Instrumentation Engineering'
  | 'Chemical Engineering'
  | 'Process Engineering'
  | 'Industrial Engineering'
  | 'Control Systems Engineering'
  | 'Energy Engineering'
  | 'Civil & Structural Engineering'
  | 'Multidisciplinary Engineering';

export type AnalysisFramework =
  | 'General Diagnostic'
  | 'FMEA'
  | 'RCA'
  | 'RCM'
  | 'CBM & PdM'
  | 'Technology Selection'
  | 'Design Review & Sizing';

// 1. Users
export interface UserRecord {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  createdAt: string;
}

export interface DocumentPage {
  pageNumber: number;
  text: string;
}

// 2. Documents
export interface DocumentRecord {
  id: string;
  name: string;
  fileName: string;
  collection: DocumentCollection; // Document Type
  equipmentCategory?: string;
  equipmentTag?: string;
  discipline?: EngineeringDiscipline;
  mimeType?: string;
  extractionMethod?: 'pdf_text' | 'gemini_multimodal_ocr' | 'text_file';
  classifiedType?: string;
  extractedTags?: string[];
  confidenceScore?: number;
  uncertainties?: string[];
  uploadedByUserId: string;
  status: DocumentStatus;
  errorMessage?: string;
  pageCount: number;
  chunkCount: number;
  charCount: number;
  fileSizeBytes: number;
  uploadedAt: string;
  pages: DocumentPage[];
}

export interface DocumentSummary {
  id: string;
  name: string;
  fileName: string;
  collection: DocumentCollection;
  equipmentCategory?: string;
  equipmentTag?: string;
  discipline?: EngineeringDiscipline;
  mimeType?: string;
  extractionMethod?: 'pdf_text' | 'gemini_multimodal_ocr' | 'text_file';
  classifiedType?: string;
  extractedTags?: string[];
  confidenceScore?: number;
  uncertainties?: string[];
  uploadedByUserId: string;
  status: DocumentStatus;
  errorMessage?: string;
  pageCount: number;
  chunkCount: number;
  charCount: number;
  fileSizeBytes: number;
  uploadedAt: string;
}

// 3. Document Pages / Chunks
export interface DocumentChunk {
  id: string;
  documentId: string;
  documentName: string;
  collection: DocumentCollection;
  equipmentCategory?: string;
  equipmentTag?: string;
  pageNumber: number;
  chunkIndex: number;
  text: string;
  charCount: number;
  embedding?: number[];
}

export interface RetrievedChunk extends Omit<DocumentChunk, 'embedding'> {
  score: number;
  semanticScore?: number;
  lexicalScore?: number;
}

// 8. Source References
export interface SourceReferenceRecord {
  id: string;
  parentType: 'message' | 'engineering_case';
  parentId: string;
  documentId?: string;
  documentName: string;
  chunkId?: string;
  pageNumber: number;
  quotedFact: string;
  relevance: string;
}

export interface CitationReference {
  documentId?: string;
  chunkId?: string;
  documentName: string;
  pageNumber: number;
  quotedFact: string;
  relevance: string;
}

export interface StructuredAssistantResponse {
  directAnswer: string;
  documentEvidence: CitationReference[];
  engineeringHypotheses: string[];
  recommendedChecks: string[];
  informationGaps: string[];
  safetyAndValidationNote: string;
  followUpQuestions: string[];
  groundingStatus: 'grounded' | 'partial' | 'insufficient_docs';
  retrievedChunkCount?: number;
  retrievalMode?: 'hybrid' | 'lexical_bm25';
  referencedStandards?: string[];
  graphContextUsed?: number;
}

export type PalapaContextType =
  | 'general'
  | 'troubleshooting'
  | 'maintenance'
  | 'asset_health'
  | 'reliability'
  | 'process_engineering'
  | 'calculation'
  | 'document_qa'
  | 'safety_review';

export interface PalapaSourceItem {
  source_type:
    | 'knowledge_base'
    | 'satria_reference'
    | 'knowledge_graph'
    | 'authorized_context'
    | 'engineering_calculation';
  title: string;
  reference_id?: string;
  page_number?: number;
  excerpt?: string;
  relevance: string;
}

export interface PalapaChatRequest {
  message: string;
  user_id?: string;
  organization_id?: string;
  user_role?: string;
  context_type?: PalapaContextType;
  plant_id?: string;
  asset_id?: string;
  conversation_id?: string;
  authorized_context?: Record<string, unknown>;
}

export interface PalapaChatResponse {
  answer: string;
  summary: string;
  sources: PalapaSourceItem[];
  insights: string[];
  recommended_actions: string[];
  assumptions: string[];
  limitations: string[];
  conversation_id: string;
}

// 5. Messages
export interface MessageRecord {
  id: string;
  conversationId: string;
  userId?: string;
  organizationId?: string;
  role: 'user' | 'assistant';
  content: string;
  structured?: StructuredAssistantResponse;
  palapaResponse?: PalapaChatResponse;
  timestamp: string;
  documentIdsUsed?: string[];
  retrievedChunkIds?: string[];
}

// 4. Conversations
export interface ConversationRecord {
  id: string;
  title: string;
  userId: string;
  organizationId?: string;
  plantId?: string;
  assetId?: string;
  contextType?: PalapaContextType;
  sourceChannel?: 'standalone_ui' | 'palapa_api';
  equipmentTag?: string;
  selectedDocumentIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface HydratedConversation extends ConversationRecord {
  messages: MessageRecord[];
}

export type ProblemCategory =
  | 'Mechanical'
  | 'Electrical'
  | 'Instrumentation & Control'
  | 'Process'
  | 'Production & Quality'
  | 'Utilities';

export interface EngineeringAnalysisRequest {
  equipmentTag: string;
  equipmentCategory: string;
  problemCategory: ProblemCategory;
  discipline?: EngineeringDiscipline;
  analysisFramework?: AnalysisFramework;
  telemetryDatasetId?: string;
  problemDescription: string;
  reportedSymptoms: string;
  operatingConditions: string;
  availableMeasurements: string;
  additionalObservations: string;
  selectedDocumentIds: string[];
}

export interface PossibleCauseHypothesis {
  hypothesis: string;
  likelihood: 'High' | 'Medium' | 'Low';
  classification: 'Hypothesis';
  supportingEvidence: string;
  distinguishingTest: string;
}

export interface VerificationCheckItem {
  step: string;
  purpose: string;
  safetyPrecaution: string;
  expectedObservation: string;
}

// 6. Engineering Cases
export interface EngineeringCaseRecord {
  id: string;
  userId: string;
  createdAt: string;
  input: EngineeringAnalysisRequest;
  retrievedChunkIds?: string[];
}

// 7. Analysis Results
export interface AnalysisResultRecord {
  id: string;
  caseId: string;
  createdAt: string;
  problemSummary: string;
  availableInformation: {
    reportedFieldData: string[];
    documentedSystemFacts: string[];
  };
  relevantTechnicalReferences: CitationReference[];
  possibleCauses: PossibleCauseHypothesis[];
  technicalExplanation: string;
  recommendedVerificationChecks: VerificationCheckItem[];
  missingInformation: string[];
  riskAndSafetyConsiderations: string[];
  suggestedNextSteps: string[];
  engineeringValidationNote: string;
  retrievalMode?: 'hybrid' | 'lexical_bm25';
  frameworkSpecificInsights?: {
    framework: AnalysisFramework;
    applicableStandards: string[];
    conditionMonitoringMethods: string[];
    solutionEvaluationCriteria?: string[];
  };
}

// Hydrated Case + Analysis Result for API & UI consumption
export interface HydratedEngineeringCase extends EngineeringCaseRecord {
  problemSummary: string;
  availableInformation: {
    reportedFieldData: string[];
    documentedSystemFacts: string[];
  };
  relevantTechnicalReferences: CitationReference[];
  possibleCauses: PossibleCauseHypothesis[];
  technicalExplanation: string;
  recommendedVerificationChecks: VerificationCheckItem[];
  missingInformation: string[];
  riskAndSafetyConsiderations: string[];
  suggestedNextSteps: string[];
  engineeringValidationNote: string;
  retrievalMode?: 'hybrid' | 'lexical_bm25';
  frameworkSpecificInsights?: {
    framework: AnalysisFramework;
    applicableStandards: string[];
    conditionMonitoringMethods: string[];
    solutionEvaluationCriteria?: string[];
  };
}

export interface AssistantSettings {
  groundingMode: 'strict_document_first' | 'hybrid_labeled';
  includeFollowUps: boolean;
  proactiveGreetings?: boolean;
}

// SATRIA Domain 4: Engineering Knowledge Graph
export type KnowledgeNodeType =
  | 'Plant'
  | 'Process'
  | 'System'
  | 'Equipment'
  | 'Instrument'
  | 'Valve'
  | 'PipingLine'
  | 'Component'
  | 'FailureMode'
  | 'RootCause'
  | 'CorrectiveAction'
  | 'OperatingParameter'
  | 'Standard'
  | 'Document';

export interface KnowledgeGraphNode {
  id: string;
  label: string;
  type: KnowledgeNodeType;
  tag?: string;
  discipline?: string;
  description?: string;
  sourceDocumentId?: string;
  sourceCaseId?: string;
  sourcePidId?: string;
  confidence: number;
  verified: boolean;
  createdAt: string;
}

export interface KnowledgeGraphEdge {
  id: string;
  sourceId: string;
  targetId: string;
  relation: string;
  evidence?: string;
  sourceDocumentId?: string;
  sourcePidId?: string;
  confidence: number;
  verified: boolean;
  createdAt: string;
}

// SATRIA Domain 5: P&ID to Knowledge Graph
export interface PidProcessConnection {
  fromTag: string;
  toTag: string;
  lineNumber?: string;
  medium?: string;
  flowDirection?: string;
  relation: string;
  confidence: number;
}

export interface PidControlLoop {
  loopId: string;
  sensorTag: string;
  controllerTag?: string;
  finalElementTag: string;
  measuredVariable: string;
  description: string;
}

export interface PidExtractionRecord {
  id: string;
  documentId: string;
  documentName: string;
  createdAt: string;
  drawingTitle: string;
  systemHierarchy: string[];
  equipmentTags: Array<{ tag: string; name: string; category: string; confidence: number }>;
  instrumentTags: Array<{ tag: string; functionType: string; parameter: string; confidence: number }>;
  valveTags: Array<{ tag: string; valveType: string; failPosition?: string; confidence: number }>;
  pipingLines: Array<{ lineNumber: string; size?: string; fluid?: string; spec?: string }>;
  processConnections: PidProcessConnection[];
  controlLoops: PidControlLoop[];
  confidenceScore: number;
  uncertainties: string[];
  verificationStatus: 'pending_review' | 'verified';
  verifiedBy?: string;
  verifiedAt?: string;
  verificationNotes?: string;
  graphSynced: boolean;
}

// SATRIA Domain 9: Industrial Data Intelligence
export interface TelemetryMetricStats {
  column: string;
  unit?: string;
  count: number;
  min: number;
  max: number;
  mean: number;
  stdDev: number;
  latest: number;
  trend: 'rising' | 'falling' | 'stable';
  slopePerSample: number;
  anomalyCount: number;
}

export interface TelemetryAnomalyItem {
  rowIndex: number;
  timestamp: string;
  column: string;
  value: number;
  zScore: number;
  severity: 'Warning' | 'Critical';
  reason: string;
}

export interface TelemetryDatasetRecord {
  id: string;
  name: string;
  equipmentTag?: string;
  systemDomain?: string;
  fileName: string;
  uploadedAt: string;
  rowCount: number;
  timestampColumn: string;
  columns: string[];
  stats: TelemetryMetricStats[];
  anomalies: TelemetryAnomalyItem[];
  sampleSeries: Array<{
    timestamp: string;
    values: Record<string, number>;
  }>;
}

// SATRIA Document Comparison
export interface DocumentComparisonResult {
  documentIds: string[];
  documentNames: string[];
  summary: string;
  sharedEquipmentTags: string[];
  consistentFindings: Array<{ topic: string; detail: string; citations: string[] }>;
  inconsistencies: Array<{
    topic: string;
    severity: 'High' | 'Medium' | 'Low';
    detail: string;
    sources: string[];
    recommendedVerification: string;
  }>;
  informationGaps: string[];
}

export interface StorageStatus {
  mode: 'local_file_json';
  persistencePath: string;
  isDurableAcrossContainerRebuild: boolean;
  disclosure: string;
  counts: {
    users: number;
    documents: number;
    documentChunks: number;
    conversations: number;
    messages: number;
    engineeringCases: number;
    analysisResults: number;
    sourceReferences: number;
    knowledgeNodes: number;
    knowledgeEdges: number;
    pidExtractions: number;
    telemetryDatasets: number;
  };
}

export interface WorkspaceSnapshot {
  version: number;
  users: UserRecord[];
  documents: DocumentRecord[];
  documentChunks: DocumentChunk[];
  conversations: ConversationRecord[];
  messages: MessageRecord[];
  engineeringCases: EngineeringCaseRecord[];
  analysisResults: AnalysisResultRecord[];
  sourceReferences: SourceReferenceRecord[];
  knowledgeNodes: KnowledgeGraphNode[];
  knowledgeEdges: KnowledgeGraphEdge[];
  pidExtractions: PidExtractionRecord[];
  telemetryDatasets: TelemetryDatasetRecord[];
}

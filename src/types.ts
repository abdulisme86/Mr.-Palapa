export type NavSection =
  | 'dashboard'
  | 'assistant'
  | 'knowledge'
  | 'analysis'
  | 'history';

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

export interface DocumentDetail extends DocumentSummary {
  pages: DocumentPage[];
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

export interface ChatMessage {
  id: string;
  conversationId: string;
  userId?: string;
  role: 'user' | 'assistant';
  content: string;
  structured?: StructuredAssistantResponse;
  timestamp: string;
  documentIdsUsed?: string[];
  retrievedChunkIds?: string[];
}

export interface ConversationRecord {
  id: string;
  title: string;
  userId: string;
  equipmentTag?: string;
  selectedDocumentIds: string[];
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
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

export interface EngineeringAnalysisResult {
  id: string;
  userId: string;
  createdAt: string;
  input: EngineeringAnalysisRequest;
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
  retrievedChunkIds?: string[];
  retrievalMode?: 'hybrid' | 'lexical_bm25';
  frameworkSpecificInsights?: {
    framework: AnalysisFramework;
    applicableStandards: string[];
    conditionMonitoringMethods: string[];
    solutionEvaluationCriteria?: string[];
  };
}

export interface DashboardData {
  stats: {
    totalDocuments: number;
    processedDocuments: number;
    failedDocuments: number;
    totalPages: number;
    totalChunks: number;
    conversationCount: number;
    analysisCount: number;
    knowledgeNodeCount?: number;
    knowledgeEdgeCount?: number;
    pidExtractionCount?: number;
    telemetryDatasetCount?: number;
  };
  recentConversations: Array<{
    id: string;
    title: string;
    equipmentTag?: string;
    messageCount: number;
    documentCount: number;
    updatedAt: string;
    preview: string;
  }>;
  recentAnalyses: Array<{
    id: string;
    equipmentTag: string;
    equipmentCategory: string;
    problemCategory: ProblemCategory;
    problemSummary: string;
    createdAt: string;
    hypothesisCount: number;
    referenceCount: number;
  }>;
}

export interface AssistantSettings {
  groundingMode: 'strict_document_first' | 'hybrid_labeled';
  includeFollowUps: boolean;
  proactiveGreetings: boolean;
}

export interface ActiveEquipmentContext {
  equipmentTag: string;
  equipmentCategory?: string;
  problemCategory?: ProblemCategory;
  reportedSymptoms?: string;
  source: 'report' | 'form';
}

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

export interface SatriaKnowledgeCatalog {
  disciplines: Array<{
    name: EngineeringDiscipline;
    scope: string;
    keyMethods: string[];
  }>;
  equipmentClasses: Array<{
    name: string;
    category: string;
    keyParameters: string[];
    commonFailureModes: string[];
    monitoringMethods: string[];
    standards: string[];
  }>;
  industrialSystems: Array<{
    name: string;
    scope: string;
    criticalControls: string[];
    efficiencyFocus: string[];
  }>;
  reliabilityFrameworks: Array<{
    name: string;
    purpose: string;
    deliverables: string[];
  }>;
  automationAndDigital: Array<{
    layer: string;
    technologies: string[];
    diagnosticFocus: string[];
  }>;
  technologyDomains: Array<{
    domain: string;
    selectionCriteria: string[];
    engineeringTradeoffs: string[];
  }>;
  standardsRegistry: Array<{
    code: string;
    body: string;
    title: string;
    editionNote: string;
    scope: string;
    requirementType: 'Mandatory when specified by code/jurisdiction' | 'Engineering Practice & Consensus Guideline';
  }>;
}

export interface EngineeringCalculationResult {
  calculatorId: string;
  title: string;
  inputs: Record<string, number | string>;
  outputs: Array<{ label: string; value: number; unit: string; formula: string }>;
  engineeringNotes: string[];
  safetyDisclaimer: string;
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

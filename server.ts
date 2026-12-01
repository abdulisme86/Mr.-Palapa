import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { chunkDocumentPages } from './server/chunker.ts';
import { formatTelemetryContextForPrompt, parseTelemetryDataset } from './server/dataIntelligence.ts';
import {
  compareTechnicalDocuments,
  extractDocumentWithGeminiVision,
  extractPidToStructure,
  extractTagCandidatesFromText,
  exportPidAsDexpiXml,
  exportPidAsMarkdown,
} from './server/documentIntelligence.ts';
import { generateAssistantReply, generateEngineeringAnalysis } from './server/geminiService.ts';
import { PalapaAuthError, validateAndAuthorizePalapaRequest } from './server/palapaAuth.ts';
import { runPalapaIntelligenceChat } from './server/palapaOrchestrator.ts';
import {
  buildGraphFromAnalysis,
  buildGraphFromDocument,
  buildGraphFromPid,
  exportKnowledgeGraphAsCypher,
  queryKnowledgeGraphContext,
} from './server/knowledgeGraph.ts';
import { extractPdfPages, generatePdfBufferFromDocument } from './server/pdfExtractor.ts';
import { ensureChunkEmbeddings, retrieveRelevantChunks } from './server/retrieval.ts';
import {
  retrieveSatriaDomainContext,
  runEngineeringCalculation,
  SATRIA_KNOWLEDGE_CATALOG,
  type EngineeringCalculationRequest,
} from './server/satriaKnowledge.ts';
import { workspaceStore } from './server/store.ts';
import type {
  AnalysisFramework,
  AnalysisResultRecord,
  AssistantSettings,
  ConversationRecord,
  DocumentCollection,
  DocumentPage,
  DocumentRecord,
  EngineeringAnalysisRequest,
  EngineeringCaseRecord,
  EngineeringDiscipline,
  MessageRecord,
  SourceReferenceRecord,
} from './server/types.ts';

const PORT = 3000;
const MAX_UPLOAD_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

const VALID_COLLECTIONS = new Set<DocumentCollection>([
  'Equipment Manuals',
  'Technical Datasheets',
  'Maintenance Reports',
  'SOP & Work Instructions',
  'Inspection Reports',
  'P&ID',
  'PFD',
  'Engineering Drawings',
  'Electrical & Control Diagrams',
  'Technical Specifications',
  'Engineering Reports',
  'Standards & Codes',
]);

const VALID_DISCIPLINES = new Set<EngineeringDiscipline>([
  'Mechanical Engineering',
  'Electrical Engineering',
  'Instrumentation Engineering',
  'Chemical Engineering',
  'Process Engineering',
  'Industrial Engineering',
  'Control Systems Engineering',
  'Energy Engineering',
  'Civil & Structural Engineering',
  'Multidisciplinary Engineering',
]);

const VALID_FRAMEWORKS = new Set<AnalysisFramework>([
  'General Diagnostic',
  'FMEA',
  'RCA',
  'RCM',
  'CBM & PdM',
  'Technology Selection',
  'Design Review & Sizing',
]);

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

function formatGeminiError(err: unknown): { status: number; message: string; code: string } {
  const errorObj = err as Error & { status?: number; code?: string };
  const rawMessage = errorObj?.message ?? 'Unexpected AI service error.';

  if (errorObj?.code === 'MISSING_API_KEY') {
    return { status: 503, message: rawMessage, code: 'MISSING_API_KEY' };
  }
  if (
    rawMessage.includes('API_KEY_INVALID') ||
    rawMessage.includes('PERMISSION_DENIED') ||
    rawMessage.includes('403')
  ) {
    return {
      status: 403,
      message: 'Gemini API key is missing or invalid. Please check your key in Settings > Secrets.',
      code: 'API_KEY_INVALID',
    };
  }
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('429')) {
    return {
      status: 429,
      message: 'AI service rate limit or quota exceeded. Please wait briefly and try again.',
      code: 'RATE_LIMITED',
    };
  }
  if (rawMessage.includes('NOT_FOUND') || rawMessage.includes('404')) {
    return {
      status: 502,
      message: 'Configured Gemini model was unavailable. Check server model configuration.',
      code: 'MODEL_NOT_FOUND',
    };
  }

  if (
    rawMessage.includes('UNAVAILABLE') ||
    rawMessage.includes('"code":503') ||
    rawMessage.includes('high demand')
  ) {
    return {
      status: 503,
      message: 'AI reasoning service is temporarily experiencing high demand. Please try again in a few seconds.',
      code: 'MODEL_UNAVAILABLE',
    };
  }

  return {
    status: errorObj?.status && errorObj.status >= 400 ? errorObj.status : 500,
    message: rawMessage,
    code: 'AI_SERVICE_ERROR',
  };
}

const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExts = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.txt', '.md']);
    if (!allowedExts.has(ext)) {
      cb(
        new Error(
          'Supported formats: PDF (.pdf), Drawing Images (.png, .jpg, .jpeg, .webp), and Text/Markdown (.txt, .md).'
        )
      );
      return;
    }
    cb(null, true);
  },
});

const telemetryUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext !== '.csv' && ext !== '.json') {
      cb(new Error('Supported industrial telemetry formats are CSV (.csv) and JSON (.json).'));
      return;
    }
    cb(null, true);
  },
});

function splitPlainTextToPages(text: string): DocumentPage[] {
  const cleaned = text.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];
  const rawSegments = cleaned.includes('\f')
    ? cleaned.split('\f').map((s) => s.trim()).filter(Boolean)
    : [];

  if (rawSegments.length > 0) {
    return rawSegments.map((seg, idx) => ({ pageNumber: idx + 1, text: seg }));
  }

  const pageSize = 5500;
  const pages: DocumentPage[] = [];
  for (let i = 0; i < cleaned.length; i += pageSize) {
    pages.push({
      pageNumber: pages.length + 1,
      text: cleaned.slice(i, i + pageSize).trim(),
    });
  }
  return pages;
}

async function processUploadedEngineeringFile(params: {
  file: Express.Multer.File;
  collection: DocumentCollection;
  customName?: string;
  equipmentCategory?: string;
  equipmentTag?: string;
  discipline?: EngineeringDiscipline;
  userId: string;
}): Promise<{
  document: DocumentRecord;
  chunkCount: number;
  extractionSuccess: boolean;
  errorMessage?: string;
}> {
  const baseFileName = path.basename(params.file.originalname);
  const ext = path.extname(baseFileName).toLowerCase();
  const displayName =
    params.customName ||
    baseFileName.replace(/\.(pdf|png|jpe?g|webp|txt|md)$/i, '').replace(/[_-]+/g, ' ');
  const docId = `doc-${crypto.randomUUID().slice(0, 8)}`;

  let pages: DocumentPage[] = [];
  let extractionSuccess = false;
  let errorMessage: string | undefined;
  let extractionMethod: DocumentRecord['extractionMethod'] = 'pdf_text';
  let mimeType = params.file.mimetype || 'application/pdf';
  let classifiedType: string | undefined;
  let detectedDiscipline = params.discipline;
  let extractedTags: string[] = [];
  let confidenceScore: number | undefined;
  let uncertainties: string[] | undefined;

  if (ext === '.pdf') {
    mimeType = 'application/pdf';
    const pdfResult = await extractPdfPages(params.file.buffer);
    if (pdfResult.success) {
      pages = pdfResult.pages;
      extractionSuccess = true;
      extractionMethod = 'pdf_text';
      extractedTags = extractTagCandidatesFromText(pages.map((p) => p.text).join('\n'));
      confidenceScore = 0.94;
    } else if (process.env.GEMINI_API_KEY?.trim()) {
      // Multimodal OCR fallback for scanned / raster engineering PDFs & P&ID drawings
      const ocrResult = await extractDocumentWithGeminiVision({
        buffer: params.file.buffer,
        mimeType: 'application/pdf',
        fileName: baseFileName,
        collectionHint: params.collection,
      });
      if (ocrResult.success) {
        pages = ocrResult.pages;
        extractionSuccess = true;
        extractionMethod = 'gemini_multimodal_ocr';
        classifiedType = ocrResult.classifiedType;
        detectedDiscipline = detectedDiscipline ?? ocrResult.discipline;
        extractedTags = ocrResult.extractedTags;
        confidenceScore = ocrResult.confidenceScore;
        uncertainties = ocrResult.uncertainties;
      } else {
        errorMessage = ocrResult.errorMessage || pdfResult.errorMessage;
      }
    } else {
      errorMessage = pdfResult.errorMessage;
    }
  } else if (IMAGE_MIME_BY_EXT[ext]) {
    mimeType = IMAGE_MIME_BY_EXT[ext];
    extractionMethod = 'gemini_multimodal_ocr';
    if (!process.env.GEMINI_API_KEY?.trim()) {
      errorMessage =
        'GEMINI_API_KEY is required to extract technical text and tags from uploaded engineering drawing images.';
    } else {
      const ocrResult = await extractDocumentWithGeminiVision({
        buffer: params.file.buffer,
        mimeType,
        fileName: baseFileName,
        collectionHint: params.collection,
      });
      if (ocrResult.success) {
        pages = ocrResult.pages;
        extractionSuccess = true;
        classifiedType = ocrResult.classifiedType;
        detectedDiscipline = detectedDiscipline ?? ocrResult.discipline;
        extractedTags = ocrResult.extractedTags;
        confidenceScore = ocrResult.confidenceScore;
        uncertainties = ocrResult.uncertainties;
      } else {
        errorMessage = ocrResult.errorMessage;
      }
    }
  } else {
    mimeType = 'text/plain';
    extractionMethod = 'text_file';
    const rawText = params.file.buffer.toString('utf-8');
    pages = splitPlainTextToPages(rawText);
    if (pages.length > 0) {
      extractionSuccess = true;
      extractedTags = extractTagCandidatesFromText(rawText);
      confidenceScore = 0.96;
    } else {
      errorMessage = 'Uploaded text file does not contain readable content.';
    }
  }

  const charCount = pages.reduce((sum, p) => sum + p.text.length, 0);
  const chunks = extractionSuccess
    ? chunkDocumentPages({
        documentId: docId,
        documentName: displayName,
        collection: params.collection,
        equipmentCategory: params.equipmentCategory || undefined,
        equipmentTag: params.equipmentTag || undefined,
        pages,
      })
    : [];

  const newDoc: DocumentRecord = {
    id: docId,
    name: displayName,
    fileName: baseFileName,
    collection: params.collection,
    equipmentCategory: params.equipmentCategory || undefined,
    equipmentTag: params.equipmentTag || undefined,
    discipline: detectedDiscipline,
    mimeType,
    extractionMethod,
    classifiedType,
    extractedTags: extractedTags.length > 0 ? extractedTags : undefined,
    confidenceScore,
    uncertainties: uncertainties && uncertainties.length > 0 ? uncertainties : undefined,
    uploadedByUserId: params.userId,
    status: extractionSuccess ? 'Processed' : 'Failed',
    errorMessage,
    pageCount: pages.length,
    chunkCount: chunks.length,
    charCount,
    fileSizeBytes: params.file.size,
    uploadedAt: new Date().toISOString(),
    pages,
  };

  workspaceStore.addDocumentWithChunks(newDoc, chunks);

  if (chunks.length > 0) {
    await ensureChunkEmbeddings(chunks, (map) => workspaceStore.updateChunkEmbeddings(map));
  }

  if (extractionSuccess) {
    const graphPart = buildGraphFromDocument(newDoc);
    workspaceStore.mergeKnowledgeGraph(graphPart.nodes, graphPart.edges);
  }

  return {
    document: newDoc,
    chunkCount: chunks.length,
    extractionSuccess,
    errorMessage,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      platform: 'PALAPA – Industrial Intelligence Platform',
      vendor: 'VALNUSA',
      aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  // PALAPA Intelligence API v1 MVP (VALNUSA Integration + Standalone Engine)
  app.get('/api/palapa/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'PALAPA Intelligence Engine',
      agent: 'Mr. Palapa',
      vendor: 'VALNUSA',
      version: '1.0.0-mvp',
      aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      capabilities: {
        chat: true,
        rag: true,
        satriaKnowledge: true,
        knowledgeGraph: true,
        engineeringCalculators: 6,
        trustedEnterpriseAuth: {
          serviceApiKeyConfigured: Boolean(process.env.PALAPA_SERVICE_API_KEY?.trim()),
          signedJwtConfigured: Boolean(process.env.VALNUSA_AUTH_SECRET?.trim()),
        },
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/palapa/chat', async (req, res) => {
    try {
      const verifiedRequest = validateAndAuthorizePalapaRequest(req);
      const responsePayload = await runPalapaIntelligenceChat(verifiedRequest);
      res.json(responsePayload);
    } catch (err) {
      if (err instanceof PalapaAuthError) {
        res.status(err.status).json({
          error: err.message,
          code: err.code,
        });
        return;
      }
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        code: formatted.code,
      });
    }
  });

  app.get('/api/storage/status', (_req, res) => {
    res.json({ storage: workspaceStore.getStorageStatus() });
  });

  app.get('/api/users', (_req, res) => {
    res.json({ users: workspaceStore.getUsers() });
  });

  // Real Dashboard State (scoped to active user)
  app.get('/api/dashboard', (_req, res) => {
    const activeUser = workspaceStore.getDefaultUser();
    const docs = workspaceStore.getDocuments(activeUser.id);
    const processedDocs = docs.filter((d) => d.status === 'Processed');
    const failedDocs = docs.filter((d) => d.status === 'Failed');
    const totalPages = processedDocs.reduce((sum, d) => sum + d.pageCount, 0);
    const totalChunks = processedDocs.reduce((sum, d) => sum + d.chunkCount, 0);
    const conversations = workspaceStore.getHydratedConversations(activeUser.id);
    const cases = workspaceStore.getEngineeringCases(activeUser.id);
    const graph = workspaceStore.getKnowledgeGraph();
    const pids = workspaceStore.getPidExtractions();
    const datasets = workspaceStore.getTelemetryDatasets();

    res.json({
      stats: {
        totalDocuments: docs.length,
        processedDocuments: processedDocs.length,
        failedDocuments: failedDocs.length,
        totalPages,
        totalChunks,
        conversationCount: conversations.length,
        analysisCount: cases.length,
        knowledgeNodeCount: graph.nodes.length,
        knowledgeEdgeCount: graph.edges.length,
        pidExtractionCount: pids.length,
        telemetryDatasetCount: datasets.length,
      },
      recentConversations: conversations.slice(0, 5).map((c) => ({
        id: c.id,
        title: c.title,
        equipmentTag: c.equipmentTag,
        messageCount: c.messages.length,
        documentCount: c.selectedDocumentIds.length,
        updatedAt: c.updatedAt,
        preview: c.messages[c.messages.length - 1]?.content ?? '',
      })),
      recentAnalyses: cases.slice(0, 5).map((a) => ({
        id: a.id,
        equipmentTag: a.input.equipmentTag,
        equipmentCategory: a.input.equipmentCategory,
        problemCategory: a.input.problemCategory,
        problemSummary: a.problemSummary,
        createdAt: a.createdAt,
        hypothesisCount: a.possibleCauses.length,
        referenceCount: a.relevantTechnicalReferences.length,
      })),
    });
  });

  // SATRIA Multidisciplinary Knowledge & Standards Catalog
  app.get('/api/satria/catalog', (_req, res) => {
    res.json({ catalog: SATRIA_KNOWLEDGE_CATALOG });
  });

  // Deterministic Engineering Calculators
  app.post('/api/engineering/calculate', (req, res) => {
    try {
      const body = req.body as Partial<EngineeringCalculationRequest>;
      const validIds = new Set([
        'pump_hydraulic_power',
        'compressor_power_ratio',
        'heat_exchanger_lmtd',
        'pipe_velocity_reynolds',
        'electrical_3phase_power',
        'reliability_availability',
      ]);
      if (!body?.calculatorId || !validIds.has(body.calculatorId)) {
        res.status(400).json({ error: 'Valid calculatorId is required.' });
        return;
      }
      const result = runEngineeringCalculation({
        calculatorId: body.calculatorId,
        inputs: body.inputs ?? {},
      });
      res.json({ result });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Engineering calculation failed.',
      });
    }
  });

  // Documents & Chunks
  app.get('/api/documents', (_req, res) => {
    const activeUser = workspaceStore.getDefaultUser();
    res.json({ documents: workspaceStore.getDocumentSummaries(activeUser.id) });
  });

  app.get('/api/documents/:id', (req, res) => {
    const activeUser = workspaceStore.getDefaultUser();
    const doc = workspaceStore.getDocumentById(req.params.id, activeUser.id);
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const chunks = workspaceStore.getChunksForDocument(doc.id);
    res.json({ document: doc, chunks });
  });

  app.get('/api/documents/:id/download', async (req, res) => {
    const activeUser = workspaceStore.getDefaultUser();
    const doc = workspaceStore.getDocumentById(req.params.id, activeUser.id);
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    try {
      const pdfBuffer = await generatePdfBufferFromDocument(doc);
      const baseName = path.basename(doc.fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
      const safeFileName = baseName.toLowerCase().endsWith('.pdf') ? baseName : `${baseName}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
      res.send(pdfBuffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to generate PDF download.',
      });
    }
  });

  // Upload -> Extract (PDF text / Gemini Multimodal OCR / Text) -> Chunk -> Embed -> Sync Graph
  app.post('/api/documents/upload', (req, res) => {
    documentUpload.single('file')(req, res, async (uploadErr) => {
      if (uploadErr) {
        res.status(400).json({
          error: uploadErr instanceof Error ? uploadErr.message : 'File upload validation failed.',
        });
        return;
      }

      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No engineering file was provided.' });
        return;
      }

      const rawCollection = String(req.body?.collection ?? 'Equipment Manuals');
      const collection: DocumentCollection = VALID_COLLECTIONS.has(rawCollection as DocumentCollection)
        ? (rawCollection as DocumentCollection)
        : 'Equipment Manuals';

      const rawDiscipline =
        typeof req.body?.discipline === 'string' ? req.body.discipline.trim() : '';
      const discipline: EngineeringDiscipline | undefined = VALID_DISCIPLINES.has(
        rawDiscipline as EngineeringDiscipline
      )
        ? (rawDiscipline as EngineeringDiscipline)
        : undefined;

      const customName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const equipmentCategory =
        typeof req.body?.equipmentCategory === 'string'
          ? req.body.equipmentCategory.trim()
          : '';
      const equipmentTag =
        typeof req.body?.equipmentTag === 'string' ? req.body.equipmentTag.trim() : '';

      const activeUser = workspaceStore.getDefaultUser();

      try {
        const result = await processUploadedEngineeringFile({
          file,
          collection,
          customName,
          equipmentCategory,
          equipmentTag,
          discipline,
          userId: activeUser.id,
        });

        const summary = workspaceStore
          .getDocumentSummaries(activeUser.id)
          .find((d) => d.id === result.document.id);

        res.status(result.extractionSuccess ? 201 : 422).json({
          document: summary,
          chunkCount: result.chunkCount,
          error: result.extractionSuccess ? undefined : result.errorMessage,
        });
      } catch (err) {
        const formatted = formatGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
      }
    });
  });

  // Cross-Document Consistency & Discrepancy Comparison
  app.post('/api/documents/compare', async (req, res) => {
    try {
      const activeUser = workspaceStore.getDefaultUser();
      const docIds: string[] = Array.isArray(req.body?.documentIds)
        ? req.body.documentIds.filter((id: unknown): id is string => typeof id === 'string')
        : [];

      if (docIds.length < 2) {
        res.status(400).json({ error: 'Select at least 2 processed documents to compare.' });
        return;
      }

      const docs = docIds
        .map((id) => workspaceStore.getDocumentById(id, activeUser.id))
        .filter((d): d is DocumentRecord => Boolean(d && d.status === 'Processed'));

      if (docs.length < 2) {
        res.status(400).json({ error: 'At least 2 valid processed documents are required.' });
        return;
      }

      const comparison = await compareTechnicalDocuments(docs.slice(0, 5));
      res.json({ comparison });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  app.delete('/api/documents/:id', (req, res) => {
    const activeUser = workspaceStore.getDefaultUser();
    const deleted = workspaceStore.deleteDocument(req.params.id, activeUser.id);
    if (!deleted) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json({ deleted: true, id: req.params.id });
  });

  // Knowledge Graph Endpoints (Domain 4)
  app.get('/api/knowledge-graph', (_req, res) => {
    res.json(workspaceStore.getKnowledgeGraph());
  });

  app.post('/api/knowledge-graph/extract', (req, res) => {
    const activeUser = workspaceStore.getDefaultUser();
    const documentId = typeof req.body?.documentId === 'string' ? req.body.documentId.trim() : '';
    if (!documentId) {
      res.status(400).json({ error: 'documentId is required.' });
      return;
    }
    const doc = workspaceStore.getDocumentById(documentId, activeUser.id);
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const tags =
      doc.extractedTags && doc.extractedTags.length > 0
        ? doc.extractedTags
        : extractTagCandidatesFromText(doc.pages.map((p) => p.text).join('\n'));
    const enrichedDoc: DocumentRecord = { ...doc, extractedTags: tags };
    const part = buildGraphFromDocument(enrichedDoc);
    const stats = workspaceStore.mergeKnowledgeGraph(part.nodes, part.edges);
    res.json({
      ...stats,
      graph: workspaceStore.getKnowledgeGraph(),
    });
  });

  app.delete('/api/knowledge-graph/nodes/:id', (req, res) => {
    const deleted = workspaceStore.deleteKnowledgeNode(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Knowledge Graph node not found.' });
      return;
    }
    res.json({ deleted: true, id: req.params.id, graph: workspaceStore.getKnowledgeGraph() });
  });

  app.get('/api/knowledge-graph/export', (req, res) => {
    const format = String(req.query?.format ?? 'json').toLowerCase();
    const graph = workspaceStore.getKnowledgeGraph();
    if (format === 'cypher') {
      const cypher = exportKnowledgeGraphAsCypher(graph.nodes, graph.edges);
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="palapa-knowledge-graph.cypher"');
      res.send(cypher);
      return;
    }
    if (req.query?.download === '1') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="palapa-knowledge-graph.json"');
      res.send(JSON.stringify(graph, null, 2));
      return;
    }
    res.json(graph);
  });

  // P&ID to Knowledge Graph Endpoints (Domain 5)
  app.get('/api/pid', (_req, res) => {
    res.json({ extractions: workspaceStore.getPidExtractions() });
  });

  app.post('/api/pid/extract', (req, res) => {
    const runPidExtraction = async () => {
      try {
        const activeUser = workspaceStore.getDefaultUser();
        let doc: DocumentRecord | undefined;
        let rawBuffer: Buffer | undefined;
        let mimeType: string | undefined;

        if (req.file) {
          const uploaded = await processUploadedEngineeringFile({
            file: req.file,
            collection: 'P&ID',
            customName: typeof req.body?.name === 'string' ? req.body.name.trim() : undefined,
            equipmentCategory:
              typeof req.body?.equipmentCategory === 'string'
                ? req.body.equipmentCategory.trim()
                : undefined,
            equipmentTag:
              typeof req.body?.equipmentTag === 'string' ? req.body.equipmentTag.trim() : undefined,
            discipline: 'Process Engineering',
            userId: activeUser.id,
          });
          if (!uploaded.extractionSuccess) {
            res.status(422).json({ error: uploaded.errorMessage || 'Failed to read P&ID file.' });
            return;
          }
          doc = uploaded.document;
          rawBuffer = req.file.buffer;
          mimeType = doc.mimeType;
        } else {
          const documentId =
            typeof req.body?.documentId === 'string' ? req.body.documentId.trim() : '';
          if (!documentId) {
            res.status(400).json({ error: 'Provide either a P&ID file or documentId.' });
            return;
          }
          doc = workspaceStore.getDocumentById(documentId, activeUser.id);
          if (!doc) {
            res.status(404).json({ error: 'Selected document was not found.' });
            return;
          }
          if (doc.status !== 'Processed') {
            res.status(400).json({ error: 'Selected document must be processed before P&ID extraction.' });
            return;
          }
        }

        const pidRecord = await extractPidToStructure({
          document: doc,
          rawBuffer,
          mimeType,
        });

        const part = buildGraphFromPid(pidRecord);
        const mergeResult = workspaceStore.mergeKnowledgeGraph(part.nodes, part.edges);
        pidRecord.graphSynced = true;
        workspaceStore.savePidExtraction(pidRecord);

        res.status(201).json({
          extraction: pidRecord,
          graphAdded: mergeResult,
        });
      } catch (err) {
        const formatted = formatGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
      }
    };

    const contentType = req.headers['content-type'] ?? '';
    if (contentType.includes('multipart/form-data')) {
      documentUpload.single('file')(req, res, (uploadErr) => {
        if (uploadErr) {
          res.status(400).json({
            error: uploadErr instanceof Error ? uploadErr.message : 'P&ID file upload failed.',
          });
          return;
        }
        runPidExtraction();
      });
    } else {
      runPidExtraction();
    }
  });

  app.post('/api/pid/:id/verify', (req, res) => {
    const existing = workspaceStore.getPidExtractionById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'P&ID extraction record not found.' });
      return;
    }

    const activeUser = workspaceStore.getDefaultUser();
    const notes = typeof req.body?.verificationNotes === 'string' ? req.body.verificationNotes.trim() : '';

    const updated = {
      ...existing,
      verificationStatus: 'verified' as const,
      verifiedBy: activeUser.name,
      verifiedAt: new Date().toISOString(),
      verificationNotes: notes || undefined,
      graphSynced: true,
    };

    const part = buildGraphFromPid(updated);
    workspaceStore.mergeKnowledgeGraph(part.nodes, part.edges);
    workspaceStore.savePidExtraction(updated);

    res.json({ extraction: updated });
  });

  app.get('/api/pid/:id/export', (req, res) => {
    const existing = workspaceStore.getPidExtractionById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'P&ID extraction record not found.' });
      return;
    }

    const format = String(req.query?.format ?? 'json').toLowerCase();
    const safeName = existing.id.replace(/[^a-zA-Z0-9_-]/g, '_');

    if (format === 'markdown' || format === 'md') {
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}.md"`);
      res.send(exportPidAsMarkdown(existing));
      return;
    }

    if (format === 'dexpi' || format === 'xml') {
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}-dexpi.xml"`);
      res.send(exportPidAsDexpiXml(existing));
      return;
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.json"`);
    res.send(JSON.stringify(existing, null, 2));
  });

  app.delete('/api/pid/:id', (req, res) => {
    const deleted = workspaceStore.deletePidExtraction(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'P&ID extraction record not found.' });
      return;
    }
    res.json({ deleted: true, id: req.params.id });
  });

  // Industrial Data & Telemetry Intelligence Endpoints (Domain 9)
  app.get('/api/telemetry', (_req, res) => {
    res.json({ datasets: workspaceStore.getTelemetryDatasets() });
  });

  app.post('/api/telemetry/upload', (req, res) => {
    const handleTelemetry = () => {
      try {
        let rawText = '';
        let fileName = 'telemetry-upload.csv';
        if (req.file) {
          rawText = req.file.buffer.toString('utf-8');
          fileName = path.basename(req.file.originalname);
        } else if (typeof req.body?.rawText === 'string') {
          rawText = req.body.rawText;
          fileName =
            typeof req.body?.fileName === 'string' && req.body.fileName.trim()
              ? path.basename(req.body.fileName.trim())
              : 'telemetry-upload.csv';
        } else {
          res.status(400).json({ error: 'Provide a CSV/JSON file or rawText payload.' });
          return;
        }

        const dataset = parseTelemetryDataset({
          rawText,
          fileName,
          name: typeof req.body?.name === 'string' ? req.body.name : undefined,
          equipmentTag:
            typeof req.body?.equipmentTag === 'string' ? req.body.equipmentTag : undefined,
          systemDomain:
            typeof req.body?.systemDomain === 'string' ? req.body.systemDomain : undefined,
        });

        workspaceStore.addTelemetryDataset(dataset);
        res.status(201).json({ dataset });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Unable to parse industrial telemetry dataset.',
        });
      }
    };

    const contentType = req.headers['content-type'] ?? '';
    if (contentType.includes('multipart/form-data')) {
      telemetryUpload.single('file')(req, res, (uploadErr) => {
        if (uploadErr) {
          res.status(400).json({
            error: uploadErr instanceof Error ? uploadErr.message : 'Telemetry upload failed.',
          });
          return;
        }
        handleTelemetry();
      });
    } else {
      handleTelemetry();
    }
  });

  app.delete('/api/telemetry/:id', (req, res) => {
    const deleted = workspaceStore.deleteTelemetryDataset(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Telemetry dataset not found.' });
      return;
    }
    res.json({ deleted: true, id: req.params.id });
  });

  // AI Assistant Chat (Hybrid Chunk Retrieval + Graph + Telemetry + SATRIA Reference -> Gemini -> Persist)
  app.post('/api/assistant/chat', async (req, res) => {
    try {
      const messageText = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      if (!messageText) {
        res.status(400).json({ error: 'Message text is required.' });
        return;
      }

      const activeUser = workspaceStore.getDefaultUser();
      const userDocs = workspaceStore.getDocuments(activeUser.id);
      const userDocIdSet = new Set(userDocs.map((d) => d.id));

      const conversationId =
        typeof req.body?.conversationId === 'string' && req.body.conversationId.trim()
          ? req.body.conversationId.trim()
          : null;

      const allProcessedIds = userDocs
        .filter((d) => d.status === 'Processed')
        .map((d) => d.id);

      const selectedDocumentIds = Array.isArray(req.body?.selectedDocumentIds)
        ? (req.body.selectedDocumentIds.filter(
            (id: unknown) => typeof id === 'string' && userDocIdSet.has(id)
          ) as string[])
        : allProcessedIds;

      const telemetryDatasetIds = Array.isArray(req.body?.telemetryDatasetIds)
        ? (req.body.telemetryDatasetIds.filter((id: unknown) => typeof id === 'string') as string[])
        : [];

      const discipline =
        typeof req.body?.discipline === 'string' ? req.body.discipline.trim() : undefined;

      const settings: AssistantSettings = {
        groundingMode:
          req.body?.settings?.groundingMode === 'hybrid_labeled'
            ? 'hybrid_labeled'
            : 'strict_document_first',
        includeFollowUps: req.body?.settings?.includeFollowUps !== false,
      };

      const existing = conversationId
        ? workspaceStore.getHydratedConversationById(conversationId, activeUser.id)
        : undefined;

      const now = new Date().toISOString();
      let convRecord: ConversationRecord;
      if (!existing) {
        convRecord = {
          id: `conv-${crypto.randomUUID().slice(0, 8)}`,
          title: messageText.length > 68 ? `${messageText.slice(0, 65)}...` : messageText,
          userId: activeUser.id,
          selectedDocumentIds,
          createdAt: now,
          updatedAt: now,
        };
        workspaceStore.saveConversation(convRecord);
      } else {
        convRecord = {
          id: existing.id,
          title: existing.title,
          userId: existing.userId,
          equipmentTag: existing.equipmentTag,
          selectedDocumentIds,
          createdAt: existing.createdAt,
          updatedAt: now,
        };
      }

      const historyMessages = existing?.messages ?? [];
      const retrievalQuery = [
        messageText,
        ...historyMessages.slice(-2).map((m) => m.content),
      ].join(' ');

      const { retrievedChunks, processedDocsCount, retrievalMode } =
        await retrieveRelevantChunks({
          documents: userDocs,
          chunks: workspaceStore.getAllChunks(),
          selectedDocumentIds,
          queryText: retrievalQuery,
          maxChunks: 10,
          onEmbeddingsComputed: (map) => workspaceStore.updateChunkEmbeddings(map),
        });

      const graph = workspaceStore.getKnowledgeGraph();
      const graphHit = queryKnowledgeGraphContext({
        nodes: graph.nodes,
        edges: graph.edges,
        queryText: retrievalQuery,
      });

      const satriaHit = retrieveSatriaDomainContext({
        queryText: retrievalQuery,
        discipline,
      });

      const allDatasets = workspaceStore.getTelemetryDatasets();
      const chosenDatasets =
        telemetryDatasetIds.length > 0
          ? allDatasets.filter((ds) => telemetryDatasetIds.includes(ds.id))
          : allDatasets.filter(
              (ds) =>
                ds.equipmentTag &&
                retrievalQuery.toLowerCase().includes(ds.equipmentTag.toLowerCase())
            );
      const telemetryContext = formatTelemetryContextForPrompt(chosenDatasets);

      const structured = await generateAssistantReply({
        userMessage: messageText,
        history: historyMessages,
        retrievedChunks,
        processedDocsCount,
        retrievalMode,
        settings,
        graphContext: graphHit.contextBlock || undefined,
        matchedNodeCount: graphHit.matchedNodeCount,
        satriaContext: satriaHit.contextBlock || undefined,
        matchedStandards: satriaHit.matchedStandards,
        telemetryContext: telemetryContext || undefined,
      });

      const userMsg: MessageRecord = {
        id: `msg-${crypto.randomUUID().slice(0, 8)}`,
        conversationId: convRecord.id,
        userId: activeUser.id,
        role: 'user',
        content: messageText,
        timestamp: now,
        documentIdsUsed: selectedDocumentIds,
      };

      const assistantMsgId = `msg-${crypto.randomUUID().slice(0, 8)}`;
      const assistantTimestamp = new Date().toISOString();
      const assistantMsg: MessageRecord = {
        id: assistantMsgId,
        conversationId: convRecord.id,
        role: 'assistant',
        content: structured.directAnswer,
        structured,
        timestamp: assistantTimestamp,
        documentIdsUsed: Array.from(new Set(retrievedChunks.map((c) => c.documentId))),
        retrievedChunkIds: retrievedChunks.map((c) => c.id),
      };

      const newRefs: SourceReferenceRecord[] = (structured.documentEvidence ?? []).map(
        (ref, idx) => ({
          id: `sref-${assistantMsgId}-${idx + 1}`,
          parentType: 'message',
          parentId: assistantMsgId,
          documentId: ref.documentId,
          documentName: ref.documentName,
          chunkId: ref.chunkId,
          pageNumber: ref.pageNumber,
          quotedFact: ref.quotedFact,
          relevance: ref.relevance,
        })
      );

      workspaceStore.appendMessageWithReferences(userMsg, []);
      workspaceStore.appendMessageWithReferences(assistantMsg, newRefs);
      workspaceStore.saveConversation({
        ...convRecord,
        updatedAt: assistantTimestamp,
      });

      const updatedHydrated = workspaceStore.getHydratedConversationById(
        convRecord.id,
        activeUser.id
      );

      res.json({
        conversation: updatedHydrated,
        assistantMessage: assistantMsg,
        retrievalMode,
        retrievedChunks: retrievedChunks.map((c) => ({
          id: c.id,
          documentId: c.documentId,
          documentName: c.documentName,
          pageNumber: c.pageNumber,
          score: c.score,
        })),
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        code: formatted.code,
      });
    }
  });

  // Conversations
  app.get('/api/conversations', (_req, res) => {
    const activeUser = workspaceStore.getDefaultUser();
    res.json({ conversations: workspaceStore.getHydratedConversations(activeUser.id) });
  });

  app.get('/api/conversations/:id', (req, res) => {
    const activeUser = workspaceStore.getDefaultUser();
    const conversation = workspaceStore.getHydratedConversationById(
      req.params.id,
      activeUser.id
    );
    if (!conversation) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.json({ conversation });
  });

  app.delete('/api/conversations/:id', (req, res) => {
    const activeUser = workspaceStore.getDefaultUser();
    const deleted = workspaceStore.deleteConversation(req.params.id, activeUser.id);
    if (!deleted) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.json({ deleted: true, id: req.params.id });
  });

  // Engineering Cases & Analysis Results
  app.post('/api/analysis/run', async (req, res) => {
    try {
      const body = req.body ?? {};
      const activeUser = workspaceStore.getDefaultUser();
      const userDocs = workspaceStore.getDocuments(activeUser.id);
      const userDocIdSet = new Set(userDocs.map((d) => d.id));

      const allProcessedIds = userDocs
        .filter((d) => d.status === 'Processed')
        .map((d) => d.id);

      const discipline: EngineeringDiscipline = VALID_DISCIPLINES.has(body.discipline)
        ? body.discipline
        : 'Multidisciplinary Engineering';

      const analysisFramework: AnalysisFramework = VALID_FRAMEWORKS.has(body.analysisFramework)
        ? body.analysisFramework
        : 'General Diagnostic';

      const telemetryDatasetId =
        typeof body.telemetryDatasetId === 'string' && body.telemetryDatasetId.trim()
          ? body.telemetryDatasetId.trim()
          : undefined;

      const input: EngineeringAnalysisRequest = {
        equipmentTag: String(body.equipmentTag ?? '').trim(),
        equipmentCategory: String(body.equipmentCategory ?? '').trim(),
        problemCategory: (body.problemCategory ??
          'Mechanical') as EngineeringAnalysisRequest['problemCategory'],
        discipline,
        analysisFramework,
        telemetryDatasetId,
        problemDescription: String(body.problemDescription ?? '').trim(),
        reportedSymptoms: String(body.reportedSymptoms ?? '').trim(),
        operatingConditions: String(body.operatingConditions ?? '').trim(),
        availableMeasurements: String(body.availableMeasurements ?? '').trim(),
        additionalObservations: String(body.additionalObservations ?? '').trim(),
        selectedDocumentIds: Array.isArray(body.selectedDocumentIds)
          ? (body.selectedDocumentIds.filter(
              (id: unknown) => typeof id === 'string' && userDocIdSet.has(id)
            ) as string[])
          : allProcessedIds,
      };

      if (!input.equipmentTag || !input.reportedSymptoms) {
        res.status(400).json({
          error:
            'Equipment Name / Tag and Observed Symptoms are required to run Engineering Analysis.',
        });
        return;
      }

      const searchContext = [
        input.equipmentTag,
        input.equipmentCategory,
        input.problemCategory,
        input.discipline,
        input.analysisFramework,
        input.problemDescription,
        input.reportedSymptoms,
        input.operatingConditions,
        input.availableMeasurements,
        input.additionalObservations,
      ].join(' ');

      const { retrievedChunks, processedDocsCount, retrievalMode } =
        await retrieveRelevantChunks({
          documents: userDocs,
          chunks: workspaceStore.getAllChunks(),
          selectedDocumentIds: input.selectedDocumentIds,
          queryText: searchContext,
          maxChunks: 12,
          onEmbeddingsComputed: (map) => workspaceStore.updateChunkEmbeddings(map),
        });

      const graph = workspaceStore.getKnowledgeGraph();
      const graphHit = queryKnowledgeGraphContext({
        nodes: graph.nodes,
        edges: graph.edges,
        queryText: searchContext,
      });

      const satriaHit = retrieveSatriaDomainContext({
        queryText: searchContext,
        discipline: input.discipline,
        equipmentCategory: input.equipmentCategory,
      });

      const linkedTelemetry = telemetryDatasetId
        ? workspaceStore.getTelemetryDatasetById(telemetryDatasetId)
        : undefined;
      const telemetryContext = linkedTelemetry
        ? formatTelemetryContextForPrompt([linkedTelemetry])
        : '';

      const generated = await generateEngineeringAnalysis({
        input,
        retrievedChunks,
        processedDocsCount,
        retrievalMode,
        graphContext: graphHit.contextBlock || undefined,
        satriaContext: satriaHit.contextBlock || undefined,
        matchedStandards: satriaHit.matchedStandards,
        telemetryContext: telemetryContext || undefined,
      });

      const now = new Date().toISOString();
      const caseId = `ana-${crypto.randomUUID().slice(0, 8)}`;
      const resultId = `res-${crypto.randomUUID().slice(0, 8)}`;

      const engineeringCase: EngineeringCaseRecord = {
        id: caseId,
        userId: activeUser.id,
        createdAt: now,
        input,
        retrievedChunkIds: retrievedChunks.map((c) => c.id),
      };

      const analysisResult: AnalysisResultRecord = {
        id: resultId,
        caseId,
        createdAt: now,
        ...generated,
      };

      const caseRefs: SourceReferenceRecord[] = (generated.relevantTechnicalReferences ?? []).map(
        (ref, idx) => ({
          id: `sref-${caseId}-${idx + 1}`,
          parentType: 'engineering_case',
          parentId: caseId,
          documentId: ref.documentId,
          documentName: ref.documentName,
          chunkId: ref.chunkId,
          pageNumber: ref.pageNumber,
          quotedFact: ref.quotedFact,
          relevance: ref.relevance,
        })
      );

      workspaceStore.addEngineeringCaseWithResult(engineeringCase, analysisResult, caseRefs);
      const hydrated = workspaceStore.getEngineeringCaseById(caseId, activeUser.id);
      if (hydrated) {
        const graphPart = buildGraphFromAnalysis(hydrated);
        workspaceStore.mergeKnowledgeGraph(graphPart.nodes, graphPart.edges);
      }

      res.status(201).json({ analysis: hydrated });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        code: formatted.code,
      });
    }
  });

  app.get('/api/analyses', (_req, res) => {
    const activeUser = workspaceStore.getDefaultUser();
    res.json({ analyses: workspaceStore.getEngineeringCases(activeUser.id) });
  });

  app.get('/api/analyses/:id', (req, res) => {
    const activeUser = workspaceStore.getDefaultUser();
    const engineeringCase = workspaceStore.getEngineeringCaseById(req.params.id, activeUser.id);
    if (!engineeringCase) {
      res.status(404).json({ error: 'Engineering analysis not found.' });
      return;
    }
    res.json({ analysis: engineeringCase });
  });

  app.delete('/api/analyses/:id', (req, res) => {
    const activeUser = workspaceStore.getDefaultUser();
    const deleted = workspaceStore.deleteEngineeringCase(req.params.id, activeUser.id);
    if (!deleted) {
      res.status(404).json({ error: 'Engineering analysis not found.' });
      return;
    }
    res.json({ deleted: true, id: req.params.id });
  });

  // Clear persisted workspace data
  app.post('/api/workspace/reset', (_req, res) => {
    workspaceStore.clearWorkspace();
    res.json({ reset: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PALAPA Industrial Intelligence Platform server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PALAPA server:', err);
  process.exit(1);
});

import { GoogleGenAI } from '@google/genai';
import type {
  DocumentChunk,
  DocumentRecord,
  RetrievedChunk,
} from './types.ts';

const EMBEDDING_MODEL = 'gemini-embedding-2';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her',
  'was', 'one', 'our', 'out', 'day', 'get', 'has', 'him', 'his', 'how', 'its',
  'may', 'new', 'now', 'old', 'see', 'two', 'who', 'did', 'let', 'put', 'say',
  'she', 'too', 'use', 'this', 'that', 'with', 'from', 'have', 'they', 'will',
  'what', 'when', 'where', 'which', 'about', 'there', 'their', 'would', 'could',
  'should', 'into', 'than', 'then', 'them', 'these', 'those', 'been', 'being',
  'using', 'related', 'equipment', 'problem', 'please', 'tell', 'find', 'explain',
]);

function tokenize(input: string): string[] {
  const lower = input.toLowerCase();
  const codeMatches = lower.match(/[a-z0-9]+(?:-[a-z0-9]+)+/g) ?? [];
  const wordMatches = lower
    .replace(/[^a-z0-9.\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));

  return Array.from(new Set([...codeMatches, ...wordMatches]));
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

function getEmbeddingClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

/**
 * Generates embeddings via gemini-embedding-2 for any chunks missing cached vectors.
 */
export async function ensureChunkEmbeddings(
  chunks: DocumentChunk[],
  onComputed: (embeddingsById: Map<string, number[]>) => void
): Promise<boolean> {
  const ai = getEmbeddingClient();
  if (!ai) return false;

  const missing = chunks.filter((c) => !c.embedding || c.embedding.length === 0);
  if (missing.length === 0) return true;

  try {
    const computed = new Map<string, number[]>();
    const batchSize = 20;

    for (let i = 0; i < missing.length; i += batchSize) {
      const batch = missing.slice(i, i + batchSize);
      const res = await ai.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: batch.map(
          (c) => `${c.documentName} (Page ${c.pageNumber}): ${c.text}`
        ),
      });

      const vectors = res.embeddings ?? [];
      batch.forEach((chunk, idx) => {
        const values = vectors[idx]?.values;
        if (values && values.length > 0) {
          chunk.embedding = values;
          computed.set(chunk.id, values);
        }
      });
    }

    if (computed.size > 0) {
      onComputed(computed);
    }
    return computed.size > 0;
  } catch {
    // Graceful fallback to BM25 lexical scoring if embedding API is unavailable
    return false;
  }
}

/**
 * Hybrid retrieval (Gemini semantic vector similarity + BM25 lexical scoring)
 * over DocumentChunk records. Preserves documentId, documentName, pageNumber, and text.
 */
export async function retrieveRelevantChunks(params: {
  documents: DocumentRecord[];
  chunks: DocumentChunk[];
  selectedDocumentIds?: string[];
  queryText: string;
  maxChunks?: number;
  onEmbeddingsComputed?: (embeddingsById: Map<string, number[]>) => void;
}): Promise<{
  retrievedChunks: RetrievedChunk[];
  processedDocsCount: number;
  retrievalMode: 'hybrid' | 'lexical_bm25';
}> {
  const maxChunks = params.maxChunks ?? 10;

  const readyDocs = params.documents.filter((doc) => doc.status === 'Processed');
  const scopedDocIds = new Set(
    (params.selectedDocumentIds && params.selectedDocumentIds.length > 0
      ? readyDocs.filter((doc) => params.selectedDocumentIds!.includes(doc.id))
      : readyDocs
    ).map((d) => d.id)
  );

  if (scopedDocIds.size === 0) {
    return { retrievedChunks: [], processedDocsCount: 0, retrievalMode: 'lexical_bm25' };
  }

  const scopedChunks = params.chunks.filter((c) => scopedDocIds.has(c.documentId));
  if (scopedChunks.length === 0) {
    return {
      retrievedChunks: [],
      processedDocsCount: scopedDocIds.size,
      retrievalMode: 'lexical_bm25',
    };
  }

  // Attempt semantic embedding preparation & query vector
  let queryVector: number[] | null = null;
  let retrievalMode: 'hybrid' | 'lexical_bm25' = 'lexical_bm25';

  const ai = getEmbeddingClient();
  if (ai) {
    await ensureChunkEmbeddings(
      scopedChunks,
      params.onEmbeddingsComputed ?? (() => undefined)
    );
    try {
      const qRes = await ai.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: [params.queryText],
      });
      const qVec = qRes.embeddings?.[0]?.values;
      if (qVec && qVec.length > 0 && scopedChunks.some((c) => c.embedding?.length)) {
        queryVector = qVec;
        retrievalMode = 'hybrid';
      }
    } catch {
      queryVector = null;
      retrievalMode = 'lexical_bm25';
    }
  }

  // Compute BM25 lexical scores
  const queryTokens = tokenize(params.queryText);
  const isSummaryOrBroadQuery =
    /\b(summarize|summary|overview|all|manual|history|collect|before troubleshooting)\b/i.test(
      params.queryText
    );

  const totalChunks = scopedChunks.length;
  const avgChunkLen =
    scopedChunks.reduce((sum, c) => sum + c.text.length, 0) / Math.max(1, totalChunks);
  const dfMap = new Map<string, number>();

  for (const token of queryTokens) {
    let df = 0;
    for (const chunk of scopedChunks) {
      if (chunk.text.toLowerCase().includes(token)) df++;
    }
    dfMap.set(token, df);
  }

  const k1 = 1.5;
  const b = 0.75;
  const queryLower = params.queryText.toLowerCase();

  const rawScored = scopedChunks.map((chunk) => {
    const textLower = chunk.text.toLowerCase();
    const docNameLower = chunk.documentName.toLowerCase();
    const tagLower = (chunk.equipmentTag ?? '').toLowerCase();
    let bm25Score = 0;

    for (const token of queryTokens) {
      const df = dfMap.get(token) ?? 0;
      const idf = Math.log(1 + (totalChunks - df + 0.5) / (df + 0.5));

      let tf = 0;
      let idx = textLower.indexOf(token);
      while (idx !== -1 && tf < 10) {
        tf++;
        idx = textLower.indexOf(token, idx + token.length);
      }

      if (tf > 0) {
        const lenNorm = 1 - b + b * (chunk.text.length / Math.max(1, avgChunkLen));
        bm25Score += (idf * tf * (k1 + 1)) / (tf + k1 * lenNorm);
      }

      if (token.includes('-') && (textLower.includes(token) || tagLower.includes(token))) {
        bm25Score += 6;
      }
      if (docNameLower.includes(token)) {
        bm25Score += 1.5;
      }
    }

    if (tagLower && queryLower.includes(tagLower)) {
      bm25Score += 3;
    }

    if (isSummaryOrBroadQuery && chunk.pageNumber <= 2) {
      bm25Score += 2;
    }

    const semanticScore =
      queryVector && chunk.embedding ? cosineSimilarity(queryVector, chunk.embedding) : 0;

    return {
      chunk,
      bm25Score,
      semanticScore,
    };
  });

  const maxBm25 = Math.max(1, ...rawScored.map((s) => s.bm25Score));

  const scored: RetrievedChunk[] = rawScored
    .map(({ chunk, bm25Score, semanticScore }) => {
      const normLexical = bm25Score / maxBm25;
      const blended =
        retrievalMode === 'hybrid'
          ? 0.6 * Math.max(0, semanticScore) + 0.4 * normLexical
          : normLexical;

      const { embedding: _emb, ...cleanChunk } = chunk;
      return {
        ...cleanChunk,
        score: Number(Math.max(blended, 0.05).toFixed(4)),
        semanticScore: Number(semanticScore.toFixed(4)),
        lexicalScore: Number(normLexical.toFixed(4)),
      };
    })
    .filter((item) => item.score > 0.05 || isSummaryOrBroadQuery || scopedDocIds.size === 1);

  scored.sort(
    (a, b) => b.score - a.score || a.pageNumber - b.pageNumber || a.chunkIndex - b.chunkIndex
  );

  const selected: RetrievedChunk[] = [];
  const seenIds = new Set<string>();

  if (isSummaryOrBroadQuery) {
    for (const docId of scopedDocIds) {
      const topForDoc = scored.find((c) => c.documentId === docId);
      if (topForDoc && !seenIds.has(topForDoc.id)) {
        seenIds.add(topForDoc.id);
        selected.push(topForDoc);
      }
    }
  }

  for (const chunk of scored) {
    if (selected.length >= maxChunks) break;
    if (!seenIds.has(chunk.id)) {
      seenIds.add(chunk.id);
      selected.push(chunk);
    }
  }

  return {
    retrievedChunks: selected,
    processedDocsCount: scopedDocIds.size,
    retrievalMode,
  };
}

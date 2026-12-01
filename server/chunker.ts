import type {
  DocumentChunk,
  DocumentCollection,
  DocumentPage,
} from './types.ts';

const TARGET_CHUNK_CHARS = 780;
const MAX_CHUNK_CHARS = 1050;
const OVERLAP_CHARS = 110;

/**
 * Splits extracted PDF pages into overlapping semantic text chunks while
 * strictly preserving documentId, documentName, equipmentCategory, and exact pageNumber metadata.
 */
export function chunkDocumentPages(params: {
  documentId: string;
  documentName: string;
  collection: DocumentCollection;
  equipmentCategory?: string;
  equipmentTag?: string;
  pages: DocumentPage[];
}): DocumentChunk[] {
  const chunks: DocumentChunk[] = [];

  for (const page of params.pages) {
    const cleanText = page.text.replace(/\r\n/g, '\n').trim();
    if (!cleanText) continue;

    const rawBlocks = cleanText
      .split(/\n{2,}|(?=\n[-•\d]+\.\s)/)
      .map((b) => b.trim())
      .filter(Boolean);

    const pageChunksText: string[] = [];
    let buffer = '';

    const flushBuffer = () => {
      const trimmed = buffer.trim();
      if (trimmed) {
        pageChunksText.push(trimmed);
      }
      buffer = '';
    };

    for (const block of rawBlocks) {
      if (block.length > MAX_CHUNK_CHARS) {
        flushBuffer();
        const sentences = block.split(/(?<=[.!?])\s+|\n/);
        let sub = '';
        for (const s of sentences) {
          if ((sub + ' ' + s).trim().length > MAX_CHUNK_CHARS && sub.trim()) {
            pageChunksText.push(sub.trim());
            const tail = sub.trim().slice(-OVERLAP_CHARS);
            sub = `${tail} ${s}`.trim();
          } else {
            sub = sub ? `${sub} ${s}` : s;
          }
        }
        if (sub.trim()) {
          pageChunksText.push(sub.trim());
        }
        continue;
      }

      const candidate = buffer ? `${buffer}\n${block}` : block;
      if (candidate.length > TARGET_CHUNK_CHARS && buffer.trim()) {
        const previous = buffer.trim();
        pageChunksText.push(previous);
        const overlap = previous.length > OVERLAP_CHARS ? previous.slice(-OVERLAP_CHARS) : '';
        buffer = overlap ? `${overlap}\n${block}` : block;
      } else {
        buffer = candidate;
      }
    }

    flushBuffer();

    if (pageChunksText.length === 0) {
      pageChunksText.push(cleanText);
    }

    pageChunksText.forEach((chunkText, idx) => {
      chunks.push({
        id: `chk-${params.documentId}-p${page.pageNumber}-${idx + 1}`,
        documentId: params.documentId,
        documentName: params.documentName,
        collection: params.collection,
        equipmentCategory: params.equipmentCategory,
        equipmentTag: params.equipmentTag,
        pageNumber: page.pageNumber,
        chunkIndex: idx + 1,
        text: chunkText,
        charCount: chunkText.length,
      });
    });
  }

  return chunks;
}

import PDFDocument from 'pdfkit';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { DocumentPage, DocumentRecord } from './types.ts';

export interface PdfExtractionOutput {
  success: boolean;
  pages: DocumentPage[];
  pageCount: number;
  charCount: number;
  errorMessage?: string;
}

/**
 * Extracts text page-by-page from an uploaded PDF buffer using pdfjs-dist.
 * Never fakes success: returns success=false if the file is unreadable,
 * encrypted, corrupted, or contains no extractable text layer.
 */
export async function extractPdfPages(buffer: Buffer): Promise<PdfExtractionOutput> {
  if (!buffer || buffer.length < 5) {
    return {
      success: false,
      pages: [],
      pageCount: 0,
      charCount: 0,
      errorMessage: 'Uploaded file is empty or too small to be a valid PDF.',
    };
  }

  // Check PDF magic bytes (%PDF-)
  const header = buffer.subarray(0, 5).toString('ascii');
  if (header !== '%PDF-') {
    return {
      success: false,
      pages: [],
      pageCount: 0,
      charCount: 0,
      errorMessage: 'Invalid PDF header. File does not start with %PDF- signature.',
    };
  }

  let loadingTask: ReturnType<typeof pdfjsLib.getDocument> | null = null;

  try {
    loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
      disableFontFace: true,
      verbosity: 0,
    });

    const pdf = await loadingTask.promise;
    const totalPages = pdf.numPages;

    if (totalPages === 0) {
      return {
        success: false,
        pages: [],
        pageCount: 0,
        charCount: 0,
        errorMessage: 'PDF contains zero pages.',
      };
    }

    const pages: DocumentPage[] = [];
    let totalChars = 0;

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();

      // Reconstruct readable lines from PDF text items using Y-coordinate grouping
      const items = textContent.items as Array<{
        str?: string;
        transform?: number[];
        hasEOL?: boolean;
      }>;

      const lines: string[] = [];
      let currentLine = '';
      let lastY: number | null = null;

      for (const item of items) {
        const str = item.str ?? '';
        const y = item.transform ? Math.round(item.transform[5]) : null;

        if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
          if (currentLine.trim()) {
            lines.push(currentLine.trim());
          }
          currentLine = str;
        } else {
          currentLine += (currentLine && str && !currentLine.endsWith(' ') && !str.startsWith(' ') ? ' ' : '') + str;
        }

        if (item.hasEOL) {
          if (currentLine.trim()) {
            lines.push(currentLine.trim());
          }
          currentLine = '';
          lastY = null;
        } else {
          lastY = y;
        }
      }

      if (currentLine.trim()) {
        lines.push(currentLine.trim());
      }

      const pageText = lines.join('\n').replace(/\s+\n/g, '\n').trim();
      totalChars += pageText.length;
      pages.push({
        pageNumber: pageNum,
        text: pageText,
      });
    }

    await loadingTask.destroy();

    if (totalChars < 15) {
      return {
        success: false,
        pages,
        pageCount: totalPages,
        charCount: totalChars,
        errorMessage:
          'No extractable text found in PDF. The document appears to be a scanned image without an OCR text layer.',
      };
    }

    return {
      success: true,
      pages,
      pageCount: totalPages,
      charCount: totalChars,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown PDF parsing failure.';
    return {
      success: false,
      pages: [],
      pageCount: 0,
      charCount: 0,
      errorMessage: `PDF text extraction failed: ${message}`,
    };
  }
}

/**
 * Generates a downloadable multi-page PDF buffer from a DocumentRecord.
 */
export async function generatePdfBufferFromDocument(doc: DocumentRecord): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const pdf = new PDFDocument({ margin: 54, size: 'A4' });
    const chunks: Buffer[] = [];

    pdf.on('data', (chunk: Buffer) => chunks.push(chunk));
    pdf.on('end', () => resolve(Buffer.concat(chunks)));
    pdf.on('error', (err: Error) => reject(err));

    doc.pages.forEach((page, index) => {
      if (index > 0) {
        pdf.addPage();
      }

      pdf
        .font('Helvetica-Bold')
        .fontSize(10)
        .fillColor('#0B162C')
        .text(doc.name, { align: 'left' });

      pdf
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#64748B')
        .text(`Collection: ${doc.collection}  |  Page ${page.pageNumber} of ${doc.pageCount}`, {
          align: 'left',
        });

      pdf.moveDown(0.75);
      pdf
        .moveTo(54, pdf.y)
        .lineTo(541, pdf.y)
        .strokeColor('#CBD5E1')
        .lineWidth(0.75)
        .stroke();
      pdf.moveDown(1);

      pdf
        .font('Helvetica')
        .fontSize(10.5)
        .fillColor('#0F172A')
        .text(page.text, {
          align: 'left',
          lineGap: 4,
        });
    });

    pdf.end();
  });
}

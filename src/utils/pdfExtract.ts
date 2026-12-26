import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const MAX_PDF_PAGES = 10;
export const MAX_BRIEF_FILE_BYTES = 20 * 1024 * 1024; // 20 MB

export interface ExtractedBriefFile {
  fileName: string;
  fileSizeBytes: number;
  kind: 'pdf' | 'text';
  pageCount: number;
  text: string;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function reconstructPageLines(items: Array<{ str?: string; hasEOL?: boolean; transform?: number[] }>): string {
  const lines: string[] = [];
  let currentLine = '';
  let lastY: number | null = null;

  for (const item of items) {
    const str = item.str ?? '';
    const y = Array.isArray(item.transform) ? Math.round(item.transform[5]) : null;

    if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
      if (currentLine.trim()) lines.push(currentLine.trim());
      currentLine = str;
    } else {
      if (currentLine && str && !currentLine.endsWith(' ') && !str.startsWith(' ')) {
        currentLine += ' ';
      }
      currentLine += str;
    }

    if (item.hasEOL) {
      if (currentLine.trim()) lines.push(currentLine.trim());
      currentLine = '';
      lastY = null;
    } else {
      lastY = y;
    }
  }

  if (currentLine.trim()) {
    lines.push(currentLine.trim());
  }

  return lines.join('\n').trim();
}

export async function extractBriefFromFile(file: File): Promise<ExtractedBriefFile> {
  if (file.size > MAX_BRIEF_FILE_BYTES) {
    throw new Error(`File is too large (${formatFileSize(file.size)}). Maximum allowed size is 20 MB.`);
  }

  const lower = file.name.toLowerCase();
  const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
  const isText =
    file.type.startsWith('text/') || lower.endsWith('.txt') || lower.endsWith('.md');

  if (!isPdf && !isText) {
    throw new Error('Unsupported file type. Please upload a PDF (up to 10 pages), .txt, or .md file.');
  }

  if (isText) {
    const text = (await file.text()).trim();
    if (!text) {
      throw new Error('The uploaded text file is empty.');
    }
    return {
      fileName: file.name,
      fileSizeBytes: file.size,
      kind: 'text',
      pageCount: 1,
      text,
    };
  }

  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  try {
    if (pdf.numPages > MAX_PDF_PAGES) {
      throw new Error(
        `This PDF has ${pdf.numPages} pages. Please upload a PDF with ${MAX_PDF_PAGES} pages or fewer.`
      );
    }

    const pageTexts: string[] = [];
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const pageText = reconstructPageLines(
        content.items as Array<{ str?: string; hasEOL?: boolean; transform?: number[] }>
      );
      if (pageText) {
        pageTexts.push(
          pdf.numPages > 1 ? `--- Page ${pageNum} of ${pdf.numPages} ---\n${pageText}` : pageText
        );
      }
    }

    const combined = pageTexts.join('\n\n').trim();
    if (!combined) {
      throw new Error(
        `Read ${pdf.numPages} page(s), but no selectable text was found. Please upload a text-based PDF (not a scanned image).`
      );
    }

    return {
      fileName: file.name,
      fileSizeBytes: file.size,
      kind: 'pdf',
      pageCount: pdf.numPages,
      text: combined,
    };
  } finally {
    await loadingTask.destroy();
  }
}

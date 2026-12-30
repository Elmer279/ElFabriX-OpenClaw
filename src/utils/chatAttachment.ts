import JSZip from 'jszip';
import { extractBriefFromFile, formatFileSize } from './pdfExtract';

export type ChatAttachmentKind =
  | 'word'
  | 'excel'
  | 'google-sheet'
  | 'markdown'
  | 'powerpoint'
  | 'pdf';

export interface ChatAttachment {
  id: string;
  kind: ChatAttachmentKind;
  name: string;
  sizeLabel: string;
  url?: string;
  extractedText?: string;
  note?: string;
}

export const CHAT_ATTACHMENT_ACCEPT = [
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.csv',
  '.tsv',
  '.ods',
  '.md',
  '.markdown',
  '.ppt',
  '.pptx',
  '.pdf',
  'application/pdf',
  'text/markdown',
  'text/csv',
  'text/tab-separated-values',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.oasis.opendocument.spreadsheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
].join(',');

export const CHAT_ATTACHMENT_KIND_LABEL: Record<ChatAttachmentKind, string> = {
  word: 'Word',
  excel: 'Excel',
  'google-sheet': 'Google Sheet',
  markdown: 'MD',
  powerpoint: 'PowerPoint',
  pdf: 'PDF',
};

const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024; // 20 MB
const MAX_EXTRACTED_CHARS = 4000;

function truncateText(text: string): string {
  const clean = text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (clean.length <= MAX_EXTRACTED_CHARS) return clean;
  return `${clean.slice(0, MAX_EXTRACTED_CHARS)}\n…(truncated)`;
}

function classifyAttachmentKind(fileName: string): ChatAttachmentKind | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'markdown';
  if (lower.endsWith('.doc') || lower.endsWith('.docx')) return 'word';
  if (lower.endsWith('.ppt') || lower.endsWith('.pptx')) return 'powerpoint';
  if (lower.endsWith('.ods')) return 'google-sheet';
  if (
    lower.endsWith('.xls') ||
    lower.endsWith('.xlsx') ||
    lower.endsWith('.csv') ||
    lower.endsWith('.tsv')
  ) {
    return 'excel';
  }
  return null;
}

function extractXmlTextNodes(xml: string, tagLocalNames: string[]): string[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) return [];
  const wanted = new Set(tagLocalNames);
  const results: string[] = [];
  const all = doc.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    if (wanted.has(el.localName)) {
      const value = (el.textContent ?? '').trim();
      if (value) results.push(value);
    }
  }
  return results;
}

async function extractDocxText(file: File): Promise<string> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const entry = zip.file('word/document.xml');
  if (!entry) return '';
  const xml = await entry.async('string');
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'application/xml');
  const paragraphs = doc.getElementsByTagName('*');
  const lines: string[] = [];
  for (let i = 0; i < paragraphs.length; i++) {
    const el = paragraphs[i];
    if (el.localName === 'p') {
      const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (text) lines.push(text);
    }
  }
  return truncateText(lines.join('\n'));
}

async function extractXlsxText(file: File): Promise<string> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const sharedStringsFile = zip.file('xl/sharedStrings.xml');
  const sharedStrings: string[] = [];
  if (sharedStringsFile) {
    const ssXml = await sharedStringsFile.async('string');
    const parser = new DOMParser();
    const doc = parser.parseFromString(ssXml, 'application/xml');
    const nodes = doc.getElementsByTagName('*');
    for (let i = 0; i < nodes.length; i++) {
      if (nodes[i].localName === 'si') {
        sharedStrings.push((nodes[i].textContent ?? '').trim());
      }
    }
  }

  const sheetPaths = Object.keys(zip.files)
    .filter((p) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(p))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .slice(0, 5);

  const sections: string[] = [];
  for (const path of sheetPaths) {
    const xml = await zip.files[path].async('string');
    const parser = new DOMParser();
    const doc = parser.parseFromString(xml, 'application/xml');
    const rows: string[] = [];
    const nodes = doc.getElementsByTagName('*');
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (el.localName !== 'row') continue;
      const cellValues: string[] = [];
      for (let j = 0; j < el.children.length; j++) {
        const cell = el.children[j];
        if (cell.localName !== 'c') continue;
        const type = cell.getAttribute('t');
        let raw = '';
        for (let k = 0; k < cell.children.length; k++) {
          const child = cell.children[k];
          if (child.localName === 'v' || child.localName === 'is') {
            raw = (child.textContent ?? '').trim();
            break;
          }
        }
        if (!raw) continue;
        if (type === 's') {
          const idx = Number(raw);
          cellValues.push(Number.isFinite(idx) && sharedStrings[idx] !== undefined ? sharedStrings[idx] : raw);
        } else {
          cellValues.push(raw);
        }
      }
      if (cellValues.length > 0) rows.push(cellValues.join(' | '));
      if (rows.length >= 60) break;
    }
    if (rows.length > 0) {
      const sheetName = path.replace(/^xl\/worksheets\//i, '').replace(/\.xml$/i, '');
      sections.push(`[${sheetName}]\n${rows.join('\n')}`);
    }
  }
  return truncateText(sections.join('\n\n'));
}

async function extractOdsText(file: File): Promise<string> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const contentFile = zip.file('content.xml');
  if (!contentFile) return '';
  const xml = await contentFile.async('string');
  const lines = extractXmlTextNodes(xml, ['p']);
  return truncateText(lines.join('\n'));
}

async function extractPptxText(file: File): Promise<string> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const slidePaths = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .slice(0, 20);

  const slides: string[] = [];
  for (let i = 0; i < slidePaths.length; i++) {
    const xml = await zip.files[slidePaths[i]].async('string');
    const texts = extractXmlTextNodes(xml, ['t']);
    if (texts.length > 0) {
      slides.push(`--- Slide ${i + 1} ---\n${texts.join(' ')}`);
    }
  }
  return truncateText(slides.join('\n\n'));
}

export async function buildChatAttachmentFromFile(file: File): Promise<ChatAttachment> {
  if (file.size > MAX_ATTACHMENT_BYTES) {
    throw new Error(`"${file.name}" is too large (${formatFileSize(file.size)}). Max 20 MB.`);
  }

  const kind = classifyAttachmentKind(file.name);
  if (!kind) {
    throw new Error(
      `Unsupported file "${file.name}". Please attach Word (.doc/.docx), Excel (.xls/.xlsx/.csv), Google Sheet (.ods/.xlsx), Markdown (.md), PowerPoint (.ppt/.pptx), or PDF (.pdf).`
    );
  }

  const lower = file.name.toLowerCase();
  let extractedText = '';
  let note: string | undefined;

  try {
    if (kind === 'pdf') {
      const parsed = await extractBriefFromFile(file);
      extractedText = truncateText(parsed.text);
    } else if (kind === 'markdown' || lower.endsWith('.csv') || lower.endsWith('.tsv')) {
      extractedText = truncateText(await file.text());
    } else if (lower.endsWith('.docx')) {
      extractedText = await extractDocxText(file);
    } else if (lower.endsWith('.xlsx')) {
      extractedText = await extractXlsxText(file);
    } else if (lower.endsWith('.ods')) {
      extractedText = await extractOdsText(file);
    } else if (lower.endsWith('.pptx')) {
      extractedText = await extractPptxText(file);
    } else {
      note = 'Legacy binary file attached (save as .docx/.xlsx/.pptx for full text reading).';
    }
  } catch (err) {
    note =
      err instanceof Error
        ? err.message
        : 'File attached (could not extract text preview).';
  }

  return {
    id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    kind,
    name: file.name,
    sizeLabel: formatFileSize(file.size),
    ...(extractedText ? { extractedText } : {}),
    ...(note ? { note } : {}),
  };
}

export function buildGoogleSheetAttachment(rawUrl: string): ChatAttachment {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Please paste a valid Google Sheet URL starting with https://');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Google Sheet link must use https://');
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== 'docs.google.com' && !host.endsWith('.google.com')) {
    throw new Error('Please paste a valid Google Sheets link (docs.google.com/spreadsheets/…).');
  }
  return {
    id: `att-gsheet-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    kind: 'google-sheet',
    name: parsed.pathname.includes('/spreadsheets/')
      ? 'Google Sheet'
      : `Google Sheet (${parsed.host})`,
    sizeLabel: 'Link',
    url: parsed.toString(),
    note: 'Linked Google Sheet URL (make sure link sharing is enabled if you want others to open it).',
  };
}

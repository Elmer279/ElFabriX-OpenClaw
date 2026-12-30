export interface SheetMetadata {
  spreadsheetId: string;
  title: string;
  tabs: string[];
}

export interface SheetEnvRow {
  no: number;
  key: string;
  value: string;
}

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const SPREADSHEET_ID_RE = /^[a-zA-Z0-9_-]{20,120}$/;

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (SPREADSHEET_ID_RE.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:' || url.hostname !== 'docs.google.com') return null;
    const match = url.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,120})/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

function escapeSheetTab(tabName: string): string {
  return `'${tabName.replace(/'/g, "''")}'`;
}

async function parseSheetsError(res: Response): Promise<string> {
  if (res.status === 401) {
    return 'Google Sheets session expired. Please sign in with Google again.';
  }
  if (res.status === 403) {
    return 'Permission denied for this Google Sheet. Make sure your signed-in Google account has edit access.';
  }
  if (res.status === 404) {
    return 'Google Sheet not found. Check the full spreadsheet URL.';
  }
  try {
    const data = (await res.json()) as { error?: { message?: string } };
    if (data?.error?.message) return data.error.message;
  } catch {
    // ignore parse error
  }
  return `Google Sheets request failed (HTTP ${res.status}).`;
}

export async function fetchSheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SheetMetadata> {
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}?fields=properties.title,sheets.properties.title`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const err = new Error(await parseSheetsError(res)) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  const data = (await res.json()) as {
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  };
  return {
    spreadsheetId,
    title: data.properties?.title || 'Google Sheet',
    tabs: (data.sheets || [])
      .map((s) => s.properties?.title || '')
      .filter((t): t is string => Boolean(t)),
  };
}

export async function readEnvRowsFromSheet(
  accessToken: string,
  spreadsheetId: string,
  tabName: string
): Promise<SheetEnvRow[]> {
  const range = `${escapeSheetTab(tabName)}!A:C`;
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(range)}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const err = new Error(await parseSheetsError(res)) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  const data = (await res.json()) as { values?: string[][] };
  const rawValues = Array.isArray(data.values) ? data.values : [];
  if (rawValues.length === 0) return [];

  const rows: SheetEnvRow[] = [];
  const startIdx = /^no\.?$/i.test(String(rawValues[0]?.[0] || '').trim()) ? 1 : 0;

  for (let i = startIdx; i < rawValues.length; i++) {
    const line = rawValues[i] || [];
    const no = Number(String(line[0] ?? '').trim());
    if (!Number.isInteger(no) || no < 1 || no > 1000) continue;
    const key = String(line[1] ?? '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, '')
      .slice(0, 64);
    const value = String(line[2] ?? '').trim().slice(0, 2000);
    rows.push({ no, key, value });
  }
  return rows;
}

export async function writeEnvRowsToSheet(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  rows: SheetEnvRow[]
): Promise<{ updatedRows: number; range: string }> {
  const sorted = [...rows].sort((a, b) => a.no - b.no);
  const values: Array<[string, string, string]> = [
    ['No.', 'Key', 'Value'],
    ...sorted.map((r): [string, string, string] => [String(r.no), r.key, r.value]),
  ];
  const endRow = Math.max(2, values.length);
  const range = `${escapeSheetTab(tabName)}!A1:C${endRow}`;
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`;

  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ range, majorDimension: 'ROWS', values }),
  });
  if (!res.ok) {
    const err = new Error(await parseSheetsError(res)) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return { updatedRows: sorted.length, range };
}

export async function createEnvSpreadsheet(
  accessToken: string,
  title: string,
  tabName: string,
  rows: SheetEnvRow[]
): Promise<{ spreadsheetId: string; spreadsheetUrl: string; tabName: string }> {
  const safeTab = tabName.trim() || 'LLM';
  const createRes = await fetch(SHEETS_API_BASE, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title: title.trim() || 'Environment OpenClaw - LLM' },
      sheets: [{ properties: { title: safeTab } }],
    }),
  });
  if (!createRes.ok) {
    const err = new Error(await parseSheetsError(createRes)) as Error & { status?: number };
    err.status = createRes.status;
    throw err;
  }
  const created = (await createRes.json()) as {
    spreadsheetId: string;
    spreadsheetUrl?: string;
  };
  await writeEnvRowsToSheet(accessToken, created.spreadsheetId, safeTab, rows);
  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
    tabName: safeTab,
  };
}

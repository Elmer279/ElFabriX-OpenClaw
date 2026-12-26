export class WorkspaceApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'WorkspaceApiError';
    this.status = status;
  }
}

async function workspaceFetch<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...init, headers });
  if (!res.ok) {
    let message = `Google API request failed (${res.status})`;
    try {
      const errBody = (await res.json()) as { error?: { message?: string } };
      if (errBody?.error?.message) {
        message = errBody.error.message;
      }
    } catch {
      // Ignore parse failures
    }
    throw new WorkspaceApiError(res.status, message);
  }
  if (res.status === 204) {
    return {} as T;
  }
  return (await res.json()) as T;
}

// --- Google Drive ---
export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
}

export async function listDriveFiles(accessToken: string, searchQuery = ''): Promise<DriveFile[]> {
  const trimmed = searchQuery.trim().replace(/'/g, "\\'");
  const q = trimmed ? `trashed = false and name contains '${trimmed}'` : 'trashed = false';
  const params = new URLSearchParams({
    pageSize: '25',
    fields: 'files(id,name,mimeType,modifiedTime,size,webViewLink)',
    orderBy: 'modifiedTime desc',
    q,
  });
  const data = await workspaceFetch<{ files?: DriveFile[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    accessToken
  );
  return data.files ?? [];
}

export async function createDriveFolder(accessToken: string, name: string): Promise<DriveFile> {
  return workspaceFetch<DriveFile>('https://www.googleapis.com/drive/v3/files', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      name: name.trim(),
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
}

export async function trashDriveFile(accessToken: string, fileId: string): Promise<void> {
  const safeId = encodeURIComponent(fileId.trim());
  await workspaceFetch(`https://www.googleapis.com/drive/v3/files/${safeId}`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify({ trashed: true }),
  });
}

// --- Google Sheets ---
export interface SpreadsheetSummary {
  spreadsheetId: string;
  properties?: { title?: string };
  spreadsheetUrl?: string;
}

export async function createSpreadsheet(
  accessToken: string,
  title: string
): Promise<SpreadsheetSummary> {
  return workspaceFetch<SpreadsheetSummary>('https://sheets.googleapis.com/v4/spreadsheets', accessToken, {
    method: 'POST',
    body: JSON.stringify({ properties: { title: title.trim() } }),
  });
}

export async function readSheetValues(
  accessToken: string,
  spreadsheetId: string,
  range = 'A1:H20'
): Promise<string[][]> {
  const safeId = encodeURIComponent(spreadsheetId.trim());
  const safeRange = encodeURIComponent(range.trim() || 'A1:H20');
  const data = await workspaceFetch<{ values?: string[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${safeId}/values/${safeRange}`,
    accessToken
  );
  return data.values ?? [];
}

export async function appendSheetRow(
  accessToken: string,
  spreadsheetId: string,
  values: string[],
  range = 'A1'
): Promise<void> {
  const safeId = encodeURIComponent(spreadsheetId.trim());
  const safeRange = encodeURIComponent(range.trim() || 'A1');
  await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${safeId}/values/${safeRange}:append?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ values: [values] }),
    }
  );
}

// --- Gmail ---
export interface GmailMessageSummary {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
}

function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

export async function listGmailMessages(
  accessToken: string,
  searchQuery = ''
): Promise<GmailMessageSummary[]> {
  const params = new URLSearchParams({ maxResults: '15' });
  if (searchQuery.trim()) {
    params.set('q', searchQuery.trim());
  }
  const list = await workspaceFetch<{ messages?: { id: string; threadId: string }[] }>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
    accessToken
  );
  const items = list.messages ?? [];
  const details = await Promise.all(
    items.slice(0, 10).map(async (item) => {
      const safeId = encodeURIComponent(item.id);
      const msg = await workspaceFetch<{
        id: string;
        threadId: string;
        snippet?: string;
        payload?: { headers?: { name: string; value: string }[] };
      }>(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${safeId}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
        accessToken
      );
      const headers = msg.payload?.headers ?? [];
      const getHeader = (name: string) =>
        headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? '';
      return {
        id: msg.id,
        threadId: msg.threadId,
        subject: getHeader('Subject') || '(No subject)',
        from: getHeader('From') || 'Unknown sender',
        date: getHeader('Date') || '',
        snippet: msg.snippet ?? '',
      };
    })
  );
  return details;
}

export async function sendGmailMessage(
  accessToken: string,
  to: string,
  subject: string,
  body: string
): Promise<{ id: string }> {
  const rawMessage = [
    `To: ${sanitizeHeaderValue(to)}`,
    `Subject: ${sanitizeHeaderValue(subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    body,
  ].join('\r\n');

  return workspaceFetch<{ id: string }>(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ raw: encodeBase64Url(rawMessage) }),
    }
  );
}

// --- Google Calendar ---
export interface CalendarEvent {
  id: string;
  summary?: string;
  description?: string;
  htmlLink?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
}

export async function listCalendarEvents(accessToken: string): Promise<CalendarEvent[]> {
  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    timeMin: new Date().toISOString(),
    maxResults: '15',
  });
  const data = await workspaceFetch<{ items?: CalendarEvent[] }>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    accessToken
  );
  return data.items ?? [];
}

export async function createCalendarEvent(
  accessToken: string,
  input: { summary: string; description?: string; startIso: string; endIso: string }
): Promise<CalendarEvent> {
  return workspaceFetch<CalendarEvent>(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        summary: input.summary.trim(),
        description: input.description?.trim() || undefined,
        start: { dateTime: input.startIso },
        end: { dateTime: input.endIso },
      }),
    }
  );
}

export async function deleteCalendarEvent(accessToken: string, eventId: string): Promise<void> {
  const safeId = encodeURIComponent(eventId.trim());
  await workspaceFetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${safeId}`,
    accessToken,
    { method: 'DELETE' }
  );
}

// --- Google Docs ---
export interface GoogleDocSummary {
  documentId: string;
  title: string;
  revisionId?: string;
  bodyTextPreview?: string;
}

function extractDocPreview(body?: { content?: Array<{ paragraph?: { elements?: Array<{ textRun?: { content?: string } }> } }> }): string {
  if (!body?.content) return '';
  const chunks: string[] = [];
  for (const el of body.content) {
    for (const pe of el.paragraph?.elements ?? []) {
      if (pe.textRun?.content) chunks.push(pe.textRun.content);
    }
    if (chunks.join('').length > 500) break;
  }
  return chunks.join('').trim().slice(0, 500);
}

export async function createGoogleDoc(
  accessToken: string,
  title: string
): Promise<GoogleDocSummary> {
  return workspaceFetch<GoogleDocSummary>('https://docs.googleapis.com/v1/documents', accessToken, {
    method: 'POST',
    body: JSON.stringify({ title: title.trim() }),
  });
}

export async function getGoogleDoc(
  accessToken: string,
  documentId: string
): Promise<GoogleDocSummary> {
  const safeId = encodeURIComponent(documentId.trim());
  const data = await workspaceFetch<{
    documentId: string;
    title: string;
    revisionId?: string;
    body?: { content?: Array<{ paragraph?: { elements?: Array<{ textRun?: { content?: string } }> } }> };
  }>(`https://docs.googleapis.com/v1/documents/${safeId}`, accessToken);
  return {
    documentId: data.documentId,
    title: data.title,
    revisionId: data.revisionId,
    bodyTextPreview: extractDocPreview(data.body),
  };
}

// --- Google Slides ---
export interface SlidesSummary {
  presentationId: string;
  title: string;
  slidesCount: number;
}

export async function createPresentation(
  accessToken: string,
  title: string
): Promise<SlidesSummary> {
  const data = await workspaceFetch<{
    presentationId: string;
    title: string;
    slides?: unknown[];
  }>('https://slides.googleapis.com/v1/presentations', accessToken, {
    method: 'POST',
    body: JSON.stringify({ title: title.trim() }),
  });
  return {
    presentationId: data.presentationId,
    title: data.title,
    slidesCount: data.slides?.length ?? 0,
  };
}

export async function getPresentation(
  accessToken: string,
  presentationId: string
): Promise<SlidesSummary> {
  const safeId = encodeURIComponent(presentationId.trim());
  const data = await workspaceFetch<{
    presentationId: string;
    title: string;
    slides?: unknown[];
  }>(`https://slides.googleapis.com/v1/presentations/${safeId}`, accessToken);
  return {
    presentationId: data.presentationId,
    title: data.title,
    slidesCount: data.slides?.length ?? 0,
  };
}

// --- Google Forms ---
export interface GoogleFormSummary {
  formId: string;
  info?: { title?: string; documentTitle?: string; description?: string };
  responderUri?: string;
  itemsCount?: number;
}

export async function createGoogleForm(
  accessToken: string,
  title: string
): Promise<GoogleFormSummary> {
  const data = await workspaceFetch<{
    formId: string;
    info?: { title?: string; documentTitle?: string; description?: string };
    responderUri?: string;
    items?: unknown[];
  }>('https://forms.googleapis.com/v1/forms', accessToken, {
    method: 'POST',
    body: JSON.stringify({ info: { title: title.trim() } }),
  });
  return {
    formId: data.formId,
    info: data.info,
    responderUri: data.responderUri,
    itemsCount: data.items?.length ?? 0,
  };
}

export async function getGoogleForm(
  accessToken: string,
  formId: string
): Promise<GoogleFormSummary> {
  const safeId = encodeURIComponent(formId.trim());
  const data = await workspaceFetch<{
    formId: string;
    info?: { title?: string; documentTitle?: string; description?: string };
    responderUri?: string;
    items?: unknown[];
  }>(`https://forms.googleapis.com/v1/forms/${safeId}`, accessToken);
  return {
    formId: data.formId,
    info: data.info,
    responderUri: data.responderUri,
    itemsCount: data.items?.length ?? 0,
  };
}

export async function listFormResponses(
  accessToken: string,
  formId: string
): Promise<{ responseId: string; createTime?: string }[]> {
  const safeId = encodeURIComponent(formId.trim());
  const data = await workspaceFetch<{ responses?: { responseId: string; createTime?: string }[] }>(
    `https://forms.googleapis.com/v1/forms/${safeId}/responses`,
    accessToken
  );
  return data.responses ?? [];
}

// --- Google Meet ---
export interface MeetSpace {
  name: string;
  meetingUri?: string;
  meetingCode?: string;
  config?: { accessType?: string };
}

export async function createMeetSpace(accessToken: string): Promise<MeetSpace> {
  return workspaceFetch<MeetSpace>('https://meet.googleapis.com/v2/spaces', accessToken, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function getMeetSpace(accessToken: string, spaceName: string): Promise<MeetSpace> {
  const normalized = spaceName.trim().startsWith('spaces/')
    ? spaceName.trim()
    : `spaces/${spaceName.trim()}`;
  const encodedPath = normalized
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  return workspaceFetch<MeetSpace>(`https://meet.googleapis.com/v2/${encodedPath}`, accessToken);
}

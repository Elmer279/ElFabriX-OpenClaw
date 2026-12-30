import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { PersonalAccountRecord, PersonalAccountStatus } from '../types';
import { app, auth } from './googleAuth';

const configuredDatabaseId = (
  firebaseConfig as { firestoreDatabaseId?: string }
).firestoreDatabaseId;

function createDbInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
      },
      configuredDatabaseId || undefined
    );
  } catch {
    return configuredDatabaseId
      ? getFirestore(app, configuredDatabaseId)
      : getFirestore(app);
  }
}

export const db = createDbInstance();

async function testConnection() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn(
        'Cloud Firestore could not be reached yet; retrying in the background while keeping local data available.'
      );
    }
  }
}
void testConnection();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashOptionalPassword(password: string): Promise<string> {
  if (!password) return '';
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: 120000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return `pbkdf2-sha256$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(derivedBits))}`;
}

function generateAccountId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return `acc-${Date.now()}-${bytesToHex(bytes)}`;
}

function formatDocTimestamp(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return new Date().toISOString();
}

function normalizeUrlForSchema(rawUrl: string): string {
  const trimmed = rawUrl.trim().slice(0, 300);
  if (!trimmed) return '';
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 300);
    }
    return '';
  } catch {
    return '';
  }
}

function connectedAccountsCollectionPath(uid: string): string {
  return `users/${uid}/connectedAccounts`;
}

export async function listConnectedAccounts(uid: string): Promise<PersonalAccountRecord[]> {
  const path = connectedAccountsCollectionPath(uid);
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snapshot = await getDocs(q);
    const records: PersonalAccountRecord[] = snapshot.docs.map((snap) => {
      const data = snap.data() as Record<string, unknown>;
      return {
        id: snap.id,
        name: typeof data.name === 'string' ? data.name : '',
        url: typeof data.url === 'string' ? data.url : '',
        username: typeof data.username === 'string' ? data.username : '',
        hasPassword: data.hasPassword === true,
        accountType: typeof data.accountType === 'string' ? data.accountType : 'Web Account',
        platform: typeof data.platform === 'string' ? data.platform : '',
        status: data.status === 'Connected' ? 'Connected' : 'Not Connected',
        createdAt: formatDocTimestamp(data.createdAt),
      };
    });
    return records.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createConnectedAccount(
  uid: string,
  input: {
    name: string;
    url: string;
    username: string;
    password: string;
    accountType: string;
    platform?: string;
    status: PersonalAccountStatus;
  }
): Promise<PersonalAccountRecord> {
  const id = generateAccountId();
  const path = `${connectedAccountsCollectionPath(uid)}/${id}`;
  const name = input.name.trim().slice(0, 100);
  const url = normalizeUrlForSchema(input.url);
  const username = input.username.trim().slice(0, 120);
  const accountType = (input.accountType.trim() || 'Web Account').slice(0, 60);
  const platform = (input.platform?.trim() || '').slice(0, 60);
  const hasPassword = input.password.length > 0;
  const passwordHash = hasPassword ? await hashOptionalPassword(input.password) : '';

  try {
    await setDoc(doc(db, connectedAccountsCollectionPath(uid), id), {
      ownerId: uid,
      name,
      url,
      username,
      hasPassword,
      passwordHash,
      accountType,
      platform,
      status: input.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      name,
      url,
      username,
      hasPassword,
      accountType,
      platform,
      status: input.status,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateConnectedAccountStatus(
  uid: string,
  id: string,
  status: PersonalAccountStatus
): Promise<void> {
  const path = `${connectedAccountsCollectionPath(uid)}/${id}`;
  try {
    await updateDoc(doc(db, connectedAccountsCollectionPath(uid), id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteConnectedAccount(uid: string, id: string): Promise<void> {
  const path = `${connectedAccountsCollectionPath(uid)}/${id}`;
  try {
    await deleteDoc(doc(db, connectedAccountsCollectionPath(uid), id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export type CalendarEventCategory = 'Meeting' | 'Task' | 'Reminder' | 'Release';

export interface CalendarEventRecord {
  id: string;
  title: string;
  date: string;
  time: string;
  category: CalendarEventCategory;
  details: string;
  completed: boolean;
  createdAt: string;
}

export interface WorkspaceNoteRecord {
  id: string;
  title: string;
  content: string;
  tag: string;
  date?: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

function normalizeNoteDate(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : '';
}

function calendarCollectionPath(uid: string): string {
  return `users/${uid}/calendarEvents`;
}

function notesCollectionPath(uid: string): string {
  return `users/${uid}/notes`;
}

const VALID_EVENT_CATEGORIES = new Set<CalendarEventCategory>([
  'Meeting',
  'Task',
  'Reminder',
  'Release',
]);

export async function listCalendarEvents(uid: string): Promise<CalendarEventRecord[]> {
  const path = calendarCollectionPath(uid);
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((snap) => {
        const d = snap.data() as Record<string, unknown>;
        const cat =
          typeof d.category === 'string' && VALID_EVENT_CATEGORIES.has(d.category as CalendarEventCategory)
            ? (d.category as CalendarEventCategory)
            : 'Task';
        return {
          id: snap.id,
          title: typeof d.title === 'string' ? d.title : '',
          date: typeof d.date === 'string' ? d.date : '',
          time: typeof d.time === 'string' ? d.time : '',
          category: cat,
          details: typeof d.details === 'string' ? d.details : '',
          completed: d.completed === true,
          createdAt: formatDocTimestamp(d.createdAt),
        };
      })
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCalendarEvent(
  uid: string,
  input: {
    title: string;
    date: string;
    time: string;
    category: CalendarEventCategory;
    details: string;
  }
): Promise<CalendarEventRecord> {
  const id = `evt-${Date.now()}-${bytesToHex(crypto.getRandomValues(new Uint8Array(6)))}`;
  const path = `${calendarCollectionPath(uid)}/${id}`;
  const title = input.title.trim().slice(0, 120);
  const date = input.date.trim().slice(0, 10);
  const time = input.time.trim().slice(0, 20);
  const category = VALID_EVENT_CATEGORIES.has(input.category) ? input.category : 'Task';
  const details = input.details.trim().slice(0, 500);
  try {
    await setDoc(doc(db, calendarCollectionPath(uid), id), {
      ownerId: uid,
      title,
      date,
      time,
      category,
      details,
      completed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      title,
      date,
      time,
      category,
      details,
      completed: false,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleCalendarEventCompleted(
  uid: string,
  id: string,
  completed: boolean
): Promise<void> {
  const path = `${calendarCollectionPath(uid)}/${id}`;
  try {
    await updateDoc(doc(db, calendarCollectionPath(uid), id), {
      completed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCalendarEvent(uid: string, id: string): Promise<void> {
  const path = `${calendarCollectionPath(uid)}/${id}`;
  try {
    await deleteDoc(doc(db, calendarCollectionPath(uid), id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listWorkspaceNotes(uid: string): Promise<WorkspaceNoteRecord[]> {
  const path = notesCollectionPath(uid);
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((snap) => {
        const d = snap.data() as Record<string, unknown>;
        return {
          id: snap.id,
          title: typeof d.title === 'string' ? d.title : 'Untitled Note',
          content: typeof d.content === 'string' ? d.content : '',
          tag: typeof d.tag === 'string' ? d.tag : '',
          date: typeof d.date === 'string' ? normalizeNoteDate(d.date) : '',
          pinned: d.pinned === true,
          createdAt: formatDocTimestamp(d.createdAt),
          updatedAt: formatDocTimestamp(d.updatedAt),
        };
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createWorkspaceNote(
  uid: string,
  input: { title: string; content: string; tag: string; date?: string; pinned?: boolean }
): Promise<WorkspaceNoteRecord> {
  const id = `note-${Date.now()}-${bytesToHex(crypto.getRandomValues(new Uint8Array(6)))}`;
  const path = `${notesCollectionPath(uid)}/${id}`;
  const title = (input.title.trim() || 'Untitled Note').slice(0, 120);
  const content = input.content.slice(0, 10000);
  const tag = input.tag.trim().slice(0, 40);
  const date = normalizeNoteDate(input.date);
  const pinned = Boolean(input.pinned);
  const nowIso = new Date().toISOString();
  try {
    await setDoc(doc(db, notesCollectionPath(uid), id), {
      ownerId: uid,
      title,
      content,
      tag,
      date,
      pinned,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      title,
      content,
      tag,
      date,
      pinned,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateWorkspaceNote(
  uid: string,
  id: string,
  input: { title: string; content: string; tag: string; date?: string; pinned: boolean }
): Promise<void> {
  const path = `${notesCollectionPath(uid)}/${id}`;
  try {
    await updateDoc(doc(db, notesCollectionPath(uid), id), {
      title: (input.title.trim() || 'Untitled Note').slice(0, 120),
      content: input.content.slice(0, 10000),
      tag: input.tag.trim().slice(0, 40),
      date: normalizeNoteDate(input.date),
      pinned: input.pinned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleWorkspaceNotePinned(
  uid: string,
  id: string,
  pinned: boolean
): Promise<void> {
  const path = `${notesCollectionPath(uid)}/${id}`;
  try {
    await updateDoc(doc(db, notesCollectionPath(uid), id), {
      pinned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteWorkspaceNote(uid: string, id: string): Promise<void> {
  const path = `${notesCollectionPath(uid)}/${id}`;
  try {
    await deleteDoc(doc(db, notesCollectionPath(uid), id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

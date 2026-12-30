import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { PersonalAccountRecord, PersonalAccountStatus } from '../types';
import { app, auth } from './googleAuth';

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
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
    status: PersonalAccountStatus;
  }
): Promise<PersonalAccountRecord> {
  const id = generateAccountId();
  const path = `${connectedAccountsCollectionPath(uid)}/${id}`;
  const name = input.name.trim().slice(0, 100);
  const url = normalizeUrlForSchema(input.url);
  const username = input.username.trim().slice(0, 120);
  const accountType = (input.accountType.trim() || 'Web Account').slice(0, 60);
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

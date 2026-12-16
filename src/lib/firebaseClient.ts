import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  limit,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { VideoArchiveItem } from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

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

export async function signInWithGoogle() {
  const provider = new GoogleAuthProvider();
  return signInWithPopup(auth, provider);
}

export async function signInWithEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function registerWithEmail(email: string, password: string, displayName?: string) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (displayName && displayName.trim()) {
    await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 120) });
  }
  await sendEmailVerification(cred.user);
  return cred;
}

export async function resendVerificationEmail(user: User) {
  return sendEmailVerification(user);
}

export async function resetPasswordEmail(email: string) {
  return sendPasswordResetEmail(auth, email.trim());
}

export async function signOutUser() {
  return signOut(auth);
}

export interface UserPreferencesDoc {
  uid: string;
  email?: string;
  displayName?: string;
  canvaCoupled: boolean;
  proActive: boolean;
}

export async function ensureUserProfile(
  user: User,
  defaults: { canvaCoupled: boolean; proActive: boolean }
): Promise<UserPreferencesDoc | null> {
  if (!user.emailVerified) return null;
  const userRef = doc(db, 'users', user.uid);
  const path = `users/${user.uid}`;
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        canvaCoupled: defaults.canvaCoupled,
        proActive: defaults.proActive,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (user.email) payload.email = user.email.slice(0, 200);
      if (user.displayName) payload.displayName = user.displayName.slice(0, 120);
      await setDoc(userRef, payload);
      return {
        uid: user.uid,
        email: user.email ?? undefined,
        displayName: user.displayName ?? undefined,
        canvaCoupled: defaults.canvaCoupled,
        proActive: defaults.proActive,
      };
    }
    const data = snap.data();
    return {
      uid: user.uid,
      email: typeof data.email === 'string' ? data.email : undefined,
      displayName: typeof data.displayName === 'string' ? data.displayName : undefined,
      canvaCoupled: Boolean(data.canvaCoupled),
      proActive: Boolean(data.proActive),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateUserPreferences(
  uid: string,
  patch: { canvaCoupled?: boolean; proActive?: boolean }
): Promise<void> {
  if (!auth.currentUser?.emailVerified) return;
  const userRef = doc(db, 'users', uid);
  const path = `users/${uid}`;
  try {
    await updateDoc(userRef, {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  return cleaned || `item-${Date.now()}`;
}

export async function loadUserArchives(uid: string): Promise<VideoArchiveItem[]> {
  if (!auth.currentUser?.emailVerified) return [];
  const path = `users/${uid}/archives`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    const results: VideoArchiveItem[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const createdAtIso =
        d.createdAt instanceof Timestamp
          ? d.createdAt.toDate().toISOString()
          : typeof d.createdAt === 'string'
            ? d.createdAt
            : new Date().toISOString();
      results.push({
        id: String(d.id || docSnap.id),
        title: String(d.title || 'Sin título'),
        topic: String(d.topic || 'General'),
        subtopic: String(d.subtopic || ''),
        summary: String(d.summary || ''),
        tags: Array.isArray(d.tags) ? d.tags.map(String) : [],
        sourceUrl: typeof d.sourceUrl === 'string' ? d.sourceUrl : undefined,
        localRef: typeof d.localRef === 'string' ? d.localRef : undefined,
        platformLabel: String(d.platformLabel || 'Web'),
        durationSec: Number(d.durationSec || 0),
        metadataSizeBytes: Number(d.metadataSizeBytes || 0),
        blobSizeBytes: Number(d.blobSizeBytes || 0),
        hasLocalBlob: Boolean(d.hasLocalBlob),
        mimeType: typeof d.mimeType === 'string' ? d.mimeType : undefined,
        thumbnailUrl: typeof d.thumbnailUrl === 'string' ? d.thumbnailUrl : undefined,
        createdAt: createdAtIso,
        vtsStamped: Boolean(d.vtsStamped),
        vtsSignature: typeof d.vtsSignature === 'string' ? d.vtsSignature : undefined,
        obfuscatedPayload: typeof d.obfuscatedPayload === 'string' ? d.obfuscatedPayload : undefined,
        obfuscationMode: d.obfuscationMode as VideoArchiveItem['obfuscationMode'],
        obfuscationKeyHint: typeof d.obfuscationKeyHint === 'string' ? d.obfuscationKeyHint : undefined,
      });
    });
    return results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function syncArchiveEntryToFirestore(uid: string, item: VideoArchiveItem): Promise<void> {
  if (!auth.currentUser?.emailVerified) return;
  const safeId = sanitizeId(item.id);
  const path = `users/${uid}/archives/${safeId}`;
  const docRef = doc(db, 'users', uid, 'archives', safeId);

  const safeThumb =
    item.thumbnailUrl && item.thumbnailUrl.length <= 180_000 ? item.thumbnailUrl : undefined;

  const basePayload: Record<string, unknown> = {
    id: safeId,
    ownerId: uid,
    title: (item.title || 'Video').slice(0, 240),
    topic: (item.topic || 'General').slice(0, 80),
    subtopic: (item.subtopic || '').slice(0, 120),
    summary: (item.summary || '').slice(0, 1200),
    tags: (item.tags || []).slice(0, 10).map((t) => String(t).slice(0, 40)),
    platformLabel: (item.platformLabel || 'Web').slice(0, 100),
    durationSec: Math.max(0, Math.min(86400, Math.round(item.durationSec || 0))),
    metadataSizeBytes: Math.max(0, Math.min(1048576, Math.round(item.metadataSizeBytes || 0))),
    blobSizeBytes: Math.max(0, Math.round(item.blobSizeBytes || 0)),
    hasLocalBlob: Boolean(item.hasLocalBlob),
    vtsStamped: Boolean(item.vtsStamped),
    updatedAt: serverTimestamp(),
  };

  if (item.sourceUrl) basePayload.sourceUrl = item.sourceUrl.slice(0, 1000);
  if (item.localRef) basePayload.localRef = item.localRef.slice(0, 500);
  if (item.mimeType) basePayload.mimeType = item.mimeType.slice(0, 100);
  if (safeThumb) basePayload.thumbnailUrl = safeThumb;
  if (item.vtsSignature) basePayload.vtsSignature = item.vtsSignature.slice(0, 120);
  if (item.obfuscatedPayload) basePayload.obfuscatedPayload = item.obfuscatedPayload.slice(0, 4000);
  if (item.obfuscationMode) basePayload.obfuscationMode = item.obfuscationMode;
  if (item.obfuscationKeyHint) basePayload.obfuscationKeyHint = item.obfuscationKeyHint.slice(0, 60);

  try {
    const existingSnap = await getDoc(docRef);
    if (!existingSnap.exists()) {
      await setDoc(docRef, {
        ...basePayload,
        createdAt: serverTimestamp(),
      });
    } else {
      const { id: _i, ownerId: _o, ...updatable } = basePayload;
      await updateDoc(docRef, updatable);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteArchiveEntryFromFirestore(uid: string, itemId: string): Promise<void> {
  if (!auth.currentUser?.emailVerified) return;
  const safeId = sanitizeId(itemId);
  const path = `users/${uid}/archives/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'archives', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

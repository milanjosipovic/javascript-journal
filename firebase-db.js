/* ==========================================================================
   Firebase Cloud Firestore + Authentication Layer — JavaScript Journal
   Public read-only Digital Garden; only the verified owner can write/delete.
   ========================================================================== */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.1.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/11.1.0/firebase-auth.js';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  collection,
  doc,
  setDoc,
  onSnapshot,
  writeBatch,
} from 'https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js';

// Owner Google account allowed to plant, edit, and delete entries
// (Enforced server-side by Firestore Security Rules — see firestore.rules)
export const OWNER_EMAIL = 'milan.misho.josipovic@gmail.com';

const firebaseConfig = {
  apiKey: 'AIzaSyCoQ0UbXeOhamajmcecUXhLIKhP8QxGRP0',
  authDomain: 'javascript-journal.firebaseapp.com',
  projectId: 'javascript-journal',
  storageBucket: 'javascript-journal.firebasestorage.app',
  messagingSenderId: '540289683441',
  appId: '1:540289683441:web:623701461d81e3afcffe50',
};

const COLLECTION_NAME = 'entries';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Enable persistent offline IndexedDB cache when supported; fall back cleanly otherwise
let db;
try {
  db = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  });
} catch {
  db = getFirestore(app);
}

const entriesCol = collection(db, COLLECTION_NAME);

/**
 * Returns true if the signed-in Firebase user is the verified journal owner.
 */
export function isOwnerUser(user) {
  return Boolean(
    user &&
    user.email &&
    user.email.toLowerCase() === OWNER_EMAIL.toLowerCase() &&
    user.emailVerified !== false
  );
}

/**
 * Subscribe to Firebase Authentication state changes.
 */
export function subscribeAuth(onChange) {
  // Handle any returning redirect sign-in cleanly on mobile Safari / PWA
  getRedirectResult(auth).catch((err) => {
    console.warn('Redirect sign-in check:', err);
  });

  return onAuthStateChanged(auth, (user) => {
    onChange(user, isOwnerUser(user));
  });
}

/**
 * Trigger Google Sign-In (popup first; falls back to redirect on restricted mobile PWAs).
 */
export async function signInWithGoogle() {
  try {
    return await signInWithPopup(auth, googleProvider);
  } catch (err) {
    if (
      err &&
      (err.code === 'auth/popup-blocked' ||
        err.code === 'auth/operation-not-supported-in-this-environment')
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

/**
 * Sign out the current Firebase user.
 */
export async function signOutUser() {
  await signOut(auth);
}

/**
 * Subscribe to real-time updates for all journal entries in Firestore.
 * Returns an unsubscribe function.
 */
export function subscribeEntries(onEntries, onError) {
  return onSnapshot(
    entriesCol,
    { includeMetadataChanges: true },
    (snapshot) => {
      const entries = snapshot.docs.map((docSnap) => ({
        ...docSnap.data(),
        id: docSnap.id,
      }));
      const fromCache = snapshot.metadata.fromCache;
      const hasPendingWrites = snapshot.metadata.hasPendingWrites;
      onEntries(entries, { fromCache, hasPendingWrites });
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

/**
 * Create or update a single journal entry in Firestore.
 */
export async function saveEntryToCloud(entry) {
  const ref = doc(db, COLLECTION_NAME, entry.id);
  await setDoc(ref, entry);
}

/**
 * Delete an entry and clean up any relatedIds references in other entries atomically.
 */
export async function deleteEntryFromCloud(entryId, updatedRelatedEntries = []) {
  const batch = writeBatch(db);
  batch.delete(doc(db, COLLECTION_NAME, entryId));

  updatedRelatedEntries.forEach((other) => {
    batch.set(doc(db, COLLECTION_NAME, other.id), other);
  });

  await batch.commit();
}

/**
 * Batch-save multiple entries (used for JSON backup imports).
 */
export async function batchSaveEntriesToCloud(entries) {
  if (!entries || entries.length === 0) return;
  const CHUNK_SIZE = 450; // Firestore writeBatch limit is 500 ops
  for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
    const chunk = entries.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    chunk.forEach((entry) => {
      batch.set(doc(db, COLLECTION_NAME, entry.id), entry);
    });
    await batch.commit();
  }
}

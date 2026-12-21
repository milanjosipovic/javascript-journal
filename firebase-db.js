/* ==========================================================================
   Firebase Cloud Firestore Layer — JavaScript Journal
   Uses the official Firebase Modular Web SDK via CDN (no build step needed).
   ========================================================================== */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.1.0/firebase-app.js';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
} from 'https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js';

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
 * Batch-save multiple entries (used for JSON backup imports or migrating local notes).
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

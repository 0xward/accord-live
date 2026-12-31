"use client";

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from "firebase/auth";
import {
  addDoc,
  collection,
  getFirestore,
  onSnapshot,
  orderBy,
  query,
  where,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";
import type { ArchivedAccord } from "./types";

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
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
    providerInfo: Array<{ providerId?: string | null; email?: string | null }>;
  };
}

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

function ensureFirebase() {
  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  }
  if (!authInstance) {
    authInstance = getAuth(appInstance);
  }
  if (!dbInstance) {
    dbInstance = getFirestore(appInstance, firebaseConfig.firestoreDatabaseId);
  }
  return { app: appInstance, auth: authInstance, db: dbInstance };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const { auth } = ensureFirebase();
  const u = auth.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid,
      email: u?.email,
      emailVerified: u?.emailVerified,
      isAnonymous: u?.isAnonymous,
      tenantId: u?.tenantId,
      providerInfo:
        u?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) ?? [],
    },
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function getFirebaseAuth(): Auth {
  return ensureFirebase().auth;
}

export function normalizeLocalhostForAuth(): boolean {
  if (typeof window === "undefined") return false;
  const url = new URL(window.location.href);
  if (url.hostname === "127.0.0.1") {
    url.hostname = "localhost";
    window.location.replace(url.toString());
    return true;
  }
  return false;
}

export async function signInWithGooglePopup(): Promise<User | null> {
  if (normalizeLocalhostForAuth()) return null;
  const { auth } = ensureFirebase();
  const provider = new GoogleAuthProvider();
  const credential = await signInWithPopup(auth, provider);
  return credential.user;
}

export async function signOutUser(): Promise<void> {
  const { auth } = ensureFirebase();
  await signOut(auth);
}

export function subscribeAuth(callback: (user: User | null) => void): Unsubscribe {
  const { auth } = ensureFirebase();
  return onAuthStateChanged(auth, callback);
}

export function subscribeArchivedAccords(
  ownerId: string,
  onData: (accords: ArchivedAccord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const { db } = ensureFirebase();
  const accordsQuery = query(
    collection(db, "accords"),
    where("ownerId", "==", ownerId),
    orderBy("createdAt", "desc"),
  );

  return onSnapshot(
    accordsQuery,
    (snapshot) => {
      const items: ArchivedAccord[] = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...(doc.data() as Omit<ArchivedAccord, "id">),
      }));
      onData(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, "accords");
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function saveVerifiedAccord(
  accord: Omit<ArchivedAccord, "id" | "ownerId">,
): Promise<string> {
  const { auth, db } = ensureFirebase();
  let user = auth.currentUser;
  if (!user) {
    user = await signInWithGooglePopup();
  }
  if (!user) {
    throw new Error("Sign-in did not complete.");
  }

  const payload: Omit<ArchivedAccord, "id"> = {
    ...accord,
    ownerId: user.uid,
    title: accord.title.slice(0, 140),
    summaryA: accord.summaryA.slice(0, 2000),
    summaryB: accord.summaryB.slice(0, 2000),
    termsJson: accord.termsJson.slice(0, 24000),
  };

  try {
    const docRef = await addDoc(collection(db, "accords"), payload);
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, "accords");
  }
}

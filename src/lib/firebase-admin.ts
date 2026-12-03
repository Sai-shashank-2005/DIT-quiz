import "server-only";
import { initializeApp, getApps, cert, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

function getAdminApp(): App {
  if (getApps().length > 0) {
    return getApps()[0];
  }

  if (process.env.NEXT_PUBLIC_USE_EMULATOR === "true") {
    process.env.FIRESTORE_EMULATOR_HOST ||= "127.0.0.1:8080";
    process.env.FIREBASE_AUTH_EMULATOR_HOST ||= "127.0.0.1:9099";
    return initializeApp({
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "demo-project",
    });
  }

  const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (serviceAccount) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(serviceAccount) as Record<string, unknown>;
    } catch {
      throw new Error(
        "[Firebase Admin] Invalid FIREBASE_SERVICE_ACCOUNT JSON; failing closed.",
      );
    }
    return initializeApp({
      credential: cert(parsed),
    });
  }

  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (projectId) {
    return initializeApp({ projectId });
  }

  throw new Error(
    "[Firebase Admin] Missing Firebase Admin configuration (set NEXT_PUBLIC_USE_EMULATOR=true, FIREBASE_SERVICE_ACCOUNT, or NEXT_PUBLIC_FIREBASE_PROJECT_ID).",
  );
}

const adminApp = getAdminApp();
const adminAuth = getAuth(adminApp);
const adminDb = getFirestore(adminApp);

export { adminApp, adminAuth, adminDb };

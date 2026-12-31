import fs from 'node:fs';
import path from 'node:path';
import { initializeApp, getApps, getApp, cert, type ServiceAccount } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';

let cachedAuth: Auth | null = null;

function loadProjectIdFromFile(): string | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: unknown };
    return typeof parsed.projectId === 'string' && parsed.projectId.trim()
      ? parsed.projectId.trim()
      : null;
  } catch (err) {
    console.error('Failed to read firebase-applet-config.json:', err);
    return null;
  }
}

function loadServiceAccount(): ServiceAccount | null {
  const raw = process.env['FIREBASE_SERVICE_ACCOUNT_JSON'];
  if (!raw || !raw.trim()) return null;
  try {
    return JSON.parse(raw) as ServiceAccount;
  } catch (err) {
    console.error('Invalid FIREBASE_SERVICE_ACCOUNT_JSON environment variable:', err);
    return null;
  }
}

export function getAdminAuth(): Auth {
  if (cachedAuth) return cachedAuth;

  if (getApps().length > 0) {
    cachedAuth = getAuth(getApp());
    return cachedAuth;
  }

  const serviceAccount = loadServiceAccount();
  const envProjectId =
    process.env['FIREBASE_PROJECT_ID']?.trim() ||
    process.env['VITE_FIREBASE_PROJECT_ID']?.trim() ||
    null;
  const projectId = serviceAccount?.projectId || envProjectId || loadProjectIdFromFile();

  if (!projectId && !serviceAccount) {
    throw new Error(
      'Firebase Admin is not configured. Set FIREBASE_PROJECT_ID or FIREBASE_SERVICE_ACCOUNT_JSON, or provide firebase-applet-config.json.',
    );
  }

  const app = serviceAccount
    ? initializeApp({ credential: cert(serviceAccount), projectId: projectId ?? undefined })
    : initializeApp({ projectId: projectId! });

  cachedAuth = getAuth(app);
  return cachedAuth;
}

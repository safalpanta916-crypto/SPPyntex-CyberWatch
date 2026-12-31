import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { getAdminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  userRole?: 'admin' | 'visitor';
}

const DEFAULT_ADMIN_EMAILS = ['safalpanta916@gmail.com'];

export function getAuthorizedAdminEmails(): Set<string> {
  const configured = (process.env['ADMIN_EMAILS'] ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return new Set([...DEFAULT_ADMIN_EMAILS, ...configured]);
}

export async function syncAuthenticatedUser(decoded: DecodedIdToken): Promise<'admin' | 'visitor'> {
  const email = (decoded.email ?? '').toLowerCase();
  const isEnvAdmin = Boolean(email && getAuthorizedAdminEmails().has(email));
  const targetRole: 'admin' | 'visitor' = isEnvAdmin ? 'admin' : 'visitor';

  const existing = await db
    .select({ role: users.role })
    .from(users)
    .where(eq(users.uid, decoded.uid))
    .limit(1);

  const effectiveRole: 'admin' | 'visitor' =
    isEnvAdmin || existing[0]?.role === 'admin' ? 'admin' : targetRole;

  await db
    .insert(users)
    .values({
      uid: decoded.uid,
      email: email || 'unknown',
      displayName: decoded.name ?? null,
      role: effectiveRole,
      lastSeenAt: new Date(),
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: {
        email: email || 'unknown',
        displayName: decoded.name ?? null,
        role: effectiveRole,
        lastSeenAt: new Date(),
      },
    });

  return effectiveRole;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  let adminAuth;
  try {
    adminAuth = getAdminAuth();
  } catch (configErr) {
    console.error('Firebase Admin configuration error:', configErr);
    res.status(503).json({ error: 'Authentication service is temporarily unavailable.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    req.userRole = await syncAuthenticatedUser(decoded);
    next();
  } catch (error) {
    console.error('Token verification failed:', error);
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  await requireAuth(req, res, () => {
    if (req.userRole !== 'admin') {
      res.status(403).json({ error: 'Administrator privileges are required for this action.' });
      return;
    }
    next();
  });
};

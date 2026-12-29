import type { RequestHandler, Response } from 'express';
import type { Role } from '../src/types.ts';
import { readCookie, SESSION_COOKIE, verifySession } from './auth.ts';
import type { Store } from './store.ts';

export interface Identity {
  role: Role;
  id: string;
}

export interface IdentifyOptions {
  // When set, only signed session cookies are trusted and raw X-Role/X-User-Id headers are rejected.
  authSecret?: string;
}

// Creator IDs are made in the browser in demo mode: 32 random letters and digits.
const CREATOR_ID = /^[0-9a-f]{32}$/;

// Works out who is calling.
// - With authSecret set (production auth mode): requires a valid signed session cookie.
// - Without authSecret (local/demo mode): accepts a signed cookie if present, or falls back to demo headers.
export function identify(store: Store, options: IdentifyOptions = {}): RequestHandler {
  return async (req, res, next) => {
    const secret = options.authSecret?.trim();
    if (secret) {
      const token = readCookie(req, SESSION_COOKIE);
      const identity = verifySession(token, secret);
      if (!identity) {
        res.status(401).json({ error: 'Please sign in first.' });
        return;
      }
      if (identity.role === 'editor' && !(await store.getEditor(identity.id))) {
        res.status(401).json({ error: 'Editor account not found.' });
        return;
      }
      res.locals.identity = identity;
      next();
      return;
    }

    const role = req.get('x-role') ?? (req.method === 'GET' && typeof req.query.demoRole === 'string' ? req.query.demoRole : undefined);
    const id = req.get('x-user-id') ?? (req.method === 'GET' && typeof req.query.demoUid === 'string' ? req.query.demoUid : '');

    if (role !== 'creator' && role !== 'editor') {
      res.status(401).json({ error: 'Choose a role first.' });
      return;
    }
    if (role === 'creator' && !CREATOR_ID.test(id)) {
      res.status(401).json({ error: 'A valid creator ID is needed.' });
      return;
    }
    if (role === 'editor' && !(await store.getEditor(id))) {
      res.status(401).json({ error: 'Choose an editor first.' });
      return;
    }

    res.locals.identity = { role, id } satisfies Identity;
    next();
  };
}

export function getIdentity(res: Response): Identity {
  return res.locals.identity as Identity;
}

// Stops the request unless the caller has the given role.
export function only(role: Role): RequestHandler {
  return (_req, res, next) => {
    if (getIdentity(res).role !== role) {
      res.status(403).json({ error: `Only ${role}s can open this.` });
      return;
    }
    next();
  };
}

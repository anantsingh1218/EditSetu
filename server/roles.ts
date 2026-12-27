import type { RequestHandler, Response } from 'express';
import type { Role } from '../src/types.ts';
import type { Store } from './store.ts';

export interface Identity {
  role: Role;
  id: string;
}

// Creator IDs are made in the browser: 32 random letters and digits.
const CREATOR_ID = /^[0-9a-f]{32}$/;

// Works out who is calling. There is no login yet, so this trusts the headers.
export function identify(store: Store): RequestHandler {
  return async (req, res, next) => {
    const role = req.get('x-role');
    const id = req.get('x-user-id') ?? '';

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

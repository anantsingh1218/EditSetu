import type { RequestHandler } from 'express';
import { describeError } from './gemini.ts';
import type { Identity } from './roles.ts';

export type LogSeverity = 'INFO' | 'WARNING' | 'ERROR';

export function formatLog(severity: LogSeverity, message: string, fields: Record<string, unknown> = {}): string {
  return JSON.stringify({
    severity,
    message,
    timestamp: new Date().toISOString(),
    ...fields,
  });
}

export function severityForStatus(status: number): LogSeverity {
  if (status >= 500) return 'ERROR';
  if (status >= 400) return 'WARNING';
  return 'INFO';
}

// Logs one JSON line per API request for Cloud Run / Cloud Logging.
// Never logs request bodies, transcripts, cookies, passwords, or API keys.
export function requestLogger(write: (line: string) => void = console.log): RequestHandler {
  return (req, res, next) => {
    const startedAt = Date.now();
    res.on('finish', () => {
      const identity = res.locals.identity as Identity | undefined;
      write(
        formatLog(severityForStatus(res.statusCode), 'http_request', {
          method: req.method,
          path: req.path,
          status: res.statusCode,
          durationMs: Date.now() - startedAt,
          ...(identity ? { role: identity.role } : {}),
        }),
      );
    });
    next();
  };
}

export function logServerError(context: string, error: unknown, write: (line: string) => void = console.error): void {
  write(formatLog('ERROR', context, { error: describeError(error) }));
}

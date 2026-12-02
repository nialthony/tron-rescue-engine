import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { TronApiError } from '../tron/client.js';

export function notFound(_req: Request, res: Response): void {
  res.status(404).json({ error: 'Not found' });
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
    return;
  }
  if (err instanceof TronApiError) {
    res.status(err.retryable ? 503 : 502).json({
      error: 'TRON data source error',
      message: err.message,
      retryable: err.retryable,
      endpoint: err.endpoint,
    });
    return;
  }
  if (err instanceof Error) {
    const status = /not found|unsupported|invalid|must|could not|failed|exceed|required|only configured|no signature|cannot be submitted|never accepted|explicit confirmation|does not match|missing txID|reviewed proposal/i.test(err.message) ? 400 : 500;
    res.status(status).json({ error: err.message });
    return;
  }
  res.status(500).json({ error: 'Unknown server error' });
}
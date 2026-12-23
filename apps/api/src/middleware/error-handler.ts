import type { ErrorRequestHandler, RequestHandler } from 'express';
import { HttpError } from '../lib/errors';

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({ error: { code: 'route_not_found', message: `No route for ${req.method} ${req.path}` } });
};

export function errorHandler(opts: { exposeInternals: boolean }): ErrorRequestHandler {
  return (err, _req, res, _next) => {
    if (err instanceof HttpError) {
      if (err.status >= 500) console.error('[api]', err.code, err.details ?? err.message);
      const details = err.status >= 500 && !opts.exposeInternals ? undefined : err.details;
      res.status(err.status).json({ error: { code: err.code, message: err.message, details } });
      return;
    }

    // body-parser errors
    if (err && typeof err === 'object' && 'type' in err && err.type === 'entity.parse.failed') {
      res.status(400).json({ error: { code: 'invalid_json', message: 'Request body is not valid JSON.' } });
      return;
    }
    if (err && typeof err === 'object' && 'type' in err && err.type === 'entity.too.large') {
      res.status(413).json({ error: { code: 'payload_too_large', message: 'Request body is too large.' } });
      return;
    }

    console.error('[api] unhandled error', err);
    res.status(500).json({
      error: {
        code: 'internal_error',
        message: 'Something went wrong.',
        details: opts.exposeInternals && err instanceof Error ? err.message : undefined,
      },
    });
  };
}

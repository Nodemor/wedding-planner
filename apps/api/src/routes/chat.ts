import { Router } from 'express';
import { schemas, type ChatEvent } from '@wedding/shared';
import { parse } from '../lib/validate';
import { rateLimit } from '../middleware/rate-limit';
import type { Assistant } from '../services/assistant';

/** The site assistant. Streams one JSON event per line. Nothing is stored; the browser sends the conversation along. */
export function chatRouter(assistant: Assistant): Router {
  const router = Router();
  router.post('/', rateLimit({ max: 25, minutes: 10, message: 'That is a lot of questions at once. Give me a few minutes.' }), async (req, res) => {
    const { messages } = parse(schemas.ChatBody, req.body);
    const gone = new AbortController();
    res.on('close', () => gone.abort());
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-transform');
    const emit = (event: ChatEvent) => void (res.writableEnded || res.write(`${JSON.stringify(event)}\n`));
    try {
      await assistant.answer(messages, emit, gone.signal);
    } catch (err) {
      console.error('[assistant]', err);
      emit({ type: 'error', message: 'Something went wrong on our side. Try again in a moment.' });
    }
    emit({ type: 'done' });
    res.end();
  });
  return router;
}

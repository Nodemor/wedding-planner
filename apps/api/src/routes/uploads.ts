import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import express, { Router } from 'express';
import { HttpError } from '../lib/errors';
import { requireRole } from '../middleware/auth';

const MAX_BYTES = 8 * 1024 * 1024;

/** Goes by the file's own first bytes; the Content-Type header can say anything. */
export function imageExtension(b: Buffer): 'jpg' | 'png' | 'webp' | 'avif' | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (b.toString('latin1', 4, 12) === 'ftypavif') return 'avif';
  return null;
}

/** Portfolio photos, stored on disk. The web app serves them at /media/u/<file>. */
export function uploadsRouter(dir: string): Router {
  const router = Router();
  router.post(
    '/',
    requireRole('vendor', 'agent', 'admin'),
    express.raw({ type: ['image/*', 'application/octet-stream'], limit: MAX_BYTES }),
    async (req, res) => {
      const ext = Buffer.isBuffer(req.body) ? imageExtension(req.body) : null;
      if (!ext) throw new HttpError(400, 'not_an_image', 'Upload a JPG, PNG, WebP or AVIF photo.');
      const name = `${randomUUID()}.${ext}`;
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, name), req.body);
      res.status(201).json({ data: { url: `/media/u/${name}` } });
    },
  );
  return router;
}

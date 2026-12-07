import crypto from 'node:crypto';
import { Router } from 'express';
import { prisma } from '../db/prisma.js';
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { canViewMedia } from '../services/permissions.js';
import { readStoredMedia } from '../services/storage.js';

export const mediaRouter = Router();
mediaRouter.use(requireAuth);

/**
 * CB2.7 Authorized Media Delivery Endpoint
 * - Serves persistent PostgreSQL BYTEA first (never lost on Render restarts)
 * - ETag + Immutable caching (zero redundant DB transfers on repeat views)
 * - HTTP 206 Partial Content Range Streaming for instant seekable audio/video
 */
mediaRouter.get('/:mediaId', async (req: AuthenticatedRequest, res) => {
  const viewerId = req.auth!.user.id;
  const mediaId = req.params.mediaId;

  const allowed = await canViewMedia(viewerId, mediaId);
  if (!allowed) {
    res.status(404).json({ error: 'Media not found.' });
    return;
  }

  const asset = await prisma.mediaAsset.findUnique({ where: { id: mediaId } });
  if (!asset) {
    res.status(404).json({ error: 'Media not found.' });
    return;
  }

  try {
    const bytes = asset.fileData
      ? Buffer.from(asset.fileData)
      : await readStoredMedia(asset.storageKey);

    const etag = `"cb-${crypto.createHash('sha1').update(bytes).digest('hex').slice(0, 16)}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'private, max-age=86400, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');

    if (req.headers['if-none-match'] === etag) {
      res.status(304).end();
      return;
    }

    const range = req.headers.range;
    if (range && (asset.mimeType.startsWith('video/') || asset.mimeType.startsWith('audio/'))) {
      const total = bytes.length;
      const parts = range.replace(/bytes=/, '').split('-');
      const start = Math.max(0, parseInt(parts[0], 10) || 0);
      const end = parts[1] ? Math.min(total - 1, parseInt(parts[1], 10)) : total - 1;
      if (start < total && end >= start) {
        const chunk = bytes.subarray(start, end + 1);
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', String(chunk.length));
        res.setHeader('Content-Type', asset.mimeType);
        res.send(chunk);
        return;
      }
    }

    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Content-Length', String(bytes.length));
    res.send(bytes);
  } catch {
    res.status(404).json({ error: 'Media file unavailable.' });
  }
});

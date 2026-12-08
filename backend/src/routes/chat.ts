import { pySummarizeChat, pyChatWrapped, aiAskAssistant, aiSmartReplies, aiTransformText, aiGenerateCaption, aiGenerateBioOrNote } from '../services/pythonAuth.js';
import { assertSafeText, awardXp, pushNotification } from '../services/moderation.js';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { MediaPurpose } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { env } from '../config/env.js';
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { uploadLimiter } from '../middleware/rateLimits.js';
import { canonicalPair, toPublicUserDTO } from '../utils/security.js';
import { areFriends, getBlockState } from '../services/permissions.js';
import { emitToUser, isUserOnline } from '../realtime/socket.js';
import { processAndStoreAudio, processAndStoreImage, processAndStoreVideo } from '../services/storage.js';

export const chatRouter = Router();
chatRouter.use(requireAuth);

// ===================== 2-STEP CHAT REQUESTS (24h COOLDOWN ON DENY) =====================
chatRouter.get('/requests', async (req: AuthenticatedRequest, res) => {
  const viewerId = req.auth!.user.id;
  const [incoming, outgoing] = await Promise.all([
    prisma.chatRequest.findMany({
      where: { receiverId: viewerId, status: 'PENDING' },
      include: { sender: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.chatRequest.findMany({
      where: { senderId: viewerId, status: { in: ['PENDING', 'DENIED'] } },
      include: { receiver: true },
      orderBy: { updatedAt: 'desc' },
    }),
  ]);

  res.json({
    incoming: incoming.map((r) => ({
      id: r.id,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      user: toPublicUserDTO(r.sender),
    })),
    outgoing: outgoing.map((r) => ({
      id: r.id,
      status: r.status,
      deniedAt: r.deniedAt ? r.deniedAt.toISOString() : null,
      cooldownEndsAt: r.deniedAt ? new Date(r.deniedAt.getTime() + 24 * 60 * 60 * 1000).toISOString() : null,
      createdAt: r.createdAt.toISOString(),
      user: toPublicUserDTO(r.receiver),
    })),
  });
});

chatRouter.post('/requests', async (req: AuthenticatedRequest, res) => {
  const schema = z.object({ targetUserId: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Target user is required.' });
    return;
  }
  const viewerId = req.auth!.user.id;
  const targetId = parsed.data.targetUserId;
  if (viewerId === targetId) {
    res.status(400).json({ error: 'Cannot send a chat request to yourself.' });
    return;
  }
  const block = await getBlockState(viewerId, targetId);
  if (block.anyBlock) {
    res.status(403).json({ error: 'Unable to send chat request to this user.' });
    return;
  }

  const [uA, uB] = canonicalPair(viewerId, targetId);
  const existingConv = await prisma.conversation.findUnique({ where: { userAId_userBId: { userAId: uA, userBId: uB } } });
  if (existingConv) {
    res.json({ ok: true, alreadyAccepted: true, conversationId: existingConv.id });
    return;
  }

  const existing = await prisma.chatRequest.findUnique({
    where: { senderId_receiverId: { senderId: viewerId, receiverId: targetId } },
  });

  if (existing) {
    if (existing.status === 'PENDING') {
      res.status(409).json({ error: 'Chat request already sent and pending.' });
      return;
    }
    if (existing.status === 'DENIED' && existing.deniedAt) {
      const unlockAt = new Date(existing.deniedAt.getTime() + 24 * 60 * 60 * 1000);
      if (unlockAt > new Date()) {
        const hrs = Math.ceil((unlockAt.getTime() - Date.now()) / (60 * 60 * 1000));
        res.status(429).json({
          error: `Your previous chat request was declined. You can send another request in ~${hrs} hour(s).`,
          cooldownEndsAt: unlockAt.toISOString(),
        });
        return;
      }
    }
    const updated = await prisma.chatRequest.update({
      where: { id: existing.id },
      data: { status: 'PENDING', deniedAt: null },
      include: { sender: true },
    });
    emitToUser(targetId, 'chat:request:new', { id: updated.id, user: toPublicUserDTO(updated.sender) });
    res.status(201).json({ ok: true, requestId: updated.id });
    return;
  }

  const created = await prisma.chatRequest.create({
    data: { senderId: viewerId, receiverId: targetId, status: 'PENDING' },
    include: { sender: true },
  });
  emitToUser(targetId, 'chat:request:new', { id: created.id, user: toPublicUserDTO(created.sender) });
  res.status(201).json({ ok: true, requestId: created.id });
});

chatRouter.post('/requests/:id/accept', async (req: AuthenticatedRequest, res) => {
  const viewerId = req.auth!.user.id;
  const cr = await prisma.chatRequest.findUnique({ where: { id: req.params.id } });
  if (!cr || cr.receiverId !== viewerId || cr.status !== 'PENDING') {
    res.status(404).json({ error: 'Pending chat request not found.' });
    return;
  }
  const [userAId, userBId] = canonicalPair(cr.senderId, cr.receiverId);
  const [, conv] = await prisma.$transaction([
    prisma.chatRequest.update({ where: { id: cr.id }, data: { status: 'ACCEPTED', deniedAt: null } }),
    prisma.conversation.upsert({
      where: { userAId_userBId: { userAId, userBId } },
      update: {},
      create: { userAId, userBId },
    }),
  ]);
  emitToUser(cr.senderId, 'chat:request:accepted', { conversationId: conv.id, userId: viewerId });
  res.json({ ok: true, conversationId: conv.id });
});

chatRouter.post('/requests/:id/deny', async (req: AuthenticatedRequest, res) => {
  const viewerId = req.auth!.user.id;
  const cr = await prisma.chatRequest.findUnique({ where: { id: req.params.id } });
  if (!cr || cr.receiverId !== viewerId || cr.status !== 'PENDING') {
    res.status(404).json({ error: 'Pending chat request not found.' });
    return;
  }
  await prisma.chatRequest.update({
    where: { id: cr.id },
    data: { status: 'DENIED', deniedAt: new Date() },
  });
  res.json({ ok: true, message: 'Chat request declined. They cannot request again for 24 hours.' });
});

chatRouter.patch('/conversations/:id/wallpaper', async (req: AuthenticatedRequest, res) => {
  const schema = z.object({ wallpaper: z.string().min(1).max(64) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid wallpaper.' });
    return;
  }
  const conv = await prisma.conversation.findUnique({ where: { id: req.params.id } });
  if (!conv || (conv.userAId !== req.auth!.user.id && conv.userBId !== req.auth!.user.id)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  await prisma.conversation.update({ where: { id: conv.id }, data: { wallpaper: parsed.data.wallpaper } });
  res.json({ ok: true, wallpaper: parsed.data.wallpaper });
});


const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: Math.max(env.maxUploadBytes, 10 * 1024 * 1024), files: 1 },
});

const ALLOWED_REACTION_EMOJIS = new Set(['❤️', '😂', '🔥', '👍', '😮', '😢']);
const ALLOWED_DISAPPEAR_SECONDS = new Set([0, 300, 3600, 86400]);

const messageInclude = {
  replyTo: {
    select: {
      id: true,
      senderId: true,
      content: true,
      mediaKind: true,
      deletedAt: true,
    },
  },
  reactions: {
    select: {
      emoji: true,
      userId: true,
    },
  },
};

function serializeMessage(m: any) {
  const isDeleted = Boolean(m.deletedAt);
  const grouped = new Map<string, string[]>();
  if (!isDeleted && Array.isArray(m.reactions)) {
    for (const r of m.reactions) {
      const list = grouped.get(r.emoji) || [];
      list.push(r.userId);
      grouped.set(r.emoji, list);
    }
  }

  return {
    id: m.id,
    conversationId: m.conversationId,
    senderId: m.senderId,
    clientTempId: m.clientTempId ?? null,
    content: isDeleted ? '' : m.content,
    mediaUrl: !isDeleted && m.mediaId && !(m.isViewOnce && m.viewedAt) ? `/api/media/${m.mediaId}` : null,
    mediaKind: !isDeleted ? m.mediaKind ?? null : null,
    replyTo: m.replyTo
      ? {
          id: m.replyTo.id,
          senderId: m.replyTo.senderId,
          content: m.replyTo.deletedAt
            ? 'Message deleted'
            : m.replyTo.mediaKind === 'IMAGE'
              ? m.replyTo.content || '📷 Photo'
              : m.replyTo.mediaKind === 'AUDIO'
                ? '🎤 Voice note'
                : m.replyTo.content,
        }
      : null,
    reactions: Array.from(grouped.entries()).map(([emoji, userIds]) => ({ emoji, userIds })),
    deliveryState: m.deliveryState,
    isViewOnce: Boolean(m.isViewOnce),
    viewedAt: m.viewedAt ? m.viewedAt.toISOString() : null,
    expiresAt: m.expiresAt ? m.expiresAt.toISOString() : null,
    editedAt: m.editedAt ? m.editedAt.toISOString() : null,
    deletedAt: m.deletedAt ? m.deletedAt.toISOString() : null,
    createdAt: m.createdAt.toISOString(),
  };
}

chatRouter.post('/conversations/with/:friendId', async (req: AuthenticatedRequest, res) => {
  const viewerId = req.auth!.user.id;
  const friendId = req.params.friendId;

  if (viewerId === friendId) {
    res.status(400).json({ error: 'Cannot start a direct conversation with yourself.' });
    return;
  }

  const blockState = await getBlockState(viewerId, friendId);
  if (blockState.anyBlock) {
    res.status(403).json({ error: 'Messaging is unavailable for this account.' });
    return;
  }

  const friend = await prisma.user.findUnique({ where: { id: friendId } });
  if (!friend) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const [userAId, userBId] = canonicalPair(viewerId, friendId);
  const existingConv = await prisma.conversation.findUnique({ where: { userAId_userBId: { userAId, userBId } } });
  if (!existingConv) {
    const acceptedReq = await prisma.chatRequest.findFirst({
      where: {
        status: 'ACCEPTED',
        OR: [
          { senderId: viewerId, receiverId: friendId },
          { senderId: friendId, receiverId: viewerId },
        ],
      },
    });
    if (!acceptedReq) {
      res.status(403).json({ error: 'Send a Chat Request first and wait for them to accept before chatting.' });
      return;
    }
  }
  const conversation = existingConv || await prisma.conversation.create({ data: { userAId, userBId } });

  res.json({
    conversation: {
      id: conversation.id,
      friend: toPublicUserDTO(friend),
      online: friend.hideOnlineStatus ? false : isUserOnline(friend.id),
      disappearAfterSeconds: conversation.disappearAfterSeconds,
      wallpaper: conversation.wallpaper || 'default',
      streakCount: conversation.streakCount ?? 0,
      pinnedMessageId: conversation.pinnedMessageId ?? null,
      hiddenInVault: conversation.userAId === viewerId ? conversation.hiddenByA : conversation.hiddenByB,
      lastMessageAt: conversation.lastMessageAt?.toISOString() ?? null,
    },
  });
});

chatRouter.get('/conversations/:id/messages', async (req: AuthenticatedRequest, res) => {
  const viewerId = req.auth!.user.id;
  const conversation = await prisma.conversation.findUnique({
    where: { id: req.params.id },
    include: { userA: true, userB: true },
  });

  if (!conversation || (conversation.userAId !== viewerId && conversation.userBId !== viewerId)) {
    res.status(403).json({ error: 'You do not have access to this conversation.' });
    return;
  }

  const other = conversation.userAId === viewerId ? conversation.userB : conversation.userA;
  const blockState = await getBlockState(viewerId, other.id);
  if (blockState.anyBlock) {
    res.status(403).json({ error: 'This conversation is unavailable.' });
    return;
  }

  const now = new Date();
  const limit = Math.min(Math.max(Number(req.query.limit || 80), 1), 150);
  const messages = await prisma.message.findMany({
    where: {
      conversationId: conversation.id,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    include: messageInclude,
    orderBy: { createdAt: 'asc' },
    take: limit,
  });

  res.json({
    conversation: {
      id: conversation.id,
      friend: toPublicUserDTO(other),
      online: other.hideOnlineStatus ? false : isUserOnline(other.id),
      disappearAfterSeconds: conversation.disappearAfterSeconds,
      wallpaper: conversation.wallpaper || 'default',
      streakCount: conversation.streakCount ?? 0,
      pinnedMessageId: conversation.pinnedMessageId ?? null,
      hiddenInVault: conversation.userAId === viewerId ? conversation.hiddenByA : conversation.hiddenByB,
    },
    messages: await (async () => {
      const starredRows = await prisma.starredMessage.findMany({
        where: { userId: viewerId, messageId: { in: messages.map((m) => m.id) } },
        select: { messageId: true },
      });
      const starSet = new Set(starredRows.map((s) => s.messageId));
      return messages.map((m) => ({ ...serializeMessage(m), isStarred: starSet.has(m.id) }));
    })(),
  });
});

// Secret Mode: Move conversation into or out of user's PIN-protected Hidden Vault
chatRouter.patch('/conversations/:id/vault', async (req: AuthenticatedRequest, res) => {
  const schema = z.object({ hidden: z.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid vault state.' });
    return;
  }
  try { if ((parsed.data as any).content) assertSafeText((parsed.data as any).content); if ((parsed.data as any).caption) assertSafeText((parsed.data as any).caption); } catch (e) { res.status(400).json({ error: e instanceof Error ? e.message : "Blocked by Safety Filter." }); return; }

  const viewerId = req.auth!.user.id;
  if (parsed.data.hidden && !req.auth!.user.secretPinHash) {
    res.status(400).json({ error: 'Set a Secret Mode PIN in Profile → Settings before hiding chats.' });
    return;
  }

  const conv = await prisma.conversation.findUnique({ where: { id: req.params.id } });
  if (!conv || (conv.userAId !== viewerId && conv.userBId !== viewerId)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  const data = conv.userAId === viewerId ? { hiddenByA: parsed.data.hidden } : { hiddenByB: parsed.data.hidden };
  await prisma.conversation.update({ where: { id: conv.id }, data });
  res.json({ ok: true, hiddenInVault: parsed.data.hidden });
});

// Secret Mode: Configure disappearing messages timer (0 | 300 | 3600 | 86400 seconds)
chatRouter.patch('/conversations/:id/disappear', async (req: AuthenticatedRequest, res) => {
  const schema = z.object({ seconds: z.number().int() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || !ALLOWED_DISAPPEAR_SECONDS.has(parsed.data.seconds)) {
    res.status(400).json({ error: 'Allowed timers: Off (0), 5 min (300), 1 hr (3600), 24 hr (86400).' });
    return;
  }

  const viewerId = req.auth!.user.id;
  const conv = await prisma.conversation.findUnique({ where: { id: req.params.id } });
  if (!conv || (conv.userAId !== viewerId && conv.userBId !== viewerId)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  await prisma.conversation.update({
    where: { id: conv.id },
    data: { disappearAfterSeconds: parsed.data.seconds },
  });

  const otherId = conv.userAId === viewerId ? conv.userBId : conv.userAId;
  emitToUser(otherId, 'conversation:disappear', {
    conversationId: conv.id,
    disappearAfterSeconds: parsed.data.seconds,
  });

  res.json({ ok: true, disappearAfterSeconds: parsed.data.seconds });
});

// Mark incoming messages as READ (respecting user's disableReadReceipts privacy setting)
chatRouter.post('/conversations/:id/read', async (req: AuthenticatedRequest, res) => {
  const viewerId = req.auth!.user.id;
  const conversation = await prisma.conversation.findUnique({ where: { id: req.params.id } });

  if (!conversation || (conversation.userAId !== viewerId && conversation.userBId !== viewerId)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  if (req.auth!.user.disableReadReceipts) {
    res.json({ ok: true, count: 0, suppressedByPrivacy: true });
    return;
  }

  const otherId = conversation.userAId === viewerId ? conversation.userBId : conversation.userAId;
  const updated = await prisma.message.updateMany({
    where: {
      conversationId: conversation.id,
      senderId: otherId,
      deliveryState: { not: 'READ' },
    },
    data: { deliveryState: 'READ' },
  });

  if (updated.count > 0) {
    emitToUser(otherId, 'message:read', {
      conversationId: conversation.id,
      readerId: viewerId,
    });
  }

  res.json({ ok: true, count: updated.count });
});

chatRouter.post('/conversations/:id/messages', async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    content: z.string().trim().min(1, 'Message cannot be empty.').max(2000, 'Message is too long.'),
    clientTempId: z.string().max(64).optional(),
    replyToId: z.string().max(64).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid message.' });
    return;
  }
  try { if ((parsed.data as any).content) assertSafeText((parsed.data as any).content); if ((parsed.data as any).caption) assertSafeText((parsed.data as any).caption); } catch (e) { res.status(400).json({ error: e instanceof Error ? e.message : "Blocked by Safety Filter." }); return; }

  const viewerId = req.auth!.user.id;
  const conversation = await prisma.conversation.findUnique({ where: { id: req.params.id } });

  if (!conversation || (conversation.userAId !== viewerId && conversation.userBId !== viewerId)) {
    res.status(403).json({ error: 'You are not a participant in this conversation.' });
    return;
  }

  const recipientId = conversation.userAId === viewerId ? conversation.userBId : conversation.userAId;
  const blockState = await getBlockState(viewerId, recipientId);
  if (blockState.anyBlock) {
    res.status(403).json({ error: 'Unable to send message to this user.' });
    return;
  }
  if (!(await areFriends(viewerId, recipientId))) {
    res.status(403).json({ error: 'You can only send messages to accepted friends.' });
    return;
  }

  let validReplyId: string | null = null;
  if (parsed.data.replyToId) {
    const target = await prisma.message.findFirst({
      where: { id: parsed.data.replyToId, conversationId: conversation.id },
      select: { id: true },
    });
    if (target) validReplyId = target.id;
  }

  const deliveryState = isUserOnline(recipientId) ? 'DELIVERED' : 'SENT';
  const expiresAt =
    conversation.disappearAfterSeconds > 0
      ? new Date(Date.now() + conversation.disappearAfterSeconds * 1000)
      : null;

  const [message] = await prisma.$transaction([
    prisma.message.create({
      data: {
        conversationId: conversation.id,
        senderId: viewerId,
        clientTempId: parsed.data.clientTempId ?? null,
        content: parsed.data.content,
        replyToId: validReplyId,
        deliveryState,
        expiresAt,
      },
      include: messageInclude,
    }),
    prisma.conversation.update({
      where: { id: conversation.id },
      data: { lastMessageAt: new Date() },
    }),
  ]);

  const dto = serializeMessage(message);
  emitToUser(recipientId, 'message:new', dto);
  emitToUser(viewerId, 'message:new', dto);

  res.status(201).json({ message: dto });
});

chatRouter.post(
  '/conversations/:id/media',
  uploadLimiter,
  upload.single('file'),
  async (req: AuthenticatedRequest, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'Please select a photo or record a voice note.' });
      return;
    }

    const viewerId = req.auth!.user.id;
    const conversation = await prisma.conversation.findUnique({ where: { id: req.params.id } });
    if (!conversation || (conversation.userAId !== viewerId && conversation.userBId !== viewerId)) {
      res.status(403).json({ error: 'You are not a participant in this conversation.' });
      return;
    }

    const recipientId = conversation.userAId === viewerId ? conversation.userBId : conversation.userAId;
    const blockState = await getBlockState(viewerId, recipientId);
    if (blockState.anyBlock || !(await areFriends(viewerId, recipientId))) {
      res.status(403).json({ error: 'Unable to send media to this user.' });
      return;
    }

    const isAudio = req.file.mimetype.startsWith('audio/');
    const isVideo = req.file.mimetype.startsWith('video/');
    const caption = typeof req.body.caption === 'string' ? req.body.caption.trim().slice(0, 500) : '';
    try { assertSafeText(caption); } catch (e) { res.status(400).json({ error: e instanceof Error ? e.message : 'Blocked by Safety Filter.' }); return; }
    const replyToId = typeof req.body.replyToId === 'string' && req.body.replyToId ? req.body.replyToId : null;
    const expiresAt =
      conversation.disappearAfterSeconds > 0
        ? new Date(Date.now() + conversation.disappearAfterSeconds * 1000)
        : null;

    try {
      const stored = isVideo
        ? await processAndStoreVideo({
            buffer: req.file.buffer,
            declaredMimeType: req.file.mimetype,
            originalFilename: req.file.originalname,
            ownerId: viewerId,
          })
        : isAudio
        ? await processAndStoreAudio({
            buffer: req.file.buffer,
            declaredMimeType: req.file.mimetype,
        originalFilename: req.file.originalname,
            ownerId: viewerId,
          })
        : await processAndStoreImage({
            buffer: req.file.buffer,
            declaredMimeType: req.file.mimetype,
        originalFilename: req.file.originalname,
            ownerId: viewerId,
            purpose: MediaPurpose.CHAT_IMAGE,
          });

      const deliveryState = isUserOnline(recipientId) ? 'DELIVERED' : 'SENT';

      const created = await prisma.$transaction(async (tx) => {
        const asset = await tx.mediaAsset.create({
          data: {
            ownerId: viewerId,
            purpose: isVideo ? MediaPurpose.CHAT_VIDEO : isAudio ? MediaPurpose.CHAT_AUDIO : MediaPurpose.CHAT_IMAGE,
            storageKey: stored.storageKey,
            mimeType: stored.mimeType,
            byteSize: stored.byteSize,
            fileData: stored.fileData,
            width: 'width' in stored ? Number(stored.width) : null,
            height: 'height' in stored ? Number(stored.height) : null,
          },
        });

        const msg = await tx.message.create({
          data: {
            conversationId: conversation.id,
            senderId: viewerId,
            content: caption,
            mediaId: asset.id,
            mediaKind: isVideo ? 'VIDEO' : isAudio ? 'AUDIO' : 'IMAGE',
            replyToId,
            deliveryState,
            expiresAt,
          },
          include: messageInclude,
        });

        await tx.conversation.update({
          where: { id: conversation.id },
          data: { lastMessageAt: new Date() },
        });

        return msg;
      });

      const dto = serializeMessage(created);
      emitToUser(recipientId, 'message:new', dto);
      emitToUser(viewerId, 'message:new', dto);

      res.status(201).json({ message: dto });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Media upload failed.' });
    }
  }
);

chatRouter.patch('/messages/:id', async (req: AuthenticatedRequest, res) => {
  const schema = z.object({ content: z.string().trim().min(1).max(2000) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Edited message cannot be empty.' });
    return;
  }
  try { if ((parsed.data as any).content) assertSafeText((parsed.data as any).content); if ((parsed.data as any).caption) assertSafeText((parsed.data as any).caption); } catch (e) { res.status(400).json({ error: e instanceof Error ? e.message : "Blocked by Safety Filter." }); return; }

  const viewerId = req.auth!.user.id;
  const existing = await prisma.message.findUnique({
    where: { id: req.params.id },
    include: { conversation: true },
  });

  if (!existing || existing.deletedAt !== null) {
    res.status(404).json({ error: 'Message not found.' });
    return;
  }
  if (existing.senderId !== viewerId) {
    res.status(403).json({ error: 'You can only edit your own messages.' });
    return;
  }

  const updated = await prisma.message.update({
    where: { id: existing.id },
    data: { content: parsed.data.content, editedAt: new Date() },
    include: messageInclude,
  });

  const dto = serializeMessage(updated);
  const otherId =
    existing.conversation.userAId === viewerId
      ? existing.conversation.userBId
      : existing.conversation.userAId;

  emitToUser(otherId, 'message:updated', dto);
  emitToUser(viewerId, 'message:updated', dto);
  res.json({ message: dto });
});

chatRouter.delete('/messages/:id', async (req: AuthenticatedRequest, res) => {
  const viewerId = req.auth!.user.id;
  const existing = await prisma.message.findUnique({
    where: { id: req.params.id },
    include: { conversation: true },
  });

  if (!existing || existing.deletedAt !== null) {
    res.status(404).json({ error: 'Message not found.' });
    return;
  }
  if (existing.senderId !== viewerId) {
    res.status(403).json({ error: 'You can only delete your own messages.' });
    return;
  }

  const updated = await prisma.message.update({
    where: { id: existing.id },
    data: { deletedAt: new Date(), content: '' },
    include: messageInclude,
  });

  const dto = serializeMessage(updated);
  const otherId =
    existing.conversation.userAId === viewerId
      ? existing.conversation.userBId
      : existing.conversation.userAId;

  emitToUser(otherId, 'message:updated', dto);
  emitToUser(viewerId, 'message:updated', dto);
  res.json({ message: dto });
});

chatRouter.post('/messages/:id/reactions', async (req: AuthenticatedRequest, res) => {
  const schema = z.object({ emoji: z.string().min(1).max(16) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || !ALLOWED_REACTION_EMOJIS.has(parsed.data.emoji)) {
    res.status(400).json({ error: 'Unsupported reaction emoji.' });
    return;
  }

  const viewerId = req.auth!.user.id;
  const existing = await prisma.message.findUnique({
    where: { id: req.params.id },
    include: { conversation: true },
  });

  if (!existing || existing.deletedAt !== null) {
    res.status(404).json({ error: 'Message not found.' });
    return;
  }
  if (existing.conversation.userAId !== viewerId && existing.conversation.userBId !== viewerId) {
    res.status(403).json({ error: 'Only conversation participants can react.' });
    return;
  }

  const current = await prisma.messageReaction.findUnique({
    where: {
      messageId_userId_emoji: {
        messageId: existing.id,
        userId: viewerId,
        emoji: parsed.data.emoji,
      },
    },
  });

  if (current) {
    await prisma.messageReaction.delete({ where: { id: current.id } });
  } else {
    await prisma.messageReaction.create({
      data: { messageId: existing.id, userId: viewerId, emoji: parsed.data.emoji },
    });
  }

  const refreshed = await prisma.message.findUnique({
    where: { id: existing.id },
    include: messageInclude,
  });

  const dto = serializeMessage(refreshed);
  const otherId =
    existing.conversation.userAId === viewerId
      ? existing.conversation.userBId
      : existing.conversation.userAId;

  emitToUser(otherId, 'message:updated', dto);
  emitToUser(viewerId, 'message:updated', dto);
  res.json({ message: dto });
});


async function bumpStreakAndXp(conversationId: string, senderId: string) {
  awardXp(senderId, 5);
  try {
    const conv = await prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { streakCount: true, lastStreakDate: true },
    });
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    let nextStreak = conv?.streakCount || 0;
    if (conv?.lastStreakDate !== today) {
      nextStreak = conv?.lastStreakDate === yesterday ? nextStreak + 1 : 1;
    }
    await prisma.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: new Date(), streakCount: nextStreak, lastStreakDate: today },
    });
  } catch {
    await prisma.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: new Date() } }).catch(() => {});
  }
}

// CB2.3 View-Once Media Open (marks viewedAt permanently)
chatRouter.post('/messages/:messageId/view-once', async (req: AuthenticatedRequest, res) => {
  const viewerId = req.auth!.user.id;
  const msg = await prisma.message.findUnique({
    where: { id: req.params.messageId },
    include: { conversation: true },
  });
  if (!msg || !msg.isViewOnce || (msg.conversation.userAId !== viewerId && msg.conversation.userBId !== viewerId)) {
    res.status(404).json({ error: 'View-once message not found.' });
    return;
  }
  if (msg.viewedAt) {
    res.status(410).json({ error: 'This view-once media has already been opened and expired.' });
    return;
  }
  const mediaUrl = msg.mediaId ? `/api/media/${msg.mediaId}` : null;
  if (msg.senderId !== viewerId) {
    const updated = await prisma.message.update({
      where: { id: msg.id },
      data: { viewedAt: new Date() },
    });
    emitToUser(msg.senderId, 'chat:message:viewed', { conversationId: msg.conversationId, messageId: msg.id, viewedAt: updated.viewedAt?.toISOString() });
    emitToUser(viewerId, 'chat:message:viewed', { conversationId: msg.conversationId, messageId: msg.id, viewedAt: updated.viewedAt?.toISOString() });
  }
  res.json({ ok: true, mediaUrl, mediaKind: msg.mediaKind });
});

// CB2.3 Starred Messages
chatRouter.get('/starred', async (req: AuthenticatedRequest, res) => {
  const viewerId = req.auth!.user.id;
  const rows = await prisma.starredMessage.findMany({
    where: { userId: viewerId },
    include: { message: { include: messageInclude } },
    orderBy: { createdAt: 'desc' },
    take: 60,
  });
  res.json({
    messages: rows
      .filter((r) => r.message && !r.message.deletedAt)
      .map((r) => ({ ...serializeMessage(r.message), isStarred: true })),
  });
});

chatRouter.post('/messages/:messageId/star', async (req: AuthenticatedRequest, res) => {
  const viewerId = req.auth!.user.id;
  const msg = await prisma.message.findUnique({
    where: { id: req.params.messageId },
    include: { conversation: true },
  });
  if (!msg || (msg.conversation.userAId !== viewerId && msg.conversation.userBId !== viewerId)) {
    res.status(404).json({ error: 'Message not found.' });
    return;
  }
  const existing = await prisma.starredMessage.findUnique({
    where: { userId_messageId: { userId: viewerId, messageId: msg.id } },
  });
  if (existing) {
    await prisma.starredMessage.delete({ where: { id: existing.id } });
    res.json({ ok: true, isStarred: false });
  } else {
    await prisma.starredMessage.create({ data: { userId: viewerId, messageId: msg.id } });
    res.json({ ok: true, isStarred: true });
  }
});

// CB2.3 Forward Message to another Conversation
chatRouter.post('/messages/:messageId/forward', async (req: AuthenticatedRequest, res) => {
  const viewerId = req.auth!.user.id;
  const schema = z.object({ targetConversationId: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Select a conversation to forward to.' });
    return;
  }
  const src = await prisma.message.findUnique({
    where: { id: req.params.messageId },
    include: { conversation: true },
  });
  if (!src || src.deletedAt || src.isViewOnce || (src.conversation.userAId !== viewerId && src.conversation.userBId !== viewerId)) {
    res.status(404).json({ error: 'Message cannot be forwarded.' });
    return;
  }
  const target = await prisma.conversation.findUnique({ where: { id: parsed.data.targetConversationId } });
  if (!target || (target.userAId !== viewerId && target.userBId !== viewerId)) {
    res.status(403).json({ error: 'Target conversation unavailable.' });
    return;
  }
  const recipientId = target.userAId === viewerId ? target.userBId : target.userAId;
  const created = await prisma.message.create({
    data: {
      conversationId: target.id,
      senderId: viewerId,
      content: src.content ? `↪️ ${src.content}`.slice(0, 2000) : '↪️ Forwarded message',
    },
    include: messageInclude,
  });
  await bumpStreakAndXp(target.id, viewerId);
  const dto = serializeMessage(created);
  emitToUser(recipientId, 'chat:message:new', { message: dto });
  emitToUser(viewerId, 'chat:message:new', { message: dto });
  res.status(201).json({ ok: true, message: dto });
});

// CB2.3 Scheduled Messages
chatRouter.get('/conversations/:id/scheduled', async (req: AuthenticatedRequest, res) => {
  const viewerId = req.auth!.user.id;
  const items = await prisma.scheduledMessage.findMany({
    where: { conversationId: req.params.id, senderId: viewerId, sentAt: null },
    orderBy: { sendAt: 'asc' },
    take: 20,
  });
  res.json({
    scheduled: items.map((s) => ({
      id: s.id,
      content: s.content,
      sendAt: s.sendAt.toISOString(),
    })),
  });
});

chatRouter.post('/conversations/:id/scheduled', async (req: AuthenticatedRequest, res) => {
  const viewerId = req.auth!.user.id;
  const schema = z.object({
    content: z.string().trim().min(1).max(2000),
    sendAt: z.string().min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a message and valid future date/time.' });
    return;
  }
  try { assertSafeText(parsed.data.content); } catch (e) { res.status(400).json({ error: e instanceof Error ? e.message : 'Blocked by Safety Filter.' }); return; }

  const sendDate = new Date(parsed.data.sendAt);
  if (Number.isNaN(sendDate.getTime()) || sendDate.getTime() < Date.now() + 15000) {
    res.status(400).json({ error: 'Pick a time at least 1 minute in the future.' });
    return;
  }
  const conv = await prisma.conversation.findUnique({ where: { id: req.params.id } });
  if (!conv || (conv.userAId !== viewerId && conv.userBId !== viewerId)) {
    res.status(403).json({ error: 'Conversation unavailable.' });
    return;
  }
  const created = await prisma.scheduledMessage.create({
    data: {
      conversationId: conv.id,
      senderId: viewerId,
      content: parsed.data.content,
      sendAt: sendDate,
    },
  });
  res.status(201).json({
    scheduled: { id: created.id, content: created.content, sendAt: created.sendAt.toISOString() },
  });
});

chatRouter.delete('/scheduled/:id', async (req: AuthenticatedRequest, res) => {
  await prisma.scheduledMessage.deleteMany({ where: { id: req.params.id, senderId: req.auth!.user.id, sentAt: null } });
  res.json({ ok: true });
});

// Lightweight background dispatcher for due Scheduled Messages (runs every 30s)
setInterval(async () => {
  try {
    const due = await prisma.scheduledMessage.findMany({
      where: { sentAt: null, sendAt: { lte: new Date() } },
      include: { conversation: true },
      take: 20,
    });
    for (const item of due) {
      const recipientId = item.conversation.userAId === item.senderId ? item.conversation.userBId : item.conversation.userAId;
      const msg = await prisma.message.create({
        data: {
          conversationId: item.conversationId,
          senderId: item.senderId,
          content: item.content,
        },
        include: messageInclude,
      });
      await prisma.scheduledMessage.update({ where: { id: item.id }, data: { sentAt: new Date() } });
      await bumpStreakAndXp(item.conversationId, item.senderId);
      const dto = serializeMessage(msg);
      emitToUser(recipientId, 'chat:message:new', { message: dto });
      emitToUser(item.senderId, 'chat:message:new', { message: dto });
    }
  } catch {
    // Ignore transient DB errors
  }
}, 30000);


// CB2.6 Pin / Unpin Message in 1:1 Conversation
chatRouter.patch('/conversations/:id/pin', async (req: AuthenticatedRequest, res) => {
  const viewerId = req.auth!.user.id;
  const messageId = typeof req.body?.messageId === 'string' ? req.body.messageId : null;
  const conv = await prisma.conversation.findUnique({ where: { id: req.params.id } });
  if (!conv || (conv.userAId !== viewerId && conv.userBId !== viewerId)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  await prisma.conversation.update({
    where: { id: conv.id },
    data: { pinnedMessageId: messageId },
  });
  const otherId = conv.userAId === viewerId ? conv.userBId : conv.userAId;
  emitToUser(otherId, 'chat:pin:updated', { conversationId: conv.id, pinnedMessageId: messageId });
  res.json({ ok: true, pinnedMessageId: messageId });
});

// CB2.6 Shared Media & Links Gallery for Conversation
chatRouter.get('/conversations/:id/media-gallery', async (req: AuthenticatedRequest, res) => {
  const viewerId = req.auth!.user.id;
  const conv = await prisma.conversation.findUnique({ where: { id: req.params.id } });
  if (!conv || (conv.userAId !== viewerId && conv.userBId !== viewerId)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  const msgs = await prisma.message.findMany({
    where: { conversationId: conv.id, deletedAt: null, isViewOnce: false },
    orderBy: { createdAt: 'desc' },
    take: 120,
    select: { id: true, content: true, mediaId: true, mediaKind: true, createdAt: true },
  });
  const media = msgs
    .filter((m) => m.mediaId && (m.mediaKind === 'IMAGE' || m.mediaKind === 'VIDEO'))
    .map((m) => ({
      id: m.id,
      url: `/api/media/${m.mediaId}`,
      kind: m.mediaKind,
      caption: m.content,
      createdAt: m.createdAt.toISOString(),
    }));
  const links: Array<{ id: string; url: string; createdAt: string }> = [];
  for (const m of msgs) {
    const found = m.content.match(/https?:\/\/[^\s]+/gi);
    if (found) {
      for (const u of found) links.push({ id: `${m.id}-${links.length}`, url: u, createdAt: m.createdAt.toISOString() });
    }
  }
  res.json({ media, links: links.slice(0, 40) });
});


// CB2.7 Python Smart "Catch Up" Summarizer
chatRouter.get('/conversations/:conversationId/summary', async (req: AuthenticatedRequest, res) => {
  const userId = req.auth!.user.id;
  const convId = req.params.conversationId;
  const conv = await prisma.conversation.findUnique({ where: { id: convId } });
  if (!conv || (conv.userAId !== userId && conv.userBId !== userId)) {
    res.status(403).json({ error: 'Not a participant.' });
    return;
  }
  const msgs = await prisma.message.findMany({
    where: { conversationId: convId, deletedAt: null },
    orderBy: { createdAt: 'desc' },
    take: 60,
    include: { sender: { select: { primaryNickname: true } } },
  });
  const ordered = msgs.reverse().map((m) => ({
    sender: m.senderId === userId ? 'You' : m.sender.primaryNickname,
    content: m.content,
  }));
  const summary = await pySummarizeChat(ordered);
  res.json(summary);
});

// CB2.7 Python "Chatterbox Wrapped" Sentiment & Activity Analytics
chatRouter.get('/conversations/:conversationId/wrapped', async (req: AuthenticatedRequest, res) => {
  const userId = req.auth!.user.id;
  const convId = req.params.conversationId;
  const conv = await prisma.conversation.findUnique({ where: { id: convId } });
  if (!conv || (conv.userAId !== userId && conv.userBId !== userId)) {
    res.status(403).json({ error: 'Not a participant.' });
    return;
  }
  const msgs = await prisma.message.findMany({
    where: { conversationId: convId, deletedAt: null },
    orderBy: { createdAt: 'desc' },
    take: 250,
    select: { content: true, createdAt: true },
  });
  const wrapped = await pyChatWrapped(
    msgs.map((m) => ({ content: m.content, createdAt: m.createdAt.toISOString() })),
    'Friend'
  );
  res.json(wrapped);
});


// CB1.2 Gemini AI Endpoints (Server-Side Key Only)
chatRouter.post('/ai/ask', async (req: AuthenticatedRequest, res) => {
  const q = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 600) : '';
  if (!q) {
    res.status(400).json({ error: 'Ask ChatterAI a question.' });
    return;
  }
  const reply = await aiAskAssistant(q);
  res.json({ reply });
});

chatRouter.post('/ai/smart-replies', async (req: AuthenticatedRequest, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 300) : '';
  if (!text) {
    res.json({ suggestions: ['Sounds good! 🔥', 'Haan bilkul! 👍', 'Let me check ✨'] });
    return;
  }
  const suggestions = await aiSmartReplies(text);
  res.json({ suggestions });
});

chatRouter.post('/ai/transform', async (req: AuthenticatedRequest, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 800) : '';
  const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'translate';
  if (!text) {
    res.status(400).json({ error: 'Text is required.' });
    return;
  }
  const result = await aiTransformText(text, mode);
  res.json({ result });
});

chatRouter.post('/ai/caption', async (req: AuthenticatedRequest, res) => {
  const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim().slice(0, 120) : '';
  const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.slice(0, 2_500_000) : undefined;
  const imageMimeType = typeof req.body?.imageMimeType === 'string' ? req.body.imageMimeType : undefined;
  const caption = await aiGenerateCaption(topic, imageBase64, imageMimeType);
  res.json({ caption });
});

chatRouter.post('/ai/bio', async (req: AuthenticatedRequest, res) => {
  const kind = req.body?.kind === 'note' ? 'note' : 'bio';
  const vibe = typeof req.body?.vibe === 'string' ? req.body.vibe.trim().slice(0, 60) : '';
  const result = await aiGenerateBioOrNote(kind, vibe);
  res.json({ result });
});

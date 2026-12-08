import { prisma } from './db/prisma.js';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import crypto from 'node:crypto';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { generalApiLimiter } from './middleware/rateLimits.js';
import { attachSocketServer, getOnlineUserCount } from './realtime/socket.js';
import { requireAuth, type AuthenticatedRequest } from './middleware/auth.js';
import { pyRankSearch } from './services/pythonAuth.js';
import { getCelebrationState, getPlatformAnnouncement, getPlatformFeatureFlags, getWhatsNew } from './services/moderation.js';
import { authRouter } from './routes/auth.js';
import { profileRouter } from './routes/profile.js';
import { friendsRouter } from './routes/friends.js';
import { chatRouter } from './routes/chat.js';
import { groupsRouter } from './routes/groups.js';
import { communitiesRouter } from './routes/communities.js';
import { postsRouter } from './routes/posts.js';
import { storiesRouter } from './routes/stories.js';
import { mediaRouter } from './routes/media.js';
import { developerRouter } from './routes/developer.js';
import { pushRouter, reportsRouter } from './routes/reports.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

if (env.trustProxy) app.set('trust proxy', 1);

app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin: env.appOrigin,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
  })
);
app.use(cookieParser());

// CB2.7 Live Request Telemetry & Error Ring Buffer (consumed by Developer Control)
export const cbTelemetry = {
  startedAt: Date.now(),
  requestCount: 0,
  totalLatencyMs: 0,
  recentErrors: [] as Array<{ time: string; path: string; status: number; msg: string }>,
};

app.use((req, res, next) => {
  const start = Date.now();
  const reqId = crypto.randomBytes(4).toString('hex');
  res.setHeader('X-Request-Id', reqId);
  res.on('finish', () => {
    const dur = Date.now() - start;
    cbTelemetry.requestCount += 1;
    cbTelemetry.totalLatencyMs += dur;
    if (res.statusCode >= 500) {
      cbTelemetry.recentErrors.unshift({
        time: new Date().toISOString(),
        path: req.path,
        status: res.statusCode,
        msg: `HTTP ${res.statusCode} (${dur}ms)`,
      });
      if (cbTelemetry.recentErrors.length > 30) cbTelemetry.recentErrors.pop();
    }
  });
  next();
});

app.use(express.json({ limit: '4mb' }));
app.use('/api', generalApiLimiter);

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'chatterbox-cb2',
    version: '1.3.0',
    timestamp: new Date().toISOString(),
  });
});


// CB1.3 Unified Cross-App Global Search (Users + Communities + Posts ranked by Python Intelligence)
app.get('/api/search', requireAuth, async (req: AuthenticatedRequest, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
  if (q.length < 2) {
    res.json({ users: [], communities: [], posts: [], rankedBy: 'python-intelligence' });
    return;
  }
  const [users, communities, posts] = await Promise.all([
    prisma.user.findMany({
      where: {
        isSuspended: false,
        OR: [
          { usernameDisplay: { contains: q, mode: 'insensitive' } },
          { primaryNickname: { contains: q, mode: 'insensitive' } },
        ],
      },
      select: {
        id: true,
        usernameDisplay: true,
        primaryNickname: true,
        isVerified: true,
        avatarMediaId: true,
        bio: true,
        role: true,
      },
      take: 8,
    }),
    prisma.community.findMany({
      where: {
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
        ],
      },
      select: { id: true, name: true, iconEmoji: true, description: true },
      take: 6,
    }),
    prisma.post.findMany({
      where: {
        deletedAt: null,
        audience: 'PUBLIC',
        caption: { contains: q, mode: 'insensitive' },
      },
      select: {
        id: true,
        caption: true,
        author: { select: { usernameDisplay: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 6,
    }),
  ]);

  const rankItems = [
    ...users.map((u) => ({
      id: u.id,
      kind: 'user',
      text: u.primaryNickname,
      subtext: u.usernameDisplay,
      boost: u.isVerified ? 12 : 0,
    })),
    ...communities.map((c) => ({
      id: c.id,
      kind: 'community',
      text: c.name,
      subtext: c.description || '',
      boost: 6,
    })),
    ...posts.map((p) => ({
      id: p.id,
      kind: 'post',
      text: p.caption.slice(0, 120),
      subtext: p.author.usernameDisplay,
      boost: 3,
    })),
  ];

  const ranked = await pyRankSearch(q, rankItems);
  const rankMap = new Map(ranked.map((r, idx) => [`${r.kind}:${r.id}`, idx]));
  const sortByRank = <T extends { id: string }>(arr: T[], kind: string) =>
    [...arr].sort((a, b) => (rankMap.get(`${kind}:${a.id}`) ?? 999) - (rankMap.get(`${kind}:${b.id}`) ?? 999));

  res.json({
    users: sortByRank(users, 'user').map((u) => ({
      id: u.id,
      username: u.usernameDisplay,
      primaryNickname: u.primaryNickname,
      isVerified: u.isVerified,
      avatarUrl: u.avatarMediaId ? `/api/media/${u.avatarMediaId}` : null,
      role: u.role,
    })),
    communities: sortByRank(communities, 'community'),
    posts: sortByRank(posts, 'post').map((p) => ({
      id: p.id,
      caption: p.caption,
      authorUsername: p.author.usernameDisplay,
    })),
    rankedBy: 'python-intelligence',
  });
});

// CB1.3 Unified 1-Shot Cross-App Sync Bootstrap
app.get('/api/sync/bootstrap', requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.auth!.user.id;
  const [unreadNotifications, pendingRequests] = await Promise.all([
    prisma.notification.count({ where: { userId, isRead: false } }).catch(() => 0),
    prisma.friendRequest.count({ where: { receiverId: userId, status: 'PENDING' } }).catch(() => 0),
  ]);
  res.json({
    version: '1.3.0',
    onlineUsers: getOnlineUserCount(),
    unreadNotifications,
    pendingRequests,
    announcement: getPlatformAnnouncement(),
    featureFlags: getPlatformFeatureFlags(),
    whatsNew: getWhatsNew(),
    ...getCelebrationState(),
  });
});

app.use('/api/auth', authRouter);
app.use('/api/profile', profileRouter);
app.use('/api/friends', friendsRouter);
app.use('/api/chat', chatRouter);
app.use('/api/groups', groupsRouter);
app.use('/api/communities', communitiesRouter);
app.use('/api/posts', postsRouter);
app.use('/api/stories', storiesRouter);
app.use('/api/media', mediaRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/push', pushRouter);
app.use('/api/developer', developerRouter);

if (env.serveFrontend) {
  const frontendDist = path.resolve(__dirname, '../../frontend/dist');
  if (fs.existsSync(frontendDist)) {
    app.get('/sw.js', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(frontendDist, 'sw.js'));
    });
    app.get('/manifest.webmanifest', (_req, res) => {
      res.setHeader('Content-Type', 'application/manifest+json');
      res.sendFile(path.join(frontendDist, 'manifest.webmanifest'));
    });
    app.use(express.static(frontendDist, { index: false, maxAge: '7d' }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io/')) return next();
      res.setHeader('Cache-Control', 'no-cache');
      return res.sendFile(path.join(frontendDist, 'index.html'));
    });
  }
}

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err && typeof err === 'object' && 'code' in err && (err as any).code === 'LIMIT_FILE_SIZE') {
    res.status(413).json({ error: 'Uploaded file is too large (max 10 MB).' });
    return;
  }
  console.error('[Chatterbox CB2.0 Server Error]', err instanceof Error ? err.message : 'Unknown error');
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

const httpServer = http.createServer(app);
attachSocketServer(httpServer);


// Permanent 502 Shield: guarantee all CB2.3 / CB2.5 / CB2.6 columns & tables exist even if an older migration was already marked applied
async function ensureSchemaUpToDate(): Promise<void> {
  const stmts = [
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "xp" INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "allowAnonQa" BOOLEAN NOT NULL DEFAULT true`,
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "dndEnabled" BOOLEAN NOT NULL DEFAULT false`,
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "dndStart" VARCHAR(8) NOT NULL DEFAULT '23:00'`,
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "dndEnd" VARCHAR(8) NOT NULL DEFAULT '07:00'`,
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "checkInStreak" INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "lastCheckInDate" VARCHAR(16) NOT NULL DEFAULT ''`,
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "notifPrefs" TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "noteText" VARCHAR(60) NOT NULL DEFAULT ''`,
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "noteUpdatedAt" TIMESTAMP(3)`,
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "statusExpiresAt" TIMESTAMP(3)`,
    `ALTER TABLE "User" ALTER COLUMN "themeKey" SET DEFAULT 'crystal-glass'`,
    `ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "streakCount" INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "lastStreakDate" VARCHAR(16) NOT NULL DEFAULT ''`,
    `ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "pinnedMessageId" TEXT`,
    `ALTER TABLE "Message" ADD COLUMN IF NOT EXISTS "isViewOnce" BOOLEAN NOT NULL DEFAULT false`,
    `ALTER TABLE "Message" ADD COLUMN IF NOT EXISTS "viewedAt" TIMESTAMP(3)`,
    `ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "extraMediaIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[]`,
    `ALTER TABLE "Community" ADD COLUMN IF NOT EXISTS "countdownTitle" VARCHAR(80) NOT NULL DEFAULT ''`,
    `ALTER TABLE "Community" ADD COLUMN IF NOT EXISTS "countdownTarget" TIMESTAMP(3)`,
    `CREATE TABLE IF NOT EXISTS "Notification" ("id" TEXT NOT NULL, "userId" TEXT NOT NULL, "type" VARCHAR(32) NOT NULL, "title" VARCHAR(120) NOT NULL, "body" VARCHAR(280) NOT NULL DEFAULT '', "actorName" VARCHAR(48) NOT NULL DEFAULT '', "linkTab" VARCHAR(24) NOT NULL DEFAULT 'profile', "isRead" BOOLEAN NOT NULL DEFAULT false, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "Notification_pkey" PRIMARY KEY ("id"))`,
    `CREATE TABLE IF NOT EXISTS "StarredMessage" ("id" TEXT NOT NULL, "userId" TEXT NOT NULL, "messageId" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "StarredMessage_pkey" PRIMARY KEY ("id"))`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "StarredMessage_userId_messageId_key" ON "StarredMessage"("userId", "messageId")`,
    `CREATE TABLE IF NOT EXISTS "ScheduledMessage" ("id" TEXT NOT NULL, "conversationId" TEXT NOT NULL, "senderId" TEXT NOT NULL, "content" VARCHAR(2000) NOT NULL, "sendAt" TIMESTAMP(3) NOT NULL, "sentAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "ScheduledMessage_pkey" PRIMARY KEY ("id"))`,
    `CREATE TABLE IF NOT EXISTS "AnonQuestion" ("id" TEXT NOT NULL, "recipientId" TEXT NOT NULL, "question" VARCHAR(300) NOT NULL, "answer" VARCHAR(500) NOT NULL DEFAULT '', "answeredAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "AnonQuestion_pkey" PRIMARY KEY ("id"))`,
    `CREATE TABLE IF NOT EXISTS "SavedPost" ("id" TEXT NOT NULL, "userId" TEXT NOT NULL, "postId" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "SavedPost_pkey" PRIMARY KEY ("id"))`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "SavedPost_userId_postId_key" ON "SavedPost"("userId", "postId")`,
    `CREATE TABLE IF NOT EXISTS "QuickReply" ("id" TEXT NOT NULL, "userId" TEXT NOT NULL, "label" VARCHAR(32) NOT NULL, "text" VARCHAR(400) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "QuickReply_pkey" PRIMARY KEY ("id"))`,
  ];
  for (const sql of stmts) {
    try { await prisma.$executeRawUnsafe(sql); } catch {}
  }
}

process.on('unhandledRejection', (reason) => {
  console.error('[Chatterbox] Handled async rejection (prevented 502 crash):', reason);
});

ensureSchemaUpToDate().finally(() => {
httpServer.listen(env.port, () => {
  console.log(`[Chatterbox CB1.2] Listening on port ${env.port} (${env.nodeEnv})`);
});
});

// CB2.7 Background Auto-Sweeper (expired stories & disappearing messages every 15m)
setInterval(async () => {
  try {
    const now = new Date();
    await prisma.story.deleteMany({ where: { expiresAt: { lt: now } } });
    await prisma.message.deleteMany({ where: { expiresAt: { not: null, lt: now } } });
  } catch {}
}, 15 * 60 * 1000);

// CB2.7 Graceful Shutdown Handler (zero 502 spikes on Render redeploy)
const gracefulShutdown = (signal: string) => {
  console.log(`[Chatterbox CB1.2] Received ${signal}, draining connections...`);
  httpServer.close(() => {
    prisma.$disconnect().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(0), 6000).unref();
};
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

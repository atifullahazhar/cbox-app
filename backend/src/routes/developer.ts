import { broadcastGlobal } from '../realtime/socket.js';
import { pyDevTelemetryScore, callGemini } from '../services/pythonAuth.js';
import { cbTelemetry } from '../server.js';
import { Router } from 'express';
import { z } from 'zod';
import { BugStatus, PostAudience, UserRole } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { env } from '../config/env.js';
import { type AuthenticatedRequest, requireAuth, requireDeveloper } from '../middleware/auth.js';
import { recordAuditEvent } from '../services/audit.js';
import {
  addCustomBlockedWord,
  addFeedbackItem,
  addReservedUsername,
  dismissFeedbackItem,
  getCustomBlockedWords,
  getFeedbackInbox,
  getPlatformAnnouncement,
  getPlatformConfig,
  getPlatformFeatureFlags,
  getReservedUsernames,
  getSafetyBlocksCount,
  getWhatsNew,
  setWhatsNew,
  triggerCelebration,
  getCelebrationState,
  setMaintenanceEndsAt,
  removeCustomBlockedWord,
  removeReservedUsername,
  setPlatformAnnouncement,
  updatePlatformConfig,
  updatePlatformFeatureFlags,
} from '../services/moderation.js';

export const developerRouter = Router();
developerRouter.use(requireAuth);

// Public-for-authenticated-users runtime state (Announcement + Feature Flags)
developerRouter.get('/public-state', (_req: AuthenticatedRequest, res) => {
  res.json({
    announcement: getPlatformAnnouncement(),
    featureFlags: getPlatformFeatureFlags(),
    whatsNew: getWhatsNew(),
    ...getCelebrationState(),
  });
});

// User Feedback & Bug Report submission (available to all authenticated users -> routed to Developer Control Inbox)
developerRouter.post('/feedback', (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    category: z.string().trim().min(2).max(32).default('Suggestion'),
    message: z.string().trim().min(5).max(600),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Write at least 5 characters for feedback.' });
    return;
  }
  const entry = addFeedbackItem(req.auth!.user.usernameDisplay, parsed.data.category, parsed.data.message);
  res.status(201).json({ ok: true, entry });
});


// CB2.2 User Bug Report submission (normal users report bugs -> visible in Developer Control)
developerRouter.post('/bugs', async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    title: z.string().trim().min(3).max(100),
    section: z.string().trim().min(2).max(32).default('General'),
    severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
    description: z.string().trim().min(5).max(1000),
    deviceInfo: z.string().trim().max(240).default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a bug title (min 3 chars) and description (min 5 chars).' });
    return;
  }
  const bug = await prisma.bugReport.create({
    data: {
      reporterId: req.auth!.user.id,
      title: parsed.data.title,
      section: parsed.data.section,
      severity: parsed.data.severity,
      description: parsed.data.description,
      deviceInfo: parsed.data.deviceInfo,
    },
  });
  res.status(201).json({ ok: true, bug });
});

// All routes below are strictly guarded by server-verified DEVELOPER role
developerRouter.use(requireDeveloper);

developerRouter.get('/status', async (req: AuthenticatedRequest, res) => {
  await recordAuditEvent({
    actorId: req.auth!.user.id,
    action: 'DEVELOPER_CONTROL_VIEWED',
    outcome: 'SUCCESS',
    ipAddress: req.ip,
  });

  const [
    totalUsers,
    activeSessions,
    totalPosts,
    totalEvents,
    totalGroups,
    openReports,
    mediaAgg,
    themeGroups,
    recentPublicPosts,
    recentAuditEvents,
    users,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.session.count({ where: { revokedAt: null, expiresAt: { gt: new Date() } } }),
    prisma.post.count({ where: { deletedAt: null } }),
    prisma.community.count(),
    prisma.group.count(),
    prisma.safetyReport.count({ where: { status: 'OPEN' } }),
    prisma.mediaAsset.aggregate({ _sum: { byteSize: true }, _count: { id: true } }),
    prisma.user.groupBy({ by: ['themeKey'], _count: { id: true } }),
    prisma.post.findMany({
      where: { audience: PostAudience.PUBLIC, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: { author: { select: { usernameDisplay: true, primaryNickname: true } } },
    }),
    prisma.auditEvent.findMany({
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: { id: true, action: true, outcome: true, createdAt: true },
    }),
    prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      take: 60,
      select: {
        id: true,
        usernameDisplay: true,
        primaryNickname: true,
        role: true,
        isPrivateProfile: true,
        isSuspended: true,
        isVerified: true,
        customFlair: true,
        signupDeviceHash: true,
        createdAt: true,
      },
    }),
  ]);

  res.json({
    accessStatus: 'VERIFIED_DEVELOPER',
    account: {
      id: req.auth!.user.id,
      username: req.auth!.user.usernameDisplay,
      role: req.auth!.user.role,
    },
    telemetry: {
      totalUsers,
      activeSessions,
      totalPosts,
      totalEvents,
      totalGroups,
      openReports,
      safetyBlocksCount: getSafetyBlocksCount(),
      mediaCount: mediaAgg._count.id,
      mediaMb: Number(((mediaAgg._sum.byteSize || 0) / (1024 * 1024)).toFixed(2)),
    },
    themeStats: themeGroups.map((t) => ({ themeKey: t.themeKey, count: t._count.id })),
    announcement: getPlatformAnnouncement(),
    customBlockedWords: getCustomBlockedWords(),
    reservedUsernames: getReservedUsernames(),
    featureFlags: getPlatformFeatureFlags(),
    config: getPlatformConfig(),
    feedbackInbox: getFeedbackInbox(),
    publicPosts: recentPublicPosts.map((p) => ({
      id: p.id,
      caption: p.caption,
      authorUsername: p.author.usernameDisplay,
      authorNickname: p.author.primaryNickname,
      createdAt: p.createdAt.toISOString(),
    })),
    users: users.map((u) => ({
      id: u.id,
      username: u.usernameDisplay,
      primaryNickname: u.primaryNickname,
      role: u.role,
      isPrivateProfile: u.isPrivateProfile,
      isSuspended: u.isSuspended,
      isVerified: u.isVerified,
      customFlair: u.customFlair,
      hasDeviceLock: Boolean(u.signupDeviceHash),
      createdAt: u.createdAt.toISOString(),
    })),
    policies: {
      allowBlockingDevelopers: env.allowBlockingDevelopers,
      developerCodeMode: 'SERVER_ENV_8_CHAR_ALPHANUMERIC',
      storageDriver: 'postgresql_bytea_persistent',
    },
    recentAuditEvents: recentAuditEvents.map((e) => ({
      ...e,
      createdAt: e.createdAt.toISOString(),
    })),
  });
});

// 1-Click Database Health & Latency Probe
developerRouter.post('/health-probe', async (_req: AuthenticatedRequest, res) => {
  const start = Date.now();
  await prisma.$queryRaw`SELECT 1`;
  const latencyMs = Date.now() - start;
  res.json({ ok: true, latencyMs, timestamp: new Date().toISOString() });
});

// Orphan Media Garbage Collector (deletes unreferenced MediaAsset rows to save DB/disk space)
developerRouter.post('/cleanup-media', async (req: AuthenticatedRequest, res) => {
  const orphans = await prisma.mediaAsset.findMany({
    where: {
      avatarUsers: { none: {} },
      bannerUsers: { none: {} },
      post: null,
      message: null,
      story: null,
    },
    select: { id: true },
  });
  if (orphans.length > 0) {
    await prisma.mediaAsset.deleteMany({ where: { id: { in: orphans.map((o) => o.id) } } });
  }
  await recordAuditEvent({
    actorId: req.auth!.user.id,
    action: 'DEVELOPER_CLEANUP_ORPHAN_MEDIA',
    outcome: 'SUCCESS',
    ipAddress: req.ip,
    metadata: { removedCount: orphans.length },
  });
  res.json({ ok: true, removedCount: orphans.length });
});

// Instant Public Post Takedown
developerRouter.delete('/public-posts/:id', async (req: AuthenticatedRequest, res) => {
  const post = await prisma.post.findUnique({ where: { id: req.params.id } });
  if (!post || post.audience !== PostAudience.PUBLIC) {
    res.status(404).json({ error: 'Public post not found.' });
    return;
  }
  await prisma.post.update({ where: { id: post.id }, data: { deletedAt: new Date() } });
  await recordAuditEvent({
    actorId: req.auth!.user.id,
    action: 'DEVELOPER_PUBLIC_POST_TAKEDOWN',
    outcome: 'SUCCESS',
    ipAddress: req.ip,
  });
  res.json({ ok: true });
});

// Global System Announcement Banner
developerRouter.post('/announcement', async (req: AuthenticatedRequest, res) => {
  const schema = z.object({ text: z.string().max(240) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Announcement must be under 240 characters.' });
    return;
  }
  const announcement = setPlatformAnnouncement(parsed.data.text);
  res.json({ announcement });
});

// Dynamic Word Filter
developerRouter.post('/word-filter', async (req: AuthenticatedRequest, res) => {
  const schema = z.object({ word: z.string().trim().min(2).max(48) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a word or domain (2–48 chars).' });
    return;
  }
  res.json({ customBlockedWords: addCustomBlockedWord(parsed.data.word) });
});

developerRouter.delete('/word-filter/:word', async (req: AuthenticatedRequest, res) => {
  res.json({ customBlockedWords: removeCustomBlockedWord(decodeURIComponent(req.params.word)) });
});

// Reserved Usernames Registry
developerRouter.post('/reserved-usernames', async (req: AuthenticatedRequest, res) => {
  const schema = z.object({ handle: z.string().trim().min(3).max(24) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid handle (3–24 chars).' });
    return;
  }
  res.json({ reservedUsernames: addReservedUsername(parsed.data.handle) });
});

developerRouter.delete('/reserved-usernames/:handle', async (req: AuthenticatedRequest, res) => {
  res.json({ reservedUsernames: removeReservedUsername(decodeURIComponent(req.params.handle)) });
});

// Live Platform Feature Flags
developerRouter.patch('/feature-flags', async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    eventsEnabled: z.boolean().optional(),
    storiesEnabled: z.boolean().optional(),
    callsEnabled: z.boolean().optional(),
    signupsEnabled: z.boolean().optional(),
    mediaUploadsEnabled: z.boolean().optional(),
    maintenanceMode: z.boolean().optional(),
    publicFeedFreeze: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid feature flag payload.' });
    return;
  }
  res.json({ featureFlags: updatePlatformFeatureFlags(parsed.data) });
});

// Live Platform Config (Default Theme, Max Upload MB, NSFW Sensitivity, Welcome Message)
developerRouter.patch('/config', async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    defaultThemeKey: z.string().max(32).optional(),
    maxUploadMb: z.number().min(1).max(16).optional(),
    nsfwSensitivity: z.enum(['strict', 'balanced', 'relaxed']).optional(),
    welcomeMessage: z.string().max(200).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid config payload.' });
    return;
  }
  res.json({ config: updatePlatformConfig(parsed.data) });
});

// Dismiss Feedback Inbox item
developerRouter.delete('/feedback/:id', (req: AuthenticatedRequest, res) => {
  res.json({ feedbackInbox: dismissFeedbackItem(req.params.id) });
});

// User Controls: Reset Device Lock, Force Logout, Suspend/Unban, Verified Badge, Flair, Dev Role
developerRouter.post('/users/:id/reset-device-lock', async (req: AuthenticatedRequest, res) => {
  await prisma.user.update({ where: { id: req.params.id }, data: { signupDeviceHash: null } });
  res.json({ ok: true });
});

developerRouter.post('/users/:id/force-logout', async (req: AuthenticatedRequest, res) => {
  if (req.params.id === req.auth!.user.id) {
    res.status(400).json({ error: 'Cannot force-logout your own session.' });
    return;
  }
  const result = await prisma.session.updateMany({
    where: { userId: req.params.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  res.json({ ok: true, revokedCount: result.count });
});

developerRouter.post('/users/:id/toggle-suspend', async (req: AuthenticatedRequest, res) => {
  if (req.params.id === req.auth!.user.id) {
    res.status(400).json({ error: 'Cannot suspend your own Developer account.' });
    return;
  }
  const target = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const nextVal = !target.isSuspended;
  await prisma.$transaction([
    prisma.user.update({ where: { id: target.id }, data: { isSuspended: nextVal } }),
    ...(nextVal
      ? [prisma.session.updateMany({ where: { userId: target.id, revokedAt: null }, data: { revokedAt: new Date() } })]
      : []),
  ]);
  await recordAuditEvent({
    actorId: req.auth!.user.id,
    action: nextVal ? 'DEVELOPER_USER_SUSPENDED' : 'DEVELOPER_USER_UNBANNED',
    outcome: 'SUCCESS',
    ipAddress: req.ip,
    metadata: { targetUsername: target.usernameDisplay },
  });
  res.json({ ok: true, isSuspended: nextVal });
});

developerRouter.post('/users/:id/toggle-verified', async (req: AuthenticatedRequest, res) => {
  const target = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const updated = await prisma.user.update({ where: { id: target.id }, data: { isVerified: !target.isVerified } });
  res.json({ ok: true, isVerified: updated.isVerified });
});

developerRouter.post('/users/:id/flair', async (req: AuthenticatedRequest, res) => {
  const schema = z.object({ flair: z.string().trim().max(32) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Flair must be 32 chars or less.' });
    return;
  }
  const updated = await prisma.user.update({ where: { id: req.params.id }, data: { customFlair: parsed.data.flair } });
  res.json({ ok: true, customFlair: updated.customFlair });
});

developerRouter.post('/users/:id/toggle-role', async (req: AuthenticatedRequest, res) => {
  if (req.params.id === req.auth!.user.id) {
    res.status(400).json({ error: 'Cannot change your own Developer role.' });
    return;
  }
  const target = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const nextRole = target.role === UserRole.DEVELOPER ? UserRole.USER : UserRole.DEVELOPER;
  await prisma.user.update({ where: { id: target.id }, data: { role: nextRole } });
  res.json({ ok: true, role: nextRole });
});


// CB2.2 Developer Bug Tracker (view, update status, delete)
developerRouter.get('/bugs', async (_req: AuthenticatedRequest, res) => {
  const bugs = await prisma.bugReport.findMany({
    include: {
      reporter: {
        select: { id: true, usernameDisplay: true, primaryNickname: true, avatarMediaId: true },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  const openCount = bugs.filter((b) => b.status === 'OPEN' || b.status === 'IN_PROGRESS').length;
  res.json({
    openCount,
    bugs: bugs.map((b) => ({
      id: b.id,
      title: b.title,
      section: b.section,
      severity: b.severity,
      description: b.description,
      deviceInfo: b.deviceInfo,
      status: b.status,
      devNote: b.devNote,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString(),
      reporter: {
        id: b.reporter.id,
        username: b.reporter.usernameDisplay,
        primaryNickname: b.reporter.primaryNickname,
      },
    })),
  });
});

developerRouter.patch('/bugs/:id', async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    status: z.nativeEnum(BugStatus).optional(),
    devNote: z.string().trim().max(400).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid bug update payload.' });
    return;
  }
  const updated = await prisma.bugReport.update({
    where: { id: req.params.id },
    data: {
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
      ...(parsed.data.devNote !== undefined ? { devNote: parsed.data.devNote } : {}),
    },
  });
  res.json({ ok: true, bug: updated });
});

developerRouter.delete('/bugs/:id', async (req: AuthenticatedRequest, res) => {
  await prisma.bugReport.deleteMany({ where: { id: req.params.id } });
  res.json({ ok: true });
});

developerRouter.post('/whats-new', (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    version: z.string().trim().min(2).max(16).optional(),
    title: z.string().trim().min(3).max(100),
    highlights: z.array(z.string().trim().min(2).max(160)).min(1).max(8),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a title and at least 1 highlight item.' });
    return;
  }
  const updated = setWhatsNew(parsed.data);
  res.json({ ok: true, whatsNew: updated });
});

developerRouter.post('/celebrate', (_req: AuthenticatedRequest, res) => {
  const nonce = triggerCelebration();
  res.json({ ok: true, celebrationNonce: nonce });
});

developerRouter.post('/maintenance-timer', (req: AuthenticatedRequest, res) => {
  const endsAt = typeof req.body?.endsAt === 'string' ? req.body.endsAt : '';
  const saved = setMaintenanceEndsAt(endsAt);
  res.json({ ok: true, maintenanceEndsAt: saved });
});


// CB2.7 Live Python Health Grade, Node RAM/Latency Telemetry & Config Export
developerRouter.get('/telemetry-live', async (_req: AuthenticatedRequest, res) => {
  const [totalUsers, activeSessions, totalPosts, openReports, mediaAgg] = await Promise.all([
    prisma.user.count(),
    prisma.session.count({ where: { expiresAt: { gt: new Date() } } }),
    prisma.post.count(),
    prisma.safetyReport.count({ where: { status: 'OPEN' } }),
    prisma.mediaAsset.aggregate({ _sum: { byteSize: true } }),
  ]);
  const mediaMb = Math.round(((mediaAgg._sum.byteSize || 0) / (1024 * 1024)) * 100) / 100;
  const avgLatencyMs = cbTelemetry.requestCount > 0 ? Math.round(cbTelemetry.totalLatencyMs / cbTelemetry.requestCount) : 18;
  const memMb = Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10;
  const uptimeMin = Math.max(1, Math.round((Date.now() - cbTelemetry.startedAt) / 60000));
  const pyScore = await pyDevTelemetryScore({
    totalUsers,
    activeSessions,
    totalPosts,
    openReports,
    safetyBlocksCount: 0,
    mediaMb,
    avgLatencyMs,
    recentErrors: cbTelemetry.recentErrors.length,
  });
  res.json({
    ...pyScore,
    memMb,
    uptimeMin,
    avgLatencyMs,
    requestCount: cbTelemetry.requestCount,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    recentErrors: cbTelemetry.recentErrors.slice(0, 10),
  });
});


// ===================== CB1.2 DEVELOPER AI CHAT, AUTO-BUG HUNTER & PRO OPS =====================

async function runLiveBugAudit() {
  const bugs: Array<{
    id: string;
    severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    area: string;
    title: string;
    details: string;
    detectedAt: string;
  }> = [];
  const nowIso = new Date().toISOString();

  // 1. PostgreSQL live probe
  let dbMs = 0;
  try {
    const t0 = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    dbMs = Date.now() - t0;
    if (dbMs > 400) {
      bugs.push({
        id: 'db-slow-latency',
        severity: 'MEDIUM',
        area: 'PostgreSQL',
        title: `Slow DB response (${dbMs}ms)`,
        details: 'Database query exceeded 400ms threshold. Check Render DB load or cold-start.',
        detectedAt: nowIso,
      });
    }
  } catch (err) {
    bugs.push({
      id: 'db-unreachable',
      severity: 'CRITICAL',
      area: 'PostgreSQL',
      title: 'Database connectivity error',
      details: err instanceof Error ? err.message : 'Unable to reach PostgreSQL.',
      detectedAt: nowIso,
    });
  }

  // 2. Python Sidecar probe
  let pythonOk = false;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 1200);
    const r = await fetch(`${env.pythonAuthUrl}/internal/health`, { signal: ctrl.signal });
    clearTimeout(t);
    pythonOk = r.ok;
  } catch {
    pythonOk = false;
  }
  if (!pythonOk) {
    bugs.push({
      id: 'python-sidecar-down',
      severity: 'HIGH',
      area: 'Python Engine',
      title: 'Python Intelligence sidecar not responding on :8001',
      details: 'FastAPI sidecar failed health probe. Node fallbacks are active, check start.sh logs.',
      detectedAt: nowIso,
    });
  }

  // 3. Gemini API Key check
  const geminiOk = Boolean(env.geminiApiKey);
  if (!geminiOk) {
    bugs.push({
      id: 'gemini-key-missing',
      severity: 'MEDIUM',
      area: 'Gemini AI',
      title: 'GEMINI_API_KEY not configured on Render',
      details: 'Add GEMINI_API_KEY in Render Environment Variables to enable live AI replies & captions.',
      detectedAt: nowIso,
    });
  }

  // 4. Render RAM check (512 MB limit)
  const memMb = Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10;
  if (memMb > 390) {
    bugs.push({
      id: 'high-memory',
      severity: 'HIGH',
      area: 'Runtime RAM',
      title: `High RAM usage (${memMb} MB / 512 MB)`,
      details: 'Approaching Render 512MB container limit. Risk of OOM restart.',
      detectedAt: nowIso,
    });
  }

  // 5. Recent Backend HTTP 500 Errors (automatically disappears once no 500s remain!)
  const seenPaths = new Set<string>();
  for (const er of cbTelemetry.recentErrors) {
    if (seenPaths.has(er.path)) continue;
    seenPaths.add(er.path);
    bugs.push({
      id: `http500-${er.path}`,
      severity: 'HIGH',
      area: 'API Route',
      title: `Server 500 error on ${er.path}`,
      details: `${er.msg} at ${er.time}`,
      detectedAt: er.time,
    });
  }

  // 6. Open User-Reported Bugs (automatically removed when marked FIXED or DISMISSED!)
  try {
    const openUserBugs = await prisma.bugReport.findMany({
      where: { status: { in: ['OPEN', 'IN_PROGRESS'] } },
      orderBy: { createdAt: 'desc' },
      take: 15,
      include: { reporter: { select: { usernameDisplay: true } } },
    });
    for (const ub of openUserBugs) {
      bugs.push({
        id: `userbug-${ub.id}`,
        severity: (ub.severity as 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW') || 'MEDIUM',
        area: ub.section || 'User Report',
        title: `${ub.title} (by @${ub.reporter.usernameDisplay})`,
        details: ub.description || 'Reported from user dashboard.',
        detectedAt: ub.createdAt.toISOString(),
      });
    }
  } catch {}

  const avgLatencyMs = cbTelemetry.requestCount > 0 ? Math.round(cbTelemetry.totalLatencyMs / cbTelemetry.requestCount) : 18;
  return {
    scannedAt: nowIso,
    activeBugs: bugs,
    systemSnapshot: {
      version: 'CB1.2',
      dbMs,
      pythonOk,
      geminiOk,
      memMb,
      avgLatencyMs,
      requestCount: cbTelemetry.requestCount,
      uptimeMin: Math.max(1, Math.round((Date.now() - cbTelemetry.startedAt) / 60000)),
    },
  };
}

developerRouter.get('/ai-bug-logs', async (_req: AuthenticatedRequest, res) => {
  const report = await runLiveBugAudit();
  res.json(report);
});

developerRouter.post('/ai-bug-logs/scan', async (_req: AuthenticatedRequest, res) => {
  const report = await runLiveBugAudit();
  let aiDiagnosis = 'All systems healthy — 0 active bugs detected!';
  if (report.activeBugs.length > 0) {
    const summaryInput = report.activeBugs.map((b) => `[${b.severity}] ${b.area}: ${b.title} — ${b.details}`).join('\n');
    const aiOut = await callGemini(
      `You are Chatterbox CB1.2 Auto-Bug Hunter AI. Give a concise 3-line root-cause summary & fix priority for these active bugs:\n${summaryInput}`
    );
    aiDiagnosis = aiOut || `Detected ${report.activeBugs.length} active issue(s). Download the .txt log to inspect and patch.`;
  }
  res.json({ ...report, aiDiagnosis });
});

developerRouter.post('/ai-chat', async (req: AuthenticatedRequest, res) => {
  const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 1000) : '';
  if (!message) {
    res.status(400).json({ error: 'Message is required.' });
    return;
  }
  const [totalUsers, activeSessions, totalPosts, totalGroups, totalComms, openReports, audit] = await Promise.all([
    prisma.user.count(),
    prisma.session.count({ where: { expiresAt: { gt: new Date() } } }),
    prisma.post.count(),
    prisma.group.count(),
    prisma.community.count(),
    prisma.safetyReport.count({ where: { status: 'OPEN' } }),
    runLiveBugAudit(),
  ]);

  const context = JSON.stringify({
    app: 'Chatterbox CB1.2',
    totalUsers,
    activeSessions,
    totalPosts,
    totalGroups,
    totalCommunities: totalComms,
    openSafetyReports: openReports,
    system: audit.systemSnapshot,
    activeBugCount: audit.activeBugs.length,
    activeBugs: audit.activeBugs.map((b) => `${b.severity} ${b.area}: ${b.title}`),
    featureFlags: getPlatformFeatureFlags(),
    config: getPlatformConfig(),
  });

  const reply = await callGemini(
    `You are the built-in Developer AI Co-Pilot inside Chatterbox CB1.2 Developer Control. Answer the developer's question accurately using ONLY the live telemetry JSON below (match their Hinglish/English tone concisely, never invent private DMs):\nLIVE_APP_DATA=${context}\n\nDEVELOPER_QUESTION: ${message}`
  );
  res.json({
    reply: reply || `Live Snapshot: ${totalUsers} users, ${activeSessions} active sessions, ${totalPosts} posts, ${totalComms} hubs, RAM ${audit.systemSnapshot.memMb}MB, ${audit.activeBugs.length} active bugs. (Set GEMINI_API_KEY in Render for full conversational AI!)`,
  });
});

developerRouter.post('/emergency-lockdown', async (req: AuthenticatedRequest, res) => {
  updatePlatformFeatureFlags({
    maintenanceMode: true,
    publicFeedFreeze: true,
    signupsEnabled: false,
  });
  const devs = await prisma.user.findMany({ where: { role: 'DEVELOPER' }, select: { id: true } });
  const devIds = devs.map((d) => d.id);
  const revoked = await prisma.session.deleteMany({
    where: { userId: { notIn: devIds } },
  });
  await recordAuditEvent({
    actorId: req.auth!.user.id,
    action: 'EMERGENCY_LOCKDOWN_ACTIVATED',
    outcome: 'SUCCESS',
    ipAddress: req.ip,
    metadata: { revokedSessions: revoked.count },
  });
  broadcastGlobal('platform:state_updated', { announcement: 'Emergency Maintenance Lockdown active.', featureFlags: getPlatformFeatureFlags() });
  res.json({ ok: true, revokedSessions: revoked.count, featureFlags: getPlatformFeatureFlags() });
});

developerRouter.post('/users/:userId/grant-xp', async (req: AuthenticatedRequest, res) => {
  const bonusXp = Math.min(1000, Math.max(10, Number(req.body?.xp) || 100));
  const flair = typeof req.body?.flair === 'string' ? req.body.flair.trim().slice(0, 24) : undefined;
  const updated = await prisma.user.update({
    where: { id: req.params.userId },
    data: {
      xp: { increment: bonusXp },
      ...(flair !== undefined ? { customFlair: flair } : {}),
    },
    select: { id: true, xp: true, customFlair: true },
  });
  res.json({ ok: true, user: updated });
});

import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Ban,
  Bot,
  Bug,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Cpu,
  Database,
  Download,
  Flag,
  Image,
  Inbox,
  Lock,
  LogOut,
  Megaphone,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  Users,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import type { SafetyReportItem } from '../types';
import { CHATTERBOX_THEMES } from '../lib/themes';
import { apiFetch } from '../lib/api';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton';
import { EmptyState } from '../components/ui/EmptyState';

interface DevControlStatus {
  accessStatus: string;
  account: { id: string; username: string; role: 'USER' | 'DEVELOPER' };
  telemetry: {
    totalUsers: number;
    activeSessions: number;
    totalPosts: number;
    totalEvents: number;
    totalGroups: number;
    openReports: number;
    safetyBlocksCount: number;
    mediaCount: number;
    mediaMb: number;
  };
  themeStats: Array<{ themeKey: string; count: number }>;
  announcement: string;
  customBlockedWords: string[];
  reservedUsernames: string[];
  featureFlags: {
    eventsEnabled: boolean;
    storiesEnabled: boolean;
    callsEnabled: boolean;
    signupsEnabled: boolean;
    mediaUploadsEnabled: boolean;
    maintenanceMode: boolean;
    publicFeedFreeze: boolean;
  };
  config: {
    defaultThemeKey: string;
    maxUploadMb: number;
    nsfwSensitivity: 'strict' | 'balanced' | 'relaxed';
    welcomeMessage: string;
  };
  feedbackInbox: Array<{
    id: string;
    username: string;
    category: string;
    message: string;
    createdAt: string;
  }>;
  publicPosts: Array<{
    id: string;
    caption: string;
    authorUsername: string;
    authorNickname: string;
    createdAt: string;
  }>;
  users: Array<{
    id: string;
    username: string;
    primaryNickname: string;
    role: 'USER' | 'DEVELOPER';
    isPrivateProfile: boolean;
    isSuspended: boolean;
    isVerified: boolean;
    customFlair: string;
    hasDeviceLock: boolean;
    createdAt: string;
  }>;
  recentAuditEvents: Array<{
    id: string;
    action: string;
    outcome: string;
    createdAt: string;
  }>;
}

interface BugReportItem {
  id: string;
  title: string;
  section: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  description: string;
  deviceInfo: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'FIXED' | 'DISMISSED';
  devNote: string;
  createdAt: string;
  reporter: { id: string; username: string; primaryNickname: string };
}

interface AiBugItem {
  id: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  area: string;
  title: string;
  details: string;
  detectedAt: string;
}

interface AiBugLogReport {
  scannedAt: string;
  activeBugs: AiBugItem[];
  aiDiagnosis?: string;
  systemSnapshot: {
    version: string;
    dbMs: number;
    pythonOk: boolean;
    geminiOk: boolean;
    memMb: number;
    avgLatencyMs: number;
    requestCount: number;
    uptimeMin: number;
  };
}

interface LiveTelemetry {
  healthScore: number;
  grade: string;
  engagementPct: number;
  alerts: string[];
  memMb: number;
  uptimeMin: number;
  avgLatencyMs: number;
  requestCount: number;
  geminiConfigured?: boolean;
  recentErrors?: Array<{ time: string; path: string; status: number; msg: string }>;
}

interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  time: string;
}

type DevSection =
  | 'overview'
  | 'diagnostics'
  | 'ai-chat'
  | 'ai-bugs'
  | 'users'
  | 'safety'
  | 'bugs'
  | 'broadcast'
  | 'flags'
  | 'inbox'
  | 'backup';

export const DeveloperSpaceScreen: React.FC = () => {
  const [section, setSection] = useState<DevSection>('overview');
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [menuSearch, setMenuSearch] = useState('');

  const [data, setData] = useState<DevControlStatus | null>(null);
  const [reports, setReports] = useState<SafetyReportItem[]>([]);
  const [bugs, setBugs] = useState<BugReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [announcementInput, setAnnouncementInput] = useState('');
  const [wnVersion, setWnVersion] = useState('CB1.2');
  const [wnTitle, setWnTitle] = useState('Chatterbox CB1.2 — Next-Gen Chat & AI Pack');
  const [wnHighlights, setWnHighlights] = useState(
    'Apple Glass 2.0 Translucent UI & 11 Animated Themes\nDeveloper AI Co-Pilot & Autonomous Bug-Hunter Logs\nReal Web Push Notifications, Hubs & Compact Voice Stage'
  );
  const [newBlockedWord, setNewBlockedWord] = useState('');
  const [newReservedHandle, setNewReservedHandle] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [dbPingMs, setDbPingMs] = useState<number | null>(null);
  const [autoLive, setAutoLive] = useState(false);
  const [liveTelemetry, setLiveTelemetry] = useState<LiveTelemetry | null>(null);
  const [lockdownBusy, setLockdownBusy] = useState(false);

  // Autonomous AI Bug-Hunter State
  const [aiBugReport, setAiBugReport] = useState<AiBugLogReport | null>(null);
  const [scanningBugs, setScanningBugs] = useState(false);

  // Developer AI Chat State
  const [aiMessages, setAiMessages] = useState<AiChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hey Developer! Main Chatterbox CB1.2 ka live AI Co-Pilot hoon. App ke users, sessions, RAM, active bugs, ya feature flags ke baare me kuch bhi pucho — main live server data se turant jawab dunga.',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [aiInput, setAiInput] = useState('');
  const [aiSending, setAiSending] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const importFileRef = useRef<HTMLInputElement | null>(null);

  function flash(msg: string) {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 3500);
  }

  async function fetchAiBugLogs(deep = false) {
    setScanningBugs(true);
    try {
      const res = await apiFetch<AiBugLogReport>(
        deep ? '/api/developer/ai-bug-logs/scan' : '/api/developer/ai-bug-logs',
        deep ? { method: 'POST' } : undefined
      );
      setAiBugReport((prev) => ({
        ...res,
        aiDiagnosis: res.aiDiagnosis || prev?.aiDiagnosis,
      }));
      if (deep) {
        flash(
          res.activeBugs.length === 0
            ? 'AI Deep Scan complete — 0 active bugs!'
            : `AI Deep Scan found ${res.activeBugs.length} active issue(s).`
        );
      }
    } catch {
      if (deep) flash('AI Bug scan failed.');
    } finally {
      setScanningBugs(false);
    }
  }

  async function loadAll() {
    setLoading(true);
    try {
      const [statusRes, repRes, bugRes] = await Promise.all([
        apiFetch<DevControlStatus>('/api/developer/status'),
        apiFetch<{ reports: SafetyReportItem[] }>('/api/reports/queue').catch(() => ({ reports: [] })),
        apiFetch<{ bugs: BugReportItem[] }>('/api/developer/bugs').catch(() => ({ bugs: [] })),
      ]);
      setData(statusRes);
      setAnnouncementInput(statusRes.announcement || '');
      setReports(repRes.reports);
      setBugs(bugRes.bugs);
      apiFetch<LiveTelemetry>('/api/developer/telemetry-live')
        .then((lt) => setLiveTelemetry(lt))
        .catch(() => {});
      fetchAiBugLogs(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Access denied.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  // Optional 5-second live telemetry polling
  useEffect(() => {
    if (!autoLive) return;
    const id = window.setInterval(() => {
      apiFetch<LiveTelemetry>('/api/developer/telemetry-live')
        .then((lt) => setLiveTelemetry(lt))
        .catch(() => {});
    }, 5000);
    return () => window.clearInterval(id);
  }, [autoLive]);

  // Background Autonomous AI Bug Scanner every 60 seconds (fixed bugs disappear automatically)
  useEffect(() => {
    const id = window.setInterval(() => {
      fetchAiBugLogs(false);
    }, 60000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (section === 'ai-chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [aiMessages, section]);

  async function sendAiChat(promptText?: string) {
    const msg = (promptText ?? aiInput).trim();
    if (!msg || aiSending) return;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setAiMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: msg, time: nowTime }]);
    setAiInput('');
    setAiSending(true);
    try {
      const res = await apiFetch<{ reply: string }>('/api/developer/ai-chat', {
        method: 'POST',
        body: JSON.stringify({ message: msg }),
      });
      setAiMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err) {
      setAiMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: err instanceof Error ? `Error: ${err.message}` : 'AI Co-Pilot request failed.',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setAiSending(false);
    }
  }

  function downloadBugsTxt() {
    const snap = aiBugReport?.systemSnapshot;
    const now = new Date();
    const stamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 16);
    const lines: string[] = [
      '====================================================================',
      'CHATTERBOX CB1.2 — AUTONOMOUS AI BUG DIAGNOSTIC LOG',
      '====================================================================',
      `Exported At : ${now.toISOString()}`,
      `Scanned At  : ${aiBugReport?.scannedAt || now.toISOString()}`,
      `App Version : ${snap?.version || 'CB1.2'}`,
      `DB Ping     : ${snap ? (snap.dbMs >= 0 ? `${snap.dbMs}ms` : 'UNREACHABLE') : 'N/A'}`,
      `Python Core : ${snap ? (snap.pythonOk ? 'ONLINE' : 'OFFLINE') : 'N/A'}`,
      `Gemini AI   : ${snap ? (snap.geminiOk ? 'CONNECTED' : 'NOT CONFIGURED') : 'N/A'}`,
      `Memory RSS  : ${snap ? `${snap.memMb} MB / 512 MB` : 'N/A'}`,
      `Avg Latency : ${snap ? `${snap.avgLatencyMs}ms (${snap.requestCount} requests)` : 'N/A'}`,
      `Uptime      : ${snap ? `${snap.uptimeMin} min` : 'N/A'}`,
      '--------------------------------------------------------------------',
      'AI ROOT-CAUSE DIAGNOSIS:',
      aiBugReport?.aiDiagnosis || 'Run "AI Deep Scan" for Gemini root-cause summary.',
      '--------------------------------------------------------------------',
      `ACTIVE BUGS (${aiBugReport?.activeBugs.length ?? 0}):`,
      '',
    ];

    if (!aiBugReport || aiBugReport.activeBugs.length === 0) {
      lines.push('No active bugs detected. All monitored subsystems are healthy.');
    } else {
      aiBugReport.activeBugs.forEach((b, idx) => {
        lines.push(`${idx + 1}. [${b.severity}] (${b.area}) ${b.title}`);
        lines.push(`   ID         : ${b.id}`);
        lines.push(`   Detected   : ${b.detectedAt}`);
        lines.push(`   Details    : ${b.details}`);
        lines.push('');
      });
    }

    if (liveTelemetry?.recentErrors && liveTelemetry.recentErrors.length > 0) {
      lines.push('--------------------------------------------------------------------');
      lines.push(`RECENT HTTP 500 SERVER ERRORS (${liveTelemetry.recentErrors.length}):`);
      liveTelemetry.recentErrors.forEach((er, idx) => {
        lines.push(`${idx + 1}. [${er.time}] ${er.path} -> ${er.msg}`);
      });
    }

    lines.push('====================================================================');
    lines.push('Upload this .txt file to Gemini to inspect and patch active issues.');

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chatterbox-cb1.2-bugs-${stamp}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    flash('Bug log (.txt) downloaded!');
  }

  function exportConfigJson() {
    if (!data) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      version: 'CB1.2',
      featureFlags: data.featureFlags,
      config: data.config,
      announcement: data.announcement,
      customBlockedWords: data.customBlockedWords,
      reservedUsernames: data.reservedUsernames,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chatterbox-config-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    flash('Config JSON exported!');
  }

  async function importConfigJson(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        featureFlags?: Partial<DevControlStatus['featureFlags']>;
        config?: Partial<DevControlStatus['config']>;
        announcement?: string;
      };
      if (parsed.featureFlags) {
        await apiFetch('/api/developer/feature-flags', {
          method: 'PATCH',
          body: JSON.stringify(parsed.featureFlags),
        });
      }
      if (parsed.config) {
        await apiFetch('/api/developer/config', {
          method: 'PATCH',
          body: JSON.stringify(parsed.config),
        });
      }
      if (typeof parsed.announcement === 'string') {
        await apiFetch('/api/developer/announcement', {
          method: 'POST',
          body: JSON.stringify({ text: parsed.announcement }),
        });
      }
      await loadAll();
      flash('Config restored from JSON!');
    } catch {
      flash('Invalid config JSON file.');
    } finally {
      e.target.value = '';
    }
  }

  async function runDbProbe() {
    const res = await apiFetch<{ latencyMs: number }>('/api/developer/health-probe', { method: 'POST' });
    setDbPingMs(res.latencyMs);
    flash(`PostgreSQL healthy (${res.latencyMs}ms ping)`);
  }

  async function runOrphanCleanup() {
    const res = await apiFetch<{ removedCount: number }>('/api/developer/cleanup-media', { method: 'POST' });
    flash(`Removed ${res.removedCount} orphan media records.`);
    loadAll();
  }

  async function saveAnnouncement(text: string) {
    const res = await apiFetch<{ announcement: string }>('/api/developer/announcement', {
      method: 'POST',
      body: JSON.stringify({ text }),
    });
    setAnnouncementInput(res.announcement);
    setData((prev) => (prev ? { ...prev, announcement: res.announcement } : prev));
    flash(res.announcement ? 'Global announcement published!' : 'Announcement cleared.');
  }

  async function triggerConfetti() {
    await apiFetch('/api/developer/celebrate', { method: 'POST' });
    flash('Live Confetti celebration fired for all users!');
  }

  async function publishWhatsNew(e: React.FormEvent) {
    e.preventDefault();
    const highlights = wnHighlights
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    await apiFetch('/api/developer/whats-new', {
      method: 'POST',
      body: JSON.stringify({ version: wnVersion.trim() || 'CB1.2', title: wnTitle.trim(), highlights }),
    });
    flash("What's New modal updated for users!");
  }

  async function triggerEmergencyLockdown() {
    if (!window.confirm('Activate EMERGENCY LOCKDOWN? This enables Maintenance Mode, freezes public feed, disables signups, and logs out all non-developer users.')) {
      return;
    }
    setLockdownBusy(true);
    try {
      const res = await apiFetch<{ revokedSessions: number; featureFlags: DevControlStatus['featureFlags'] }>(
        '/api/developer/emergency-lockdown',
        { method: 'POST' }
      );
      setData((prev) => (prev ? { ...prev, featureFlags: res.featureFlags } : prev));
      flash(`Emergency Lockdown ON — ${res.revokedSessions} non-dev sessions revoked.`);
    } catch {
      flash('Emergency lockdown failed.');
    } finally {
      setLockdownBusy(false);
    }
  }

  async function addWord(e: React.FormEvent) {
    e.preventDefault();
    if (!newBlockedWord.trim()) return;
    const res = await apiFetch<{ customBlockedWords: string[] }>('/api/developer/word-filter', {
      method: 'POST',
      body: JSON.stringify({ word: newBlockedWord.trim() }),
    });
    setNewBlockedWord('');
    setData((prev) => (prev ? { ...prev, customBlockedWords: res.customBlockedWords } : prev));
    flash('Added to live Safety Filter.');
  }

  async function removeWord(word: string) {
    const res = await apiFetch<{ customBlockedWords: string[] }>(
      `/api/developer/word-filter/${encodeURIComponent(word)}`,
      { method: 'DELETE' }
    );
    setData((prev) => (prev ? { ...prev, customBlockedWords: res.customBlockedWords } : prev));
  }

  async function addReserved(e: React.FormEvent) {
    e.preventDefault();
    if (!newReservedHandle.trim()) return;
    const res = await apiFetch<{ reservedUsernames: string[] }>('/api/developer/reserved-usernames', {
      method: 'POST',
      body: JSON.stringify({ handle: newReservedHandle.trim() }),
    });
    setNewReservedHandle('');
    setData((prev) => (prev ? { ...prev, reservedUsernames: res.reservedUsernames } : prev));
    flash('Handle added to Reserved Registry.');
  }

  async function removeReserved(handle: string) {
    const res = await apiFetch<{ reservedUsernames: string[] }>(
      `/api/developer/reserved-usernames/${encodeURIComponent(handle)}`,
      { method: 'DELETE' }
    );
    setData((prev) => (prev ? { ...prev, reservedUsernames: res.reservedUsernames } : prev));
  }

  async function toggleFlag(key: keyof DevControlStatus['featureFlags']) {
    if (!data) return;
    const res = await apiFetch<{ featureFlags: DevControlStatus['featureFlags'] }>('/api/developer/feature-flags', {
      method: 'PATCH',
      body: JSON.stringify({ [key]: !data.featureFlags[key] }),
    });
    setData((prev) => (prev ? { ...prev, featureFlags: res.featureFlags } : prev));
    flash(`Updated ${key}.`);
  }

  async function updateConfig(patch: Partial<DevControlStatus['config']>) {
    const res = await apiFetch<{ config: DevControlStatus['config'] }>('/api/developer/config', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    setData((prev) => (prev ? { ...prev, config: res.config } : prev));
    flash('Platform config saved.');
  }

  async function takedownPublicPost(id: string) {
    await apiFetch(`/api/developer/public-posts/${id}`, { method: 'DELETE' });
    setData((prev) => (prev ? { ...prev, publicPosts: prev.publicPosts.filter((p) => p.id !== id) } : prev));
    flash('Public post removed.');
  }

  async function resetDeviceLock(userId: string) {
    await apiFetch(`/api/developer/users/${userId}/reset-device-lock`, { method: 'POST' });
    setData((prev) =>
      prev ? { ...prev, users: prev.users.map((u) => (u.id === userId ? { ...u, hasDeviceLock: false } : u)) } : prev
    );
    flash('Device lock cleared.');
  }

  async function forceLogoutUser(userId: string) {
    await apiFetch(`/api/developer/users/${userId}/force-logout`, { method: 'POST' });
    flash('All active sessions revoked.');
  }

  async function toggleSuspend(userId: string) {
    const res = await apiFetch<{ isSuspended: boolean }>(`/api/developer/users/${userId}/toggle-suspend`, {
      method: 'POST',
    });
    setData((prev) =>
      prev ? { ...prev, users: prev.users.map((u) => (u.id === userId ? { ...u, isSuspended: res.isSuspended } : u)) } : prev
    );
    flash(res.isSuspended ? 'User suspended & logged out.' : 'User unbanned.');
  }

  async function toggleVerified(userId: string) {
    const res = await apiFetch<{ isVerified: boolean }>(`/api/developer/users/${userId}/toggle-verified`, {
      method: 'POST',
    });
    setData((prev) =>
      prev ? { ...prev, users: prev.users.map((u) => (u.id === userId ? { ...u, isVerified: res.isVerified } : u)) } : prev
    );
    flash(res.isVerified ? 'Verified badge granted!' : 'Verified badge removed.');
  }

  async function toggleUserDevRole(userId: string) {
    const res = await apiFetch<{ role: 'USER' | 'DEVELOPER' }>(`/api/developer/users/${userId}/toggle-role`, {
      method: 'POST',
    });
    setData((prev) =>
      prev ? { ...prev, users: prev.users.map((u) => (u.id === userId ? { ...u, role: res.role } : u)) } : prev
    );
    flash(`Role updated to ${res.role}.`);
  }

  async function grantXpAndFlair(userId: string, currentFlair: string) {
    const flairInput = window.prompt('Optional custom flair badge (leave same or edit):', currentFlair || 'VIP');
    if (flairInput === null) return;
    const res = await apiFetch<{ user: { id: string; xp: number; customFlair: string } }>(
      `/api/developer/users/${userId}/grant-xp`,
      {
        method: 'POST',
        body: JSON.stringify({ xp: 100, flair: flairInput.trim() }),
      }
    );
    setData((prev) =>
      prev
        ? {
            ...prev,
            users: prev.users.map((u) => (u.id === userId ? { ...u, customFlair: res.user.customFlair } : u)),
          }
        : prev
    );
    flash(`Granted +100 XP (Total: ${res.user.xp} XP)!`);
  }

  async function updateReportStatus(id: string, status: 'REVIEWED' | 'DISMISSED') {
    await apiFetch(`/api/reports/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    setReports((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
  }

  async function updateBugStatus(id: string, status: BugReportItem['status']) {
    await apiFetch(`/api/developer/bugs/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    setBugs((prev) => prev.map((b) => (b.id === id ? { ...b, status } : b)));
    flash(`Bug marked as ${status}.`);
    fetchAiBugLogs(false);
  }

  async function deleteBug(id: string) {
    await apiFetch(`/api/developer/bugs/${id}`, { method: 'DELETE' });
    setBugs((prev) => prev.filter((b) => b.id !== id));
    flash('Bug report deleted.');
    fetchAiBugLogs(false);
  }

  async function dismissFeedback(id: string) {
    const res = await apiFetch<{ feedbackInbox: DevControlStatus['feedbackInbox'] }>(`/api/developer/feedback/${id}`, {
      method: 'DELETE',
    });
    setData((prev) => (prev ? { ...prev, feedbackInbox: res.feedbackInbox } : prev));
  }

  if (loading) return <LoadingSkeleton variant="card" rows={4} />;
  if (error || !data) {
    return (
      <EmptyState
        icon={<Lock className="h-6 w-6" />}
        title="Developer Control Restricted"
        description={error || 'Server verification is required to view Developer Control.'}
      />
    );
  }

  const activeAiBugCount = aiBugReport?.activeBugs.length ?? 0;
  const openUserBugCount = bugs.filter((b) => b.status === 'OPEN' || b.status === 'IN_PROGRESS').length;
  const openReportCount = reports.filter((r) => r.status === 'OPEN').length;

  const menuGroups: Array<{
    group: string;
    items: Array<{
      id: DevSection;
      label: string;
      sub: string;
      icon: React.ReactNode;
      badge?: string;
      badgeTone?: 'danger' | 'accent' | 'ok';
    }>;
  }> = [
    {
      group: 'LIVE TELEMETRY',
      items: [
        {
          id: 'overview',
          label: 'Overview & KPIs',
          sub: 'Health score, RAM gauge & 7-day trends',
          icon: <Activity className="h-4 w-4 text-sky-400" />,
          badge: liveTelemetry?.grade || 'A+',
          badgeTone: 'ok',
        },
        {
          id: 'diagnostics',
          label: 'Diagnostics & Errors',
          sub: 'DB ping, orphan cleanup & 500 stream',
          icon: <Cpu className="h-4 w-4 text-indigo-400" />,
        },
      ],
    },
    {
      group: 'AI & AUTO-BUG LOGS',
      items: [
        {
          id: 'ai-chat',
          label: 'Developer AI Chat',
          sub: 'Ask Gemini anything about live app data',
          icon: <Bot className="h-4 w-4 text-violet-400" />,
          badge: 'AI',
          badgeTone: 'accent',
        },
        {
          id: 'ai-bugs',
          label: 'AI Bug Logs (.txt)',
          sub: 'Auto-scans bugs & auto-removes fixed ones',
          icon: <Sparkles className="h-4 w-4 text-amber-400" />,
          badge: String(activeAiBugCount),
          badgeTone: activeAiBugCount > 0 ? 'danger' : 'ok',
        },
      ],
    },
    {
      group: 'USERS & MODERATION',
      items: [
        {
          id: 'users',
          label: 'Users & Roles',
          sub: 'Verify, +100 XP, flair, suspend & logout',
          icon: <Users className="h-4 w-4 text-emerald-400" />,
          badge: String(data.users.length),
          badgeTone: 'accent',
        },
        {
          id: 'safety',
          label: 'Safety & Moderation',
          sub: 'Reports queue, word filter & takedowns',
          icon: <ShieldAlert className="h-4 w-4 text-rose-400" />,
          badge: openReportCount > 0 ? String(openReportCount) : undefined,
          badgeTone: 'danger',
        },
        {
          id: 'bugs',
          label: 'User Bug Reports',
          sub: 'Track user-submitted issues',
          icon: <Bug className="h-4 w-4 text-orange-400" />,
          badge: openUserBugCount > 0 ? String(openUserBugCount) : undefined,
          badgeTone: 'danger',
        },
      ],
    },
    {
      group: 'LIVE OPERATIONS',
      items: [
        {
          id: 'broadcast',
          label: 'Broadcast & Lockdown',
          sub: 'Global banner, confetti & kill-switch',
          icon: <Megaphone className="h-4 w-4 text-pink-400" />,
        },
        {
          id: 'flags',
          label: 'Feature Flags & Config',
          sub: 'Toggle features, theme & upload limits',
          icon: <Sliders className="h-4 w-4 text-cyan-400" />,
        },
      ],
    },
    {
      group: 'INBOX & SYSTEM',
      items: [
        {
          id: 'inbox',
          label: 'Feedback & Audit',
          sub: 'User feedback inbox & security log',
          icon: <Inbox className="h-4 w-4 text-teal-400" />,
          badge: data.feedbackInbox.length > 0 ? String(data.feedbackInbox.length) : undefined,
          badgeTone: 'accent',
        },
        {
          id: 'backup',
          label: 'Config Backup & Restore',
          sub: 'Export or import platform JSON config',
          icon: <Database className="h-4 w-4 text-blue-400" />,
        },
      ],
    },
  ];

  const q = menuSearch.trim().toLowerCase();
  const filteredGroups = menuGroups
    .map((g) => ({
      ...g,
      items: g.items.filter(
        (it) => !q || it.label.toLowerCase().includes(q) || it.sub.toLowerCase().includes(q)
      ),
    }))
    .filter((g) => g.items.length > 0);

  const activeMeta = menuGroups.flatMap((g) => g.items).find((it) => it.id === section);

  const filteredUsers = data.users.filter(
    (u) =>
      !userSearch.trim() ||
      u.username.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.primaryNickname.toLowerCase().includes(userSearch.toLowerCase())
  );

  // Build 7-day activity chart from user signups + public posts + audit events
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString(undefined, { weekday: 'short' });
    const usersCount = data.users.filter((u) => u.createdAt.slice(0, 10) === key).length;
    const postsCount = data.publicPosts.filter((p) => p.createdAt.slice(0, 10) === key).length;
    const auditCount = data.recentAuditEvents.filter((a) => a.createdAt.slice(0, 10) === key).length;
    const score = usersCount * 3 + postsCount * 2 + auditCount;
    return { key, label, score, usersCount, postsCount };
  });
  const maxDayScore = Math.max(1, ...last7Days.map((d) => d.score));

  const memMb = liveTelemetry?.memMb ?? aiBugReport?.systemSnapshot.memMb ?? 95;
  const memPct = Math.min(100, Math.round((memMb / 512) * 100));

  function openSection(id: DevSection) {
    setSection(id);
    setMobileDetailOpen(true);
  }

  return (
    <div className="space-y-4 pb-10">
      {/* Toast Status Banner */}
      {statusMsg && (
        <div className="fixed bottom-20 md:bottom-6 right-4 z-50 flex items-center gap-2 rounded-2xl border border-cbox-accent/40 bg-cbox-surface/90 backdrop-blur-xl px-4 py-2.5 text-xs font-semibold text-cbox-text shadow-2xl">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Main Settings-Style 2-Pane Layout (Desktop) + Vertical Drill-Down (Mobile) */}
      <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] gap-4 items-start">
        {/* LEFT SETTINGS MENU (Always visible on desktop, hidden on mobile when detail panel is open) */}
        <aside className={`${mobileDetailOpen ? 'hidden md:block' : 'block'} space-y-3 md:sticky md:top-4`}>
          <div className="rounded-3xl cb-bento-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-cbox-accent to-cbox-violet flex items-center justify-center text-white shadow-lg shrink-0">
                  <Terminal className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h1 className="text-sm font-bold text-cbox-text truncate">Developer Control</h1>
                    <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-400 border border-emerald-500/30">
                      CB1.2
                    </span>
                  </div>
                  <p className="text-[11px] text-cbox-muted truncate">@{data.account.username} · Verified Dev</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => loadAll()}
                title="Refresh all telemetry"
                className="h-8 w-8 rounded-xl border border-cbox-border/60 bg-cbox-bg/40 flex items-center justify-center text-cbox-muted hover:text-cbox-text transition"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Search Filter */}
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-cbox-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={menuSearch}
                onChange={(e) => setMenuSearch(e.target.value)}
                placeholder="Search developer tools..."
                className="w-full rounded-xl border border-cbox-border/60 bg-cbox-bg/50 pl-8 pr-3 py-2 text-xs text-cbox-text placeholder:text-cbox-muted focus:outline-none focus:border-cbox-accent"
              />
            </div>
          </div>

          {/* Grouped Vertical Menu Rows */}
          <div className="space-y-3">
            {filteredGroups.map((grp) => (
              <div key={grp.group} className="rounded-3xl cb-bento-card p-2 space-y-1">
                <div className="px-3 pt-1.5 pb-1 text-[10px] font-bold tracking-wider uppercase text-cbox-muted">
                  {grp.group}
                </div>
                {grp.items.map((item) => {
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openSection(item.id)}
                      className={`w-full flex items-center justify-between gap-2.5 rounded-2xl px-3 py-2.5 text-left transition ${
                        active
                          ? 'bg-cbox-accent/15 border border-cbox-accent/40 text-cbox-text shadow-sm'
                          : 'border border-transparent hover:bg-cbox-bg/45 text-cbox-text/90'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="h-8 w-8 rounded-xl bg-cbox-bg/60 border border-cbox-border/40 flex items-center justify-center shrink-0">
                          {item.icon}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{item.label}</div>
                          <div className="text-[10px] text-cbox-muted truncate">{item.sub}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {item.badge && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              item.badgeTone === 'danger'
                                ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                                : item.badgeTone === 'ok'
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                : 'bg-cbox-accent/20 text-cbox-accent border border-cbox-accent/30'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                        <ChevronRight className="h-3.5 w-3.5 text-cbox-muted md:hidden" />
                      </div>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </aside>

        {/* RIGHT ACTIVE DETAIL PANEL */}
        <main className={`${mobileDetailOpen ? 'block' : 'hidden md:block'} space-y-4 min-w-0`}>
          {/* Sticky Panel Header (with Mobile Back Button) */}
          <div className="rounded-3xl cb-bento-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileDetailOpen(false)}
                className="md:hidden h-9 w-9 rounded-xl border border-cbox-border/60 bg-cbox-bg/50 flex items-center justify-center text-cbox-text"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-cbox-text truncate">
                  {activeMeta?.label || 'Developer Control'}
                </h2>
                <p className="text-xs text-cbox-muted truncate">
                  {activeMeta?.sub || 'Private 1:1 DMs stay strictly isolated.'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAutoLive((v) => !v)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold border transition flex items-center gap-1.5 ${
                  autoLive
                    ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
                    : 'bg-cbox-bg/40 border-cbox-border/60 text-cbox-muted hover:text-cbox-text'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${autoLive ? 'bg-emerald-400 animate-pulse' : 'bg-cbox-muted'}`} />
                Live 5s
              </button>
              <button
                type="button"
                onClick={() => openSection('ai-bugs')}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold border transition flex items-center gap-1.5 ${
                  activeAiBugCount > 0
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                    : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                }`}
              >
                <Bug className="h-3.5 w-3.5" />
                {activeAiBugCount} Active Bugs
              </button>
            </div>
          </div>

          {/* ================= 1. OVERVIEW & KPIs ================= */}
          {section === 'overview' && (
            <div className="space-y-4">
              {/* System Health + Status Pills + Render RAM Gauge */}
              <div className="rounded-3xl cb-bento-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 flex flex-col items-center justify-center text-white shadow-lg">
                      <span className="text-[8px] font-bold uppercase tracking-wider opacity-80">HEALTH</span>
                      <span className="text-lg font-black leading-none">{liveTelemetry?.grade || 'A+'}</span>
                    </div>
                    <div>
                      <div className="text-sm font-bold text-cbox-text">
                        Python Telemetry Engine · Score {liveTelemetry?.healthScore ?? 100}/100
                      </div>
                      <div className="text-xs text-cbox-muted">
                        Avg Latency: {liveTelemetry?.avgLatencyMs ?? aiBugReport?.systemSnapshot.avgLatencyMs ?? 18}ms ·
                        Uptime: {liveTelemetry?.uptimeMin ?? aiBugReport?.systemSnapshot.uptimeMin ?? 1}m ·
                        Requests: {liveTelemetry?.requestCount ?? 0}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                    <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 px-2.5 py-1">
                      PostgreSQL {aiBugReport?.systemSnapshot.dbMs !== undefined && aiBugReport.systemSnapshot.dbMs >= 0 ? `${aiBugReport.systemSnapshot.dbMs}ms` : 'OK'}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-1 border ${
                        aiBugReport?.systemSnapshot.pythonOk !== false
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                          : 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                      }`}
                    >
                      Python Core {aiBugReport?.systemSnapshot.pythonOk !== false ? 'Online' : 'Offline'}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-1 border ${
                        aiBugReport?.systemSnapshot.geminiOk || liveTelemetry?.geminiConfigured
                          ? 'bg-violet-500/15 border-violet-500/30 text-violet-300'
                          : 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                      }`}
                    >
                      Gemini AI {aiBugReport?.systemSnapshot.geminiOk || liveTelemetry?.geminiConfigured ? 'Connected' : 'No Key'}
                    </span>
                  </div>
                </div>

                {/* Render 512MB RAM Gauge */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-cbox-text">Render Container RAM Usage</span>
                    <span className="font-mono text-cbox-muted">
                      {memMb} MB / 512 MB ({memPct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-cbox-bg/70 overflow-hidden border border-cbox-border/40">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        memPct > 80 ? 'bg-rose-500' : memPct > 60 ? 'bg-amber-400' : 'bg-gradient-to-r from-sky-400 to-indigo-500'
                      }`}
                      style={{ width: `${memPct}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* 8 KPI Tiles */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { label: 'Total Users', value: data.telemetry.totalUsers, icon: <Users className="h-4 w-4 text-sky-400" /> },
                  { label: 'Active Sessions', value: data.telemetry.activeSessions, icon: <Activity className="h-4 w-4 text-emerald-400" /> },
                  { label: 'Posts', value: data.telemetry.totalPosts, icon: <Image className="h-4 w-4 text-violet-400" /> },
                  { label: 'Official Events', value: data.telemetry.totalEvents, icon: <Calendar className="h-4 w-4 text-amber-400" /> },
                  { label: 'Groups', value: data.telemetry.totalGroups, icon: <MessageSquare className="h-4 w-4 text-indigo-400" /> },
                  { label: 'Open Reports', value: data.telemetry.openReports, icon: <Flag className="h-4 w-4 text-rose-400" /> },
                  { label: 'Safety Blocks', value: data.telemetry.safetyBlocksCount, icon: <ShieldCheck className="h-4 w-4 text-orange-400" /> },
                  { label: 'DB Media', value: `${data.telemetry.mediaMb} MB`, sub: `${data.telemetry.mediaCount} files`, icon: <Database className="h-4 w-4 text-cyan-400" /> },
                ].map((k) => (
                  <div key={k.label} className="rounded-2xl cb-bento-card p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-cbox-muted">{k.label}</span>
                      <div className="h-7 w-7 rounded-lg bg-cbox-bg/60 flex items-center justify-center">{k.icon}</div>
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-bold text-cbox-text">{k.value}</span>
                      {k.sub && <span className="text-[11px] text-cbox-muted">({k.sub})</span>}
                    </div>
                  </div>
                ))}
              </div>

              {/* 7-Day Activity Chart + Theme Adoption */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-3xl cb-bento-card p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-cbox-text">7-Day Platform Activity</h3>
                    <span className="text-[11px] text-cbox-muted">Signups · Posts · Audits</span>
                  </div>
                  <div className="flex items-end justify-between gap-2 h-32 pt-2">
                    {last7Days.map((d) => (
                      <div key={d.key} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                        <div className="w-full max-w-[34px] rounded-t-xl bg-gradient-to-t from-cbox-accent to-cbox-violet transition-all"
                          style={{ height: `${Math.max(10, Math.round((d.score / maxDayScore) * 100))}%` }}
                          title={`${d.key}: ${d.usersCount} users, ${d.postsCount} posts`}
                        />
                        <span className="text-[10px] font-medium text-cbox-muted">{d.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-3xl cb-bento-card p-5 space-y-3">
                  <h3 className="text-sm font-bold text-cbox-text">Theme Adoption Analytics</h3>
                  <div className="space-y-2.5">
                    {data.themeStats.slice(0, 6).map((t) => {
                      const pct = Math.round((t.count / Math.max(1, data.telemetry.totalUsers)) * 100);
                      return (
                        <div key={t.themeKey} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-cbox-text">{t.themeKey}</span>
                            <span className="text-cbox-muted">
                              {t.count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-cbox-bg/70 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-cbox-accent to-cbox-violet"
                              style={{ width: `${Math.max(4, pct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= 2. DEVELOPER AI CHAT ================= */}
          {section === 'ai-chat' && (
            <div className="rounded-3xl cb-bento-card p-4 sm:p-5 flex flex-col h-[580px]">
              <div className="flex items-center justify-between pb-3 border-b border-cbox-border/40">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-600 flex items-center justify-center text-white shadow">
                    <Bot className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-cbox-text">Chatterbox Developer AI Co-Pilot</div>
                    <div className="text-[11px] text-cbox-muted">
                      Connected to live telemetry, flags & bug scanner (Private DMs isolated)
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setAiMessages([
                      {
                        id: 'reset',
                        role: 'assistant',
                        text: 'Chat cleared! App ke live stats, bugs ya performance ke baare me pucho.',
                        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                      },
                    ])
                  }
                  className="text-xs text-cbox-muted hover:text-cbox-text px-2.5 py-1 rounded-lg border border-cbox-border/50"
                >
                  Clear
                </button>
              </div>

              {/* Quick Prompt Chips */}
              <div className="flex flex-wrap gap-1.5 py-2.5">
                {[
                  'App health summary do',
                  'Kitne users aur active sessions hain?',
                  'Abhi koi bugs hain kya?',
                  'RAM aur latency ka status batao',
                ].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={aiSending}
                    onClick={() => sendAiChat(chip)}
                    className="rounded-full border border-cbox-accent/35 bg-cbox-accent/10 px-3 py-1 text-[11px] font-medium text-cbox-text hover:bg-cbox-accent/20 transition"
                  >
                    {chip}
                  </button>
                ))}
              </div>

              {/* Message Stream */}
              <div className="flex-1 overflow-y-auto space-y-3 py-2 pr-1">
                {aiMessages.map((m) => (
                  <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                        m.role === 'user'
                          ? 'bg-gradient-to-br from-cbox-accent to-cbox-violet text-white rounded-br-sm'
                          : 'bg-cbox-bg/70 border border-cbox-border/50 text-cbox-text rounded-bl-sm'
                      }`}
                    >
                      <div>{m.text}</div>
                      <div className={`text-[9px] mt-1 text-right ${m.role === 'user' ? 'text-white/75' : 'text-cbox-muted'}`}>
                        {m.time}
                      </div>
                    </div>
                  </div>
                ))}
                {aiSending && (
                  <div className="flex justify-start">
                    <div className="rounded-2xl bg-cbox-bg/70 border border-cbox-border/50 px-3.5 py-2 text-xs text-cbox-muted animate-pulse">
                      Analyzing live app telemetry...
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Composer */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendAiChat();
                }}
                className="pt-3 border-t border-cbox-border/40 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  placeholder="Ask AI anything about Chatterbox live status..."
                  className="flex-1 rounded-2xl border border-cbox-border/60 bg-cbox-bg/60 px-4 py-2.5 text-xs text-cbox-text placeholder:text-cbox-muted focus:outline-none focus:border-cbox-accent"
                />
                <button
                  type="submit"
                  disabled={aiSending || !aiInput.trim()}
                  className="rounded-2xl bg-gradient-to-r from-cbox-accent to-cbox-violet px-4 py-2.5 text-xs font-bold text-white shadow disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send
                </button>
              </form>
            </div>
          )}

          {/* ================= 3. AUTONOMOUS AI BUG LOGS + .TXT DOWNLOAD ================= */}
          {section === 'ai-bugs' && (
            <div className="space-y-4">
              <div className="rounded-3xl cb-bento-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-amber-400" />
                      <h3 className="text-sm font-bold text-cbox-text">Autonomous AI Bug-Hunter</h3>
                      <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                        Auto-Scan 60s
                      </span>
                    </div>
                    <p className="text-xs text-cbox-muted mt-1">
                      Background AI continuously checks DB, Python core, Gemini AI, RAM, HTTP 500s & user bugs. Fixed issues disappear automatically.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={scanningBugs}
                      onClick={() => fetchAiBugLogs(true)}
                      className="rounded-xl bg-gradient-to-r from-cbox-accent to-cbox-violet px-3.5 py-2 text-xs font-bold text-white shadow flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${scanningBugs ? 'animate-spin' : ''}`} />
                      {scanningBugs ? 'Scanning...' : 'Run AI Deep Scan'}
                    </button>
                    <button
                      type="button"
                      onClick={downloadBugsTxt}
                      className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3.5 py-2 text-xs font-bold text-emerald-400 flex items-center gap-1.5 transition"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download Bugs (.txt)
                    </button>
                  </div>
                </div>

                {/* AI Root Cause Diagnosis Box */}
                {aiBugReport?.aiDiagnosis && (
                  <div className="rounded-2xl border border-violet-500/35 bg-violet-500/10 p-3.5 text-xs text-cbox-text whitespace-pre-wrap">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-violet-300 mb-1 flex items-center gap-1">
                      <Bot className="h-3.5 w-3.5" /> Gemini Root-Cause Diagnosis
                    </div>
                    {aiBugReport.aiDiagnosis}
                  </div>
                )}

                {/* Active Bugs List */}
                {activeAiBugCount === 0 ? (
                  <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center space-y-1.5">
                    <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto" />
                    <div className="text-sm font-bold text-emerald-400">All Systems Healthy — 0 Active Bugs</div>
                    <div className="text-xs text-cbox-muted">
                      Last scanned: {aiBugReport?.scannedAt ? new Date(aiBugReport.scannedAt).toLocaleTimeString() : 'Just now'}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {aiBugReport?.activeBugs.map((b) => (
                      <div
                        key={b.id}
                        className="rounded-2xl border border-cbox-border/60 bg-cbox-bg/50 p-3.5 flex flex-col gap-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                b.severity === 'CRITICAL'
                                  ? 'bg-rose-600/25 text-rose-400 border border-rose-500/40'
                                  : b.severity === 'HIGH'
                                  ? 'bg-orange-500/20 text-orange-400 border border-orange-500/40'
                                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              }`}
                            >
                              {b.severity}
                            </span>
                            <span className="text-[11px] font-semibold text-cbox-accent">{b.area}</span>
                          </div>
                          <span className="text-[10px] text-cbox-muted font-mono">
                            {new Date(b.detectedAt).toLocaleString()}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-cbox-text">{b.title}</div>
                        <div className="text-[11px] text-cbox-muted">{b.details}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= 4. DIAGNOSTICS & ERRORS ================= */}
          {section === 'diagnostics' && (
            <div className="space-y-4">
              <div className="rounded-3xl cb-bento-card p-5 space-y-3">
                <h3 className="text-sm font-bold text-cbox-text">Database & Storage Maintenance</h3>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={runDbProbe}
                    className="rounded-xl bg-cbox-accent px-4 py-2 text-xs font-bold text-white shadow"
                  >
                    Ping PostgreSQL {dbPingMs !== null ? `(${dbPingMs}ms)` : ''}
                  </button>
                  <button
                    type="button"
                    onClick={runOrphanCleanup}
                    className="rounded-xl border border-cbox-border/70 bg-cbox-bg/50 px-4 py-2 text-xs font-semibold text-cbox-text hover:bg-cbox-bg"
                  >
                    Clean Orphan Media
                  </button>
                </div>
              </div>

              <div className="rounded-3xl cb-bento-card p-5 space-y-3">
                <h3 className="text-sm font-bold text-cbox-text">Recent HTTP 500 Error Ring Buffer</h3>
                {!liveTelemetry?.recentErrors || liveTelemetry.recentErrors.length === 0 ? (
                  <p className="text-xs text-emerald-400">Zero server 500 errors recorded since last boot.</p>
                ) : (
                  <div className="space-y-2">
                    {liveTelemetry.recentErrors.map((er, i) => (
                      <div key={`${er.time}-${i}`} className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs font-mono">
                        <div className="text-rose-300 font-bold">{er.path} — {er.msg}</div>
                        <div className="text-[10px] text-cbox-muted">{er.time}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= 5. USERS & ROLES ================= */}
          {section === 'users' && (
            <div className="rounded-3xl cb-bento-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-cbox-text">User Directory ({filteredUsers.length})</h3>
                <div className="relative w-full sm:w-64">
                  <Search className="h-3.5 w-3.5 text-cbox-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Filter by @username or name..."
                    className="w-full rounded-xl border border-cbox-border/60 bg-cbox-bg/50 pl-8 pr-3 py-1.5 text-xs text-cbox-text"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                {filteredUsers.map((u) => (
                  <div
                    key={u.id}
                    className="rounded-2xl border border-cbox-border/50 bg-cbox-bg/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-cbox-text">{u.primaryNickname}</span>
                        <span className="text-[11px] text-cbox-muted">@{u.username}</span>
                        {u.isVerified && <BadgeCheck className="h-3.5 w-3.5 text-sky-400" />}
                        {u.role === 'DEVELOPER' && (
                          <span className="rounded-full bg-violet-500/20 text-violet-300 px-2 py-0.5 text-[9px] font-bold">
                            DEV
                          </span>
                        )}
                        {u.customFlair && (
                          <span className="rounded-full bg-amber-500/20 text-amber-300 px-2 py-0.5 text-[9px] font-bold">
                            {u.customFlair}
                          </span>
                        )}
                        {u.isSuspended && (
                          <span className="rounded-full bg-rose-500/20 text-rose-400 px-2 py-0.5 text-[9px] font-bold">
                            SUSPENDED
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-cbox-muted mt-0.5">
                        Joined {new Date(u.createdAt).toLocaleDateString()} {u.hasDeviceLock ? '· Device Lock ON' : ''}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => grantXpAndFlair(u.id, u.customFlair)}
                        className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[10px] font-bold text-amber-300"
                      >
                        +100 XP / Flair
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleVerified(u.id)}
                        className="rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-[10px] font-semibold text-sky-300"
                      >
                        {u.isVerified ? 'Unverify' : 'Verify'}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleUserDevRole(u.id)}
                        className="rounded-lg border border-violet-500/40 bg-violet-500/10 px-2.5 py-1 text-[10px] font-semibold text-violet-300"
                      >
                        {u.role === 'DEVELOPER' ? 'Demote' : 'Make Dev'}
                      </button>
                      {u.hasDeviceLock && (
                        <button
                          type="button"
                          onClick={() => resetDeviceLock(u.id)}
                          className="rounded-lg border border-cbox-border/60 px-2.5 py-1 text-[10px] font-semibold text-cbox-text"
                        >
                          Clear Lock
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => forceLogoutUser(u.id)}
                        title="Force Logout"
                        className="rounded-lg border border-cbox-border/60 p-1.5 text-cbox-muted hover:text-cbox-text"
                      >
                        <LogOut className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSuspend(u.id)}
                        title={u.isSuspended ? 'Unban' : 'Suspend'}
                        className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-1.5 text-rose-400"
                      >
                        <Ban className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ================= 6. SAFETY & MODERATION ================= */}
          {section === 'safety' && (
            <div className="space-y-4">
              {/* Reports Queue */}
              <div className="rounded-3xl cb-bento-card p-5 space-y-3">
                <h3 className="text-sm font-bold text-cbox-text">Safety Reports Queue ({reports.length})</h3>
                {reports.length === 0 ? (
                  <p className="text-xs text-cbox-muted">No safety reports right now.</p>
                ) : (
                  <div className="space-y-2">
                    {reports.map((r) => (
                      <div key={r.id} className="rounded-2xl border border-cbox-border/50 bg-cbox-bg/40 p-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs">
                          <div className="font-bold text-cbox-text">{r.reason} · <span className="text-cbox-accent">{r.status}</span></div>
                          <div className="text-[11px] text-cbox-muted">{r.details || 'No extra details'}</div>
                        </div>
                        {r.status === 'OPEN' && (
                          <div className="flex gap-1.5">
                            <button type="button" onClick={() => updateReportStatus(r.id, 'REVIEWED')} className="rounded-lg bg-emerald-500/20 text-emerald-400 px-2.5 py-1 text-[10px] font-bold">
                              Mark Reviewed
                            </button>
                            <button type="button" onClick={() => updateReportStatus(r.id, 'DISMISSED')} className="rounded-lg bg-cbox-bg/70 text-cbox-muted px-2.5 py-1 text-[10px] font-bold">
                              Dismiss
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Word Filter & Reserved Handles */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-3xl cb-bento-card p-5 space-y-3">
                  <h3 className="text-sm font-bold text-cbox-text">Custom Blocked Words</h3>
                  <form onSubmit={addWord} className="flex gap-2">
                    <input
                      type="text"
                      value={newBlockedWord}
                      onChange={(e) => setNewBlockedWord(e.target.value)}
                      placeholder="Add blocked word..."
                      className="flex-1 rounded-xl border border-cbox-border/60 bg-cbox-bg/50 px-3 py-1.5 text-xs text-cbox-text"
                    />
                    <button type="submit" className="rounded-xl bg-cbox-accent px-3 py-1.5 text-xs font-bold text-white flex items-center gap-1">
                      <Plus className="h-3.5 w-3.5" /> Add
                    </button>
                  </form>
                  <div className="flex flex-wrap gap-1.5">
                    {data.customBlockedWords.map((w) => (
                      <span key={w} className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 border border-rose-500/30 px-2.5 py-1 text-[11px] text-rose-300">
                        {w}
                        <button type="button" onClick={() => removeWord(w)}>
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="rounded-3xl cb-bento-card p-5 space-y-3">
                  <h3 className="text-sm font-bold text-cbox-text">Reserved Usernames</h3>
                  <form onSubmit={addReserved} className="flex gap-2">
                    <input
                      type="text"
                      value={newReservedHandle}
                      onChange={(e) => setNewReservedHandle(e.target.value)}
                      placeholder="Reserve handle..."
                      className="flex-1 rounded-xl border border-cbox-border/60 bg-cbox-bg/50 px-3 py-1.5 text-xs text-cbox-text"
                    />
                    <button type="submit" className="rounded-xl bg-cbox-accent px-3 py-1.5 text-xs font-bold text-white flex items-center gap-1">
                      <Plus className="h-3.5 w-3.5" /> Add
                    </button>
                  </form>
                  <div className="flex flex-wrap gap-1.5">
                    {data.reservedUsernames.map((h) => (
                      <span key={h} className="inline-flex items-center gap-1 rounded-full bg-cbox-bg/60 border border-cbox-border/60 px-2.5 py-1 text-[11px] text-cbox-text">
                        @{h}
                        <button type="button" onClick={() => removeReserved(h)}>
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Public Posts Quick Moderation */}
              <div className="rounded-3xl cb-bento-card p-5 space-y-3">
                <h3 className="text-sm font-bold text-cbox-text">Recent Public Posts ({data.publicPosts.length})</h3>
                <div className="space-y-2">
                  {data.publicPosts.slice(0, 10).map((p) => (
                    <div key={p.id} className="rounded-xl border border-cbox-border/50 bg-cbox-bg/40 p-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-cbox-text truncate">
                          @{p.authorUsername} · {p.caption || '(Media post)'}
                        </div>
                        <div className="text-[10px] text-cbox-muted">{new Date(p.createdAt).toLocaleString()}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => takedownPublicPost(p.id)}
                        className="rounded-lg bg-rose-500/15 border border-rose-500/30 p-1.5 text-rose-400 shrink-0"
                        title="Remove public post"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ================= 7. USER BUG REPORTS TRACKER ================= */}
          {section === 'bugs' && (
            <div className="rounded-3xl cb-bento-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-cbox-text">User-Submitted Bug Reports ({bugs.length})</h3>
                <span className="text-[11px] text-cbox-muted">Marking FIXED removes it from AI Bug Logs</span>
              </div>
              {bugs.length === 0 ? (
                <p className="text-xs text-cbox-muted">No user bug reports submitted yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {bugs.map((b) => (
                    <div key={b.id} className="rounded-2xl border border-cbox-border/50 bg-cbox-bg/40 p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-orange-500/20 text-orange-300 px-2 py-0.5 text-[10px] font-bold">
                            {b.severity}
                          </span>
                          <span className="text-xs font-bold text-cbox-text">{b.title}</span>
                          <span className="text-[10px] text-cbox-muted">by @{b.reporter.username}</span>
                        </div>
                        <span className="text-[10px] font-bold text-cbox-accent">{b.status}</span>
                      </div>
                      <p className="text-xs text-cbox-muted">{b.description}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {(['IN_PROGRESS', 'FIXED', 'DISMISSED'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => updateBugStatus(b.id, st)}
                            className="rounded-lg border border-cbox-border/60 bg-cbox-bg/60 px-2.5 py-1 text-[10px] font-semibold text-cbox-text hover:border-cbox-accent"
                          >
                            {st}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => deleteBug(b.id)}
                          className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[10px] font-semibold text-rose-400"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ================= 8. BROADCAST & EMERGENCY LOCKDOWN ================= */}
          {section === 'broadcast' && (
            <div className="space-y-4">
              {/* Global Announcement + Confetti */}
              <div className="rounded-3xl cb-bento-card p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-cbox-text">Global Announcement Banner</h3>
                  <button
                    type="button"
                    onClick={triggerConfetti}
                    className="rounded-xl bg-gradient-to-r from-pink-500 to-amber-500 px-3.5 py-1.5 text-xs font-bold text-white shadow flex items-center gap-1.5"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    Fire Live Confetti
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={announcementInput}
                  onChange={(e) => setAnnouncementInput(e.target.value)}
                  placeholder="Write a platform-wide live banner message..."
                  className="w-full rounded-2xl border border-cbox-border/60 bg-cbox-bg/50 p-3 text-xs text-cbox-text"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => saveAnnouncement(announcementInput)}
                    className="rounded-xl bg-cbox-accent px-4 py-2 text-xs font-bold text-white"
                  >
                    Publish Banner
                  </button>
                  <button
                    type="button"
                    onClick={() => saveAnnouncement('')}
                    className="rounded-xl border border-cbox-border/60 px-4 py-2 text-xs font-semibold text-cbox-muted"
                  >
                    Clear Banner
                  </button>
                </div>
              </div>

              {/* What's New Editor */}
              <form onSubmit={publishWhatsNew} className="rounded-3xl cb-bento-card p-5 space-y-3">
                <h3 className="text-sm font-bold text-cbox-text">What&apos;s New Release Notes</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={wnVersion}
                    onChange={(e) => setWnVersion(e.target.value)}
                    placeholder="Version (e.g. CB1.2)"
                    className="rounded-xl border border-cbox-border/60 bg-cbox-bg/50 px-3 py-2 text-xs text-cbox-text"
                  />
                  <input
                    type="text"
                    value={wnTitle}
                    onChange={(e) => setWnTitle(e.target.value)}
                    placeholder="Release title"
                    className="sm:col-span-2 rounded-xl border border-cbox-border/60 bg-cbox-bg/50 px-3 py-2 text-xs text-cbox-text"
                  />
                </div>
                <textarea
                  rows={3}
                  value={wnHighlights}
                  onChange={(e) => setWnHighlights(e.target.value)}
                  placeholder="One highlight per line..."
                  className="w-full rounded-2xl border border-cbox-border/60 bg-cbox-bg/50 p-3 text-xs text-cbox-text"
                />
                <button type="submit" className="rounded-xl bg-cbox-accent px-4 py-2 text-xs font-bold text-white">
                  Update Release Modal
                </button>
              </form>

              {/* Emergency Lockdown Danger Zone */}
              <div className="rounded-3xl border border-rose-500/40 bg-rose-500/10 p-5 space-y-3">
                <div className="flex items-center gap-2 text-rose-400">
                  <AlertTriangle className="h-5 w-5" />
                  <h3 className="text-sm font-bold">Emergency Lockdown Kill-Switch</h3>
                </div>
                <p className="text-xs text-cbox-muted">
                  Immediately enables Maintenance Mode, freezes the Public Feed, disables new signups, and revokes all non-developer active sessions.
                </p>
                <button
                  type="button"
                  disabled={lockdownBusy}
                  onClick={triggerEmergencyLockdown}
                  className="rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2.5 text-xs font-bold text-white shadow disabled:opacity-60"
                >
                  {lockdownBusy ? 'Locking Down...' : 'Activate Emergency Lockdown'}
                </button>
              </div>
            </div>
          )}

          {/* ================= 9. FEATURE FLAGS & CONFIG ================= */}
          {section === 'flags' && (
            <div className="space-y-4">
              <div className="rounded-3xl cb-bento-card p-5 space-y-3">
                <h3 className="text-sm font-bold text-cbox-text">Live Feature Flags</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(
                    [
                      ['eventsEnabled', 'Official Events'],
                      ['storiesEnabled', 'Stories & Statuses'],
                      ['callsEnabled', 'Voice & Video Calls'],
                      ['signupsEnabled', 'New User Signups'],
                      ['mediaUploadsEnabled', 'Media Uploads'],
                      ['maintenanceMode', 'Maintenance Mode'],
                      ['publicFeedFreeze', 'Public Feed Freeze'],
                    ] as Array<[keyof DevControlStatus['featureFlags'], string]>
                  ).map(([key, label]) => {
                    const enabled = data.featureFlags[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => toggleFlag(key)}
                        className="flex items-center justify-between rounded-2xl border border-cbox-border/60 bg-cbox-bg/40 px-4 py-3 text-left"
                      >
                        <span className="text-xs font-semibold text-cbox-text">{label}</span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            enabled ? 'bg-emerald-500/20 text-emerald-400' : 'bg-cbox-bg text-cbox-muted'
                          }`}
                        >
                          {enabled ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-3xl cb-bento-card p-5 space-y-3">
                <h3 className="text-sm font-bold text-cbox-text">Platform Defaults</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-cbox-muted block mb-1">Default Theme</label>
                    <select
                      value={data.config.defaultThemeKey}
                      onChange={(e) => updateConfig({ defaultThemeKey: e.target.value })}
                      className="w-full rounded-xl border border-cbox-border/60 bg-cbox-bg/60 px-3 py-2 text-xs text-cbox-text"
                    >
                      {CHATTERBOX_THEMES.map((t) => (
                        <option key={t.key} value={t.key}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-cbox-muted block mb-1">Max Upload (MB)</label>
                    <input
                      type="number"
                      min={1}
                      max={25}
                      value={data.config.maxUploadMb}
                      onChange={(e) => updateConfig({ maxUploadMb: Number(e.target.value) || 5 })}
                      className="w-full rounded-xl border border-cbox-border/60 bg-cbox-bg/60 px-3 py-2 text-xs text-cbox-text"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-cbox-muted block mb-1">Safety Sensitivity</label>
                    <select
                      value={data.config.nsfwSensitivity}
                      onChange={(e) =>
                        updateConfig({ nsfwSensitivity: e.target.value as DevControlStatus['config']['nsfwSensitivity'] })
                      }
                      className="w-full rounded-xl border border-cbox-border/60 bg-cbox-bg/60 px-3 py-2 text-xs text-cbox-text"
                    >
                      <option value="strict">Strict</option>
                      <option value="balanced">Balanced</option>
                      <option value="relaxed">Relaxed</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= 10. FEEDBACK & AUDIT ================= */}
          {section === 'inbox' && (
            <div className="space-y-4">
              <div className="rounded-3xl cb-bento-card p-5 space-y-3">
                <h3 className="text-sm font-bold text-cbox-text">Feedback Inbox ({data.feedbackInbox.length})</h3>
                {data.feedbackInbox.length === 0 ? (
                  <p className="text-xs text-cbox-muted">Inbox is clean.</p>
                ) : (
                  <div className="space-y-2">
                    {data.feedbackInbox.map((f) => (
                      <div key={f.id} className="rounded-2xl border border-cbox-border/50 bg-cbox-bg/40 p-3 flex items-start justify-between gap-3">
                        <div className="text-xs">
                          <div className="font-bold text-cbox-text">
                            @{f.username} · <span className="text-cbox-accent">{f.category}</span>
                          </div>
                          <p className="text-cbox-muted mt-0.5">{f.message}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => dismissFeedback(f.id)}
                          className="text-cbox-muted hover:text-rose-400"
                          title="Dismiss"
                        >
                          <XCircle className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-3xl cb-bento-card p-5 space-y-3">
                <h3 className="text-sm font-bold text-cbox-text">Security Audit Trail</h3>
                <div className="space-y-1.5 max-h-72 overflow-y-auto">
                  {data.recentAuditEvents.map((a) => (
                    <div key={a.id} className="flex items-center justify-between text-xs rounded-xl bg-cbox-bg/40 px-3 py-2">
                      <span className="font-mono text-[11px] text-cbox-text">{a.action}</span>
                      <span className="text-[10px] text-cbox-muted">{new Date(a.createdAt).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ================= 11. CONFIG BACKUP & RESTORE ================= */}
          {section === 'backup' && (
            <div className="rounded-3xl cb-bento-card p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-cbox-text">Platform Configuration Backup & Restore</h3>
                <p className="text-xs text-cbox-muted mt-1">
                  Export your live feature flags, defaults, banner, and word filters as JSON, or restore a saved backup in one click.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={exportConfigJson}
                  className="rounded-xl bg-cbox-accent px-4 py-2.5 text-xs font-bold text-white flex items-center gap-1.5 shadow"
                >
                  <Download className="h-4 w-4" />
                  Export Config JSON
                </button>
                <button
                  type="button"
                  onClick={() => importFileRef.current?.click()}
                  className="rounded-xl border border-cbox-border/70 bg-cbox-bg/50 px-4 py-2.5 text-xs font-bold text-cbox-text flex items-center gap-1.5"
                >
                  <Upload className="h-4 w-4" />
                  Import Config JSON
                </button>
                <input
                  ref={importFileRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={importConfigJson}
                  className="hidden"
                />
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import {
  Activity,
  BadgeCheck,
  Ban,
  Bug,
  CheckCircle2,
  Database,
  Flag,
  Inbox,
  Lock,
  LogOut,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Terminal,
  Trash2,
  Users,
  X,
  XCircle,
  Image,
  Calendar,
  MessageSquare,
  Sparkles,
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

type DevTab = 'overview' | 'bugs' | 'safety' | 'platform' | 'users' | 'inbox';

export const DeveloperSpaceScreen: React.FC = () => {
  const [tab, setTab] = useState<DevTab>('overview');
  const [data, setData] = useState<DevControlStatus | null>(null);
  const [reports, setReports] = useState<SafetyReportItem[]>([]);
  const [bugs, setBugs] = useState<BugReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [announcementInput, setAnnouncementInput] = useState('');
  const [wnVersion, setWnVersion] = useState('CB1.2');
  const [wnTitle, setWnTitle] = useState('Chatterbox CB1.2 — Next-Gen Chat & Social Pack');
  const [wnHighlights, setWnHighlights] = useState('Redesigned Glassmorphic Chat UI\nNotifications Center, Streaks & XP Leaderboard\nView-Once Media, Starred, Forward & Scheduled Messages');
  const [newBlockedWord, setNewBlockedWord] = useState('');
  const [newReservedHandle, setNewReservedHandle] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [dbPingMs, setDbPingMs] = useState<number | null>(null);
  const [autoLive, setAutoLive] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [liveTelemetry, setLiveTelemetry] = useState<{ healthScore: number; grade: string; engagementPct: number; alerts: string[]; memMb: number; uptimeMin: number; avgLatencyMs: number; requestCount: number; geminiConfigured?: boolean; recentErrors?: Array<{ time: string; path: string; status: number; msg: string }> } | null>(null);

  async function loadAll() {
    setLoading(true);
    try {
      const [statusRes, repRes] = await Promise.all([
        apiFetch<DevControlStatus>('/api/developer/status'),
        apiFetch<{ reports: SafetyReportItem[] }>('/api/reports/queue').catch(() => ({ reports: [] })),
      ]);
      setData(statusRes);
      setAnnouncementInput(statusRes.announcement || '');
      setReports(repRes.reports);
      apiFetch<any>('/api/developer/telemetry-live').then((lt) => setLiveTelemetry(lt)).catch(() => {});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Access denied.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (!autoLive) return;
    const id = window.setInterval(() => {
      apiFetch<any>('/api/developer/telemetry-live').then((lt) => setLiveTelemetry(lt)).catch(() => {});
    }, 5000);
    return () => window.clearInterval(id);
  }, [autoLive]);

  function flash(msg: string) {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 3500);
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
    flash('Device lock cleared for user.');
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

  async function updateReportStatus(id: string, status: 'REVIEWED' | 'DISMISSED') {
    await apiFetch(`/api/reports/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    setReports((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
  }

  async function updateBugStatus(id: string, status: BugReportItem['status']) {
    await apiFetch(`/api/developer/bugs/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    setBugs((prev) => prev.map((b) => (b.id === id ? { ...b, status } : b)));
    flash(`Bug marked as ${status}.`);
  }

  async function deleteBug(id: string) {
    await apiFetch(`/api/developer/bugs/${id}`, { method: 'DELETE' });
    setBugs((prev) => prev.filter((b) => b.id !== id));
    flash('Bug report deleted.');
  }

  async function dismissFeedback(id: string) {
    const res = await apiFetch<{ feedbackInbox: DevControlStatus['feedbackInbox'] }>(`/api/developer/feedback/${id}`, {
      method: 'DELETE',
    });
    setData((prev) => (prev ? { ...prev, feedbackInbox: res.feedbackInbox } : prev));
  }

  if (loading) return <LoadingSkeleton variant="card" rows={3} />;
  if (error || !data) {
    return (
      <EmptyState
        icon={<Lock className="h-6 w-6" />}
        title="Developer Control Restricted"
        description={error || 'Server verification is required to view Developer Control.'}
      />
    );
  }

  const filteredUsers = data.users.filter(
    (u) =>
      !userSearch.trim() ||
      u.username.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.primaryNickname.toLowerCase().includes(userSearch.toLowerCase())
  );

  const navTabs: Array<{ id: DevTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview & Ops', icon: <Activity className="h-3.5 w-3.5" /> },
    { id: 'bugs', label: `Bug Reports (${bugs.filter((b) => b.status === 'OPEN' || b.status === 'IN_PROGRESS').length})`, icon: <Bug className="h-3.5 w-3.5" /> },
    { id: 'safety', label: 'Safety & Moderation', icon: <ShieldAlert className="h-3.5 w-3.5" /> },
    { id: 'platform', label: 'Platform Controls', icon: <Sliders className="h-3.5 w-3.5" /> },
    { id: 'users', label: `Users (${data.users.length})`, icon: <Users className="h-3.5 w-3.5" /> },
    { id: 'inbox', label: `Inbox & Audit (${data.feedbackInbox.length})`, icon: <Inbox className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="space-y-5">
      {/* Translucent VisionOS Command Center Header */}
      <div className="relative overflow-hidden rounded-3xl cb-bento-card p-5 space-y-4">
        <div className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full bg-gradient-to-br from-cbox-accent/25 via-cbox-violet/20 to-transparent blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-cbox-accent to-cbox-violet text-white shadow-md flex items-center justify-center shrink-0">
              <Terminal className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-cbox-text">Developer Control</h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                  <ShieldCheck className="h-3 w-3" /> {data.accessStatus}
                </span>
              </div>
              <p className="text-xs text-cbox-muted mt-0.5">
                @{data.account.username} · CB1.2 Live Telemetry · Private DMs stay strictly isolated
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAutoLive((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold transition ${
                autoLive
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500'
                  : 'bg-cbox-surface/70 border-cbox-border/70 text-cbox-muted hover:text-cbox-text'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${autoLive ? 'bg-emerald-500 animate-pulse' : 'bg-cbox-muted/50'}`} />
              {autoLive ? 'Live 5s' : 'Auto Live'}
            </button>
            <button
              type="button"
              onClick={loadAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-cbox-surface/70 border border-cbox-border/70 text-xs font-semibold text-cbox-text hover:border-cbox-accent transition"
            >
              <RefreshCw className="h-3.5 w-3.5 text-cbox-accent" /> Refresh
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className="p-2.5 rounded-2xl bg-cbox-accent/15 border border-cbox-accent/35 text-xs font-semibold text-cbox-text animate-fade-slide">
            ✨ {statusMsg}
          </div>
        )}

        {/* Smooth Horizontal Glass Pill Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 -mx-1 px-1">
          {navTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                tab === t.id
                  ? 'cb-cobalt-bubble'
                  : 'bg-cbox-surface/65 border border-cbox-border/60 text-cbox-muted hover:text-cbox-text hover:bg-cbox-surface/90'
              }`}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ===================== TAB 1: OVERVIEW & OPS ===================== */}
      {tab === 'overview' && (
        <div className="space-y-4">
          {liveTelemetry && (
            <div className="rounded-3xl cb-bento-card p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-2xl cb-cobalt-bubble flex flex-col items-center justify-center leading-none">
                  <span className="text-[9px] font-bold uppercase opacity-80">Health</span>
                  <strong className="text-lg font-black">{liveTelemetry.grade}</strong>
                </div>
                <div className="space-y-0.5 text-xs">
                  <p className="font-bold text-cbox-text">Python Telemetry Engine · Score {liveTelemetry.healthScore}/100</p>
                  <p className="text-[11px] text-cbox-muted">
                    RAM: <strong>{liveTelemetry.memMb} MB</strong> · Avg Latency: <strong>{liveTelemetry.avgLatencyMs}ms</strong> · Uptime: <strong>{liveTelemetry.uptimeMin}m</strong> · Active Ratio: <strong>{liveTelemetry.engagementPct}%</strong>
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-500 text-[10px] font-bold">● DB Online</span>
                <span className="px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-500 text-[10px] font-bold">● Python Ready</span>
                <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${liveTelemetry.geminiConfigured ? 'bg-violet-500/15 text-violet-500' : 'bg-amber-500/15 text-amber-500'}`}>
                  {liveTelemetry.geminiConfigured ? '✨ Gemini AI Live' : '⚠️ Gemini Key Needed'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), config: data.config, featureFlags: data.featureFlags, customBlockedWords: data.customBlockedWords }, null, 2)], { type: 'application/json' });
                    const a = document.createElement('a');
                    a.href = URL.createObjectURL(blob);
                    a.download = 'chatterbox-cb12-config.json';
                    a.click();
                    flash('Exported Developer Config JSON!');
                  }}
                  className="px-3 py-1.5 rounded-full bg-cbox-surface/80 border border-cbox-border/80 text-[11px] font-bold text-cbox-text hover:border-cbox-accent transition"
                >
                  Export JSON
                </button>
              </div>
              <div className="w-full space-y-1 pt-1">
                <div className="flex items-center justify-between text-[10px] font-semibold text-cbox-muted">
                  <span>Render RAM Footprint ({liveTelemetry.memMb} MB / 512 MB)</span>
                  <span>{Math.min(100, Math.round((liveTelemetry.memMb / 512) * 100))}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-cbox-elevated/80 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-cbox-accent to-violet-500 transition-all duration-500"
                    style={{ width: `${Math.min(100, Math.round((liveTelemetry.memMb / 512) * 100))}%` }}
                  />
                </div>
              </div>
            </div>
          )}


          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {[
              { label: 'Total Users', val: data.telemetry.totalUsers, icon: <Users className="h-4 w-4" />, tone: 'bg-sky-500/15 text-sky-500' },
              { label: 'Active Sessions', val: data.telemetry.activeSessions, icon: <Activity className="h-4 w-4" />, tone: 'bg-emerald-500/15 text-emerald-500' },
              { label: 'Posts', val: data.telemetry.totalPosts, icon: <Image className="h-4 w-4" />, tone: 'bg-violet-500/15 text-violet-500' },
              { label: 'Official Events', val: data.telemetry.totalEvents, icon: <Calendar className="h-4 w-4" />, tone: 'bg-amber-500/15 text-amber-500' },
              { label: 'Groups', val: data.telemetry.totalGroups, icon: <MessageSquare className="h-4 w-4" />, tone: 'bg-indigo-500/15 text-indigo-500' },
              { label: 'Open Reports', val: data.telemetry.openReports, icon: <Flag className="h-4 w-4" />, tone: 'bg-rose-500/15 text-rose-500' },
              { label: 'Safety Blocks', val: data.telemetry.safetyBlocksCount, icon: <ShieldAlert className="h-4 w-4" />, tone: 'bg-orange-500/15 text-orange-500' },
              { label: 'DB Media', val: `${data.telemetry.mediaMb} MB`, sub: `${data.telemetry.mediaCount} files`, icon: <Database className="h-4 w-4" />, tone: 'bg-cyan-500/15 text-cyan-500' },
            ].map((k) => (
              <div key={k.label} className="p-3.5 rounded-3xl cb-bento-card flex flex-col justify-between gap-2.5 hover:-translate-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-cbox-muted">{k.label}</span>
                  <span className={`h-8 w-8 rounded-2xl flex items-center justify-center shrink-0 ${k.tone}`}>
                    {k.icon}
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <strong className="text-xl font-extrabold tracking-tight tabular-nums text-cbox-text">{k.val}</strong>
                  {'sub' in k && k.sub && <span className="text-[10px] font-semibold text-cbox-muted">({k.sub})</span>}
                </div>
              </div>
            ))}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="rounded-3xl cb-bento-card p-5 space-y-3.5">
              <h2 className="text-sm font-bold text-cbox-text flex items-center gap-2">
                <span className="h-7 w-7 rounded-xl bg-cbox-accent/15 text-cbox-accent flex items-center justify-center">
                  <Database className="h-4 w-4" />
                </span>
                System Diagnostics &amp; Maintenance
              </h2>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={runDbProbe} className="px-4 py-2 rounded-full cb-cobalt-bubble font-bold text-xs">
                  Ping PostgreSQL {dbPingMs !== null ? `(${dbPingMs}ms)` : ''}
                </button>
                <button type="button" onClick={runOrphanCleanup} className="px-4 py-2 rounded-full bg-cbox-surface/75 border border-cbox-border/80 text-xs font-semibold text-cbox-text hover:border-cbox-accent transition">
                  Clean Orphan Media
                </button>
                <button
                  type="button"
                  disabled={testingAi}
                  onClick={async () => {
                    setTestingAi(true);
                    try {
                      const r = await apiFetch<{ reply: string }>('/api/chat/ai/ask', { method: 'POST', body: JSON.stringify({ prompt: 'Reply in 5 words: Chatterbox AI online check.' }) });
                      flash(`Gemini AI: ${r.reply}`);
                    } catch {
                      flash('Gemini AI test failed — check GEMINI_API_KEY in Render.');
                    } finally {
                      setTestingAi(false);
                    }
                  }}
                  className="px-4 py-2 rounded-full bg-violet-500/15 border border-violet-500/35 text-xs font-bold text-violet-500 hover:bg-violet-500/25 transition"
                >
                  {testingAi ? 'Testing AI…' : '✨ Test Gemini AI'}
                </button>
              </div>
            </div>

            <div className="rounded-3xl cb-bento-card p-5 space-y-3">
              <h2 className="text-sm font-bold text-cbox-text flex items-center gap-2">
                <span className="h-7 w-7 rounded-xl bg-cbox-violet/15 text-cbox-violet flex items-center justify-center">
                  <Sparkles className="h-4 w-4" />
                </span>
                Theme Adoption Analytics
              </h2>
              <div className="space-y-2 text-xs">
                {(() => {
                  const total = Math.max(1, data.themeStats.reduce((a, b) => a + b.count, 0));
                  return data.themeStats.map((t) => {
                    const pct = Math.round((t.count / total) * 100);
                    return (
                      <div key={t.themeKey} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-cbox-text">{t.themeKey}</span>
                          <span className="text-cbox-muted font-bold">{t.count} ({pct}%)</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-cbox-elevated/80 overflow-hidden">
                          <div className="h-full rounded-full bg-gradient-to-r from-cbox-accent to-cbox-violet" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          </div>

          {/* Quick Executive Operations & Live Broadcast */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="rounded-3xl cb-bento-card p-5 space-y-3">
              <h2 className="text-sm font-bold text-cbox-text flex items-center gap-2">
                <span className="h-7 w-7 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
                  <Megaphone className="h-4 w-4" />
                </span>
                Quick Global Broadcast
              </h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={announcementInput}
                  onChange={(e) => setAnnouncementInput(e.target.value)}
                  placeholder="Broadcast banner to all users..."
                  className="flex-1 rounded-full bg-cbox-elevated/80 border border-cbox-border px-3.5 py-2 text-xs text-cbox-text"
                />
                <button type="button" onClick={() => saveAnnouncement(announcementInput)} className="px-4 py-2 rounded-full cb-cobalt-bubble text-xs font-bold">
                  Send
                </button>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch('/api/developer/celebrate', { method: 'POST' }).catch(() => {});
                    flash('🎉 Global Live Confetti launched for all users!');
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-fuchsia-500/15 border border-fuchsia-500/35 text-fuchsia-500 text-xs font-bold hover:bg-fuchsia-500/25 transition"
                >
                  🎉 Launch Live Confetti
                </button>
                <button
                  type="button"
                  onClick={() => toggleFlag('maintenanceMode')}
                  className={`px-3.5 py-1.5 rounded-full border text-xs font-bold transition ${
                    data.featureFlags.maintenanceMode
                      ? 'bg-amber-500 text-slate-950 border-amber-500'
                      : 'border-cbox-border text-cbox-muted hover:text-cbox-text'
                  }`}
                >
                  🛠️ Maintenance: {data.featureFlags.maintenanceMode ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => toggleFlag('publicFeedFreeze')}
                  className={`px-3.5 py-1.5 rounded-full border text-xs font-bold transition ${
                    data.featureFlags.publicFeedFreeze
                      ? 'bg-rose-500 text-white border-rose-500'
                      : 'border-cbox-border text-cbox-muted hover:text-cbox-text'
                  }`}
                >
                  ❄️ Feed Freeze: {data.featureFlags.publicFeedFreeze ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            <div className="rounded-3xl cb-bento-card p-5 space-y-2.5">
              <h2 className="text-sm font-bold text-cbox-text flex items-center gap-2">
                <span className="h-7 w-7 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
                  <Activity className="h-4 w-4" />
                </span>
                Live Error &amp; Health Monitor
              </h2>
              {(!liveTelemetry?.recentErrors || liveTelemetry.recentErrors.length === 0) ? (
                <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  ✅ 0 backend 500 errors logged · All APIs running smoothly ({liveTelemetry?.requestCount || 0} requests tracked)
                </div>
              ) : (
                <div className="space-y-1.5 max-h-32 overflow-y-auto text-[11px]">
                  {liveTelemetry.recentErrors.map((er, i) => (
                    <div key={i} className="p-2 rounded-xl bg-cbox-danger/10 border border-cbox-danger/25 text-cbox-danger flex justify-between gap-2">
                      <span className="truncate font-mono">{er.path}</span>
                      <span className="shrink-0 font-bold">{er.msg}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================== TAB 2: SAFETY & MODERATION ===================== */}
            {/* ===================== BUG REPORTS TRACKER (CB1.2) ===================== */}
      {tab === 'bugs' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-cbox-text flex items-center gap-2">
                <Bug className="h-4 w-4 text-amber-400" />
                User Bug Reports ({bugs.length})
              </h2>
              <p className="text-xs text-cbox-muted">Bugs submitted by users from their dashboard appear here for you to track & fix.</p>
            </div>
            <span className="text-xs font-bold text-amber-400">
              {bugs.filter((b) => b.status === 'OPEN' || b.status === 'IN_PROGRESS').length} active
            </span>
          </div>

          {bugs.length === 0 ? (
            <EmptyState
              icon={<Bug className="h-6 w-6" />}
              title="No bug reports yet"
              description="When users report bugs from their dashboard, they will appear right here."
            />
          ) : (
            <div className="space-y-3">
              {bugs.map((bug) => {
                const sevCls =
                  bug.severity === 'CRITICAL'
                    ? 'bg-rose-500/20 text-rose-400 border-rose-400/40'
                    : bug.severity === 'HIGH'
                      ? 'bg-orange-500/20 text-orange-400 border-orange-400/40'
                      : bug.severity === 'MEDIUM'
                        ? 'bg-amber-500/20 text-amber-400 border-amber-400/40'
                        : 'bg-sky-500/20 text-sky-400 border-sky-400/40';
                const statusCls =
                  bug.status === 'FIXED'
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : bug.status === 'IN_PROGRESS'
                      ? 'bg-violet-500/20 text-violet-400'
                      : bug.status === 'DISMISSED'
                        ? 'bg-cbox-elevated text-cbox-muted'
                        : 'bg-amber-500/20 text-amber-400';
                return (
                  <div key={bug.id} className="rounded-3xl cb-bento-card p-4 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${sevCls}`}>{bug.severity}</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-cbox-elevated text-cbox-text">{bug.section}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusCls}`}>{bug.status}</span>
                        </div>
                        <h3 className="text-sm font-bold text-cbox-text">{bug.title}</h3>
                        <p className="text-[11px] text-cbox-muted">
                          Reported by <strong className="text-cbox-text">@{bug.reporter.username}</strong> · {new Date(bug.createdAt).toLocaleString()}
                        </p>
                      </div>
                      <button type="button" onClick={() => deleteBug(bug.id)} title="Delete bug" className="p-1.5 rounded-lg text-cbox-muted hover:text-cbox-danger hover:bg-cbox-danger/10">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="text-xs text-cbox-text/90 whitespace-pre-wrap bg-cbox-elevated/40 p-3 rounded-xl border border-cbox-border">{bug.description}</p>
                    {bug.deviceInfo && <p className="text-[10px] text-cbox-muted truncate">Device: {bug.deviceInfo}</p>}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {(['OPEN', 'IN_PROGRESS', 'FIXED', 'DISMISSED'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => updateBugStatus(bug.id, st)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                            bug.status === st
                              ? 'bg-cbox-accent text-slate-950 border-cbox-accent'
                              : 'border-cbox-border text-cbox-muted hover:text-cbox-text'
                          }`}
                        >
                          {st.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'safety' && (
        <div className="space-y-5">
          <div className="grid lg:grid-cols-2 gap-4">
            <section className="rounded-3xl cb-bento-card p-5 space-y-3">
              <h2 className="text-sm font-semibold text-cbox-text flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-cbox-danger" /> Dynamic Word &amp; Domain Blocker
              </h2>
              <form onSubmit={addWord} className="flex gap-2">
                <input
                  type="text"
                  value={newBlockedWord}
                  onChange={(e) => setNewBlockedWord(e.target.value)}
                  placeholder="Add abusive word or domain…"
                  className="flex-1 rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text"
                />
                <button type="submit" className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-cbox-danger text-white text-xs font-bold">
                  <Plus className="h-3.5 w-3.5" /> Block
                </button>
              </form>
              <div className="flex flex-wrap gap-1.5">
                {data.customBlockedWords.map((w) => (
                  <span key={w} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-cbox-danger/15 text-cbox-danger">
                    {w}
                    <button type="button" onClick={() => removeWord(w)}><X className="h-3 w-3" /></button>
                  </span>
                ))}
              </div>
            </section>

            <section className="rounded-3xl cb-bento-card p-5 space-y-3">
              <h2 className="text-sm font-semibold text-cbox-text">NSFW Filter Sensitivity</h2>
              <div className="grid grid-cols-3 gap-2 text-xs">
                {(['strict', 'balanced', 'relaxed'] as const).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => updateConfig({ nsfwSensitivity: level })}
                    className={`py-2.5 rounded-xl border font-bold capitalize ${
                      data.config.nsfwSensitivity === level
                        ? 'border-cbox-accent bg-cbox-accent/15 text-cbox-accent'
                        : 'border-cbox-border bg-cbox-elevated/40 text-cbox-muted'
                    }`}
                  >
                    {level}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => toggleFlag('mediaUploadsEnabled')}
                className={`w-full py-2.5 rounded-xl border text-xs font-bold ${
                  data.featureFlags.mediaUploadsEnabled
                    ? 'border-cbox-success/40 bg-cbox-success/10 text-cbox-success'
                    : 'border-cbox-danger/40 bg-cbox-danger/15 text-cbox-danger'
                }`}
              >
                Global Photo Uploads: {data.featureFlags.mediaUploadsEnabled ? 'ENABLED (Click to Pause)' : 'PAUSED (Kill-Switch Active)'}
              </button>
            </section>
          </div>

          <section className="rounded-3xl cb-bento-card p-5 space-y-3">
            <h2 className="text-sm font-semibold text-cbox-text flex items-center gap-2">
              <Flag className="h-4 w-4 text-cbox-danger" /> Safety Reports Queue ({reports.filter((r) => r.status === 'OPEN').length} open)
            </h2>
            {reports.length === 0 ? (
              <p className="text-xs text-cbox-muted">No safety reports submitted.</p>
            ) : (
              reports.map((r) => (
                <div key={r.id} className="p-3 rounded-xl border border-cbox-border bg-cbox-elevated/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold text-cbox-text">{r.reason} <span className="text-[10px] font-normal text-cbox-muted">({r.status})</span></p>
                    <p className="text-cbox-muted">By @{r.reporter.username}{r.targetUser ? ` · Target @${r.targetUser.username}` : ''}</p>
                    {r.details && <p className="text-cbox-text/90 mt-0.5">{r.details}</p>}
                  </div>
                  {r.status === 'OPEN' && (
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => updateReportStatus(r.id, 'REVIEWED')} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cbox-success/15 text-cbox-success font-semibold">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Reviewed
                      </button>
                      <button type="button" onClick={() => updateReportStatus(r.id, 'DISMISSED')} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-cbox-border text-cbox-muted">
                        <XCircle className="h-3.5 w-3.5" /> Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </section>

          <section className="rounded-3xl cb-bento-card p-5 space-y-3">
            <h2 className="text-sm font-semibold text-cbox-text">Public Feed Live Takedown</h2>
            {data.publicPosts.length === 0 ? (
              <p className="text-xs text-cbox-muted">No public posts right now.</p>
            ) : (
              <div className="divide-y divide-cbox-border text-xs">
                {data.publicPosts.map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-cbox-text truncate">@{p.authorUsername}: {p.caption || '(Photo post)'}</p>
                      <p className="text-[11px] text-cbox-muted">{new Date(p.createdAt).toLocaleString()}</p>
                    </div>
                    <button type="button" onClick={() => takedownPublicPost(p.id)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cbox-danger/15 text-cbox-danger font-semibold shrink-0">
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ===================== TAB 3: PLATFORM CONTROLS ===================== */}
      {tab === 'platform' && (
        <div className="space-y-5">
          
          <div className="rounded-3xl cb-bento-card p-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-cbox-text">🎉 Live Celebration Confetti (CB1.2)</h3>
              <p className="text-[11px] text-cbox-muted">Trigger a confetti celebration for all active Chatterbox users!</p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await apiFetch('/api/developer/celebrate', { method: 'POST' });
                flash('Live Confetti celebration triggered for everyone! 🎉');
              }}
              className="px-4 py-2 rounded-xl bg-cbox-accent text-white text-xs font-bold"
            >
              Launch Confetti 🎉
            </button>
          </div>

<div className="rounded-3xl cb-bento-card p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-cbox-accent">✨ What&apos;s New Popup Editor</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input value={wnVersion} onChange={(e) => setWnVersion(e.target.value)} placeholder="Version (CB1.2)" className="rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text" />
              <input value={wnTitle} onChange={(e) => setWnTitle(e.target.value)} placeholder="Release headline" className="sm:col-span-2 rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text" />
            </div>
            <textarea rows={3} value={wnHighlights} onChange={(e) => setWnHighlights(e.target.value)} placeholder="One highlight per line..." className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text" />
            <button
              type="button"
              onClick={async () => {
                const lines = wnHighlights.split('\n').map((s) => s.trim()).filter(Boolean);
                await apiFetch('/api/developer/whats-new', {
                  method: 'POST',
                  body: JSON.stringify({ version: wnVersion.trim(), title: wnTitle.trim(), highlights: lines }),
                });
                flash("What's New popup updated for all users!");
              }}
              className="px-4 py-2 rounded-xl bg-cbox-accent text-slate-950 text-xs font-bold"
            >
              Publish What&apos;s New Popup
            </button>
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <section className="rounded-3xl cb-bento-card p-5 space-y-3">
              <h2 className="text-sm font-semibold text-cbox-text flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-cbox-accent" /> Global System Announcement
              </h2>
              <textarea
                rows={2}
                maxLength={240}
                value={announcementInput}
                onChange={(e) => setAnnouncementInput(e.target.value)}
                placeholder="Broadcast a live notice across every user's screen…"
                className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text"
              />
              <div className="flex gap-2">
                <button type="button" onClick={() => saveAnnouncement(announcementInput)} className="px-4 py-2 rounded-xl bg-cbox-accent text-slate-950 font-bold text-xs">
                  Publish Banner
                </button>
                {data.announcement && (
                  <button type="button" onClick={() => saveAnnouncement('')} className="px-3 py-2 rounded-xl border border-cbox-border text-xs text-cbox-muted">
                    Clear
                  </button>
                )}
              </div>
            </section>

            <section className="rounded-3xl cb-bento-card p-5 space-y-3">
              <h2 className="text-sm font-semibold text-cbox-text">Live Feature Flags &amp; Emergency Switches</h2>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {(
                  [
                    ['eventsEnabled', 'Public Events'],
                    ['storiesEnabled', '24h Stories'],
                    ['callsEnabled', 'Voice/Video Calls'],
                    ['signupsEnabled', 'New Sign-Ups'],
                    ['publicFeedFreeze', 'Feed Read-Only'],
                    ['maintenanceMode', 'Maintenance Mode'],
                  ] as Array<[keyof DevControlStatus['featureFlags'], string]>
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => toggleFlag(k)}
                    className={`p-2.5 rounded-xl border text-left flex items-center justify-between ${
                      data.featureFlags[k]
                        ? 'border-cbox-accent/40 bg-cbox-accent/10 text-cbox-text'
                        : 'border-cbox-border bg-cbox-elevated/40 text-cbox-muted'
                    }`}
                  >
                    <span className="font-semibold">{label}</span>
                    <span className="text-[10px] font-bold">{data.featureFlags[k] ? 'ON' : 'OFF'}</span>
                  </button>
                ))}
              </div>
            </section>
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <section className="rounded-3xl cb-bento-card p-5 space-y-3">
              <h2 className="text-sm font-semibold text-cbox-text">Default Theme &amp; Upload Limit</h2>
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="text-cbox-muted">Default New-User Theme</label>
                  <select
                    value={data.config.defaultThemeKey}
                    onChange={(e) => updateConfig({ defaultThemeKey: e.target.value })}
                    className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-cbox-text"
                  >
                    {CHATTERBOX_THEMES.map((t) => (
                      <option key={t.key} value={t.key}>{t.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-cbox-muted">Max Upload Size ({data.config.maxUploadMb} MB)</label>
                  <input
                    type="range"
                    min={1}
                    max={16}
                    value={data.config.maxUploadMb}
                    onChange={(e) => updateConfig({ maxUploadMb: Number(e.target.value) })}
                    className="w-full accent-cbox-accent mt-2"
                  />
                </div>
              </div>
            </section>

            <section className="rounded-3xl cb-bento-card p-5 space-y-3">
              <h2 className="text-sm font-semibold text-cbox-text">Reserved Usernames Registry</h2>
              <form onSubmit={addReserved} className="flex gap-2">
                <input
                  type="text"
                  value={newReservedHandle}
                  onChange={(e) => setNewReservedHandle(e.target.value)}
                  placeholder="Lock VIP handle…"
                  className="flex-1 rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text"
                />
                <button type="submit" className="px-3.5 py-2 rounded-xl bg-cbox-violet text-white text-xs font-bold">
                  Reserve
                </button>
              </form>
              <div className="flex flex-wrap gap-1.5">
                {data.reservedUsernames.map((h) => (
                  <span key={h} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-cbox-elevated border border-cbox-border">
                    @{h}
                    <button type="button" onClick={() => removeReserved(h)}><X className="h-3 w-3" /></button>
                  </span>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ===================== TAB 4: USERS & SECURITY ===================== */}
      {tab === 'users' && (
        <section className="rounded-3xl cb-bento-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-cbox-text">User Directory &amp; Governance</h2>
            <div className="relative w-full sm:w-64">
              <Search className="h-3.5 w-3.5 text-cbox-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search username or nickname…"
                className="w-full rounded-xl bg-cbox-elevated border border-cbox-border pl-8 pr-3 py-1.5 text-xs text-cbox-text"
              />
            </div>
          </div>

          <div className="divide-y divide-cbox-border text-xs">
            {filteredUsers.map((u) => (
              <div key={u.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-bold text-cbox-text">{u.primaryNickname}</span>
                  {u.isVerified && <BadgeCheck className="h-4 w-4 text-cbox-accent" />}
                  <span className="text-cbox-muted">@{u.username}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${u.role === 'DEVELOPER' ? 'bg-cbox-violet/20 text-cbox-violet' : 'bg-cbox-elevated text-cbox-muted'}`}>
                    {u.role}
                  </span>
                  {u.isSuspended && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cbox-danger/20 text-cbox-danger">
                      SUSPENDED
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button type="button" onClick={() => toggleVerified(u.id)} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-cbox-accent/40 text-cbox-accent">
                    <BadgeCheck className="h-3 w-3" /> {u.isVerified ? 'Unverify' : 'Verify'}
                  </button>
                  {u.id !== data.account.id && (
                    <>
                      {u.hasDeviceLock && (
                        <button type="button" onClick={() => resetDeviceLock(u.id)} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-cbox-border text-cbox-text">
                          <RefreshCw className="h-3 w-3" /> Reset Device
                        </button>
                      )}
                      <button type="button" onClick={() => toggleSuspend(u.id)} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-cbox-danger/40 text-cbox-danger">
                        <Ban className="h-3 w-3" /> {u.isSuspended ? 'Unban' : 'Suspend'}
                      </button>
                      <button type="button" onClick={() => forceLogoutUser(u.id)} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-cbox-border text-cbox-muted">
                        <LogOut className="h-3 w-3" /> Logout
                      </button>
                      <button type="button" onClick={() => toggleUserDevRole(u.id)} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-cbox-violet/40 text-cbox-violet">
                        {u.role === 'DEVELOPER' ? 'Revoke Dev' : 'Grant Dev'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ===================== TAB 5: INBOX & AUDIT ===================== */}
      {tab === 'inbox' && (
        <div className="space-y-5">
          <section className="rounded-3xl cb-bento-card p-5 space-y-3">
            <h2 className="text-sm font-semibold text-cbox-text flex items-center gap-2">
              <Inbox className="h-4 w-4 text-cbox-accent" /> User Feedback &amp; Bug Inbox ({data.feedbackInbox.length})
            </h2>
            {data.feedbackInbox.length === 0 ? (
              <p className="text-xs text-cbox-muted">No user feedback submissions yet.</p>
            ) : (
              data.feedbackInbox.map((f) => (
                <div key={f.id} className="p-3 rounded-xl border border-cbox-border bg-cbox-elevated/40 flex items-start justify-between gap-3 text-xs">
                  <div>
                    <p className="font-bold text-cbox-text">@{f.username} · <span className="text-cbox-accent">{f.category}</span></p>
                    <p className="text-cbox-text/90 mt-1">{f.message}</p>
                    <p className="text-[10px] text-cbox-muted mt-1">{new Date(f.createdAt).toLocaleString()}</p>
                  </div>
                  <button type="button" onClick={() => dismissFeedback(f.id)} className="text-cbox-muted hover:text-cbox-danger">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </section>

          <section className="rounded-3xl cb-bento-card p-5 space-y-3">
            <h2 className="text-sm font-semibold text-cbox-text flex items-center gap-2">
              <Activity className="h-4 w-4 text-cbox-accent" /> Immutable Developer Audit Trail
            </h2>
            <div className="divide-y divide-cbox-border text-xs">
              {data.recentAuditEvents.map((ev) => (
                <div key={ev.id} className="py-2 flex items-center justify-between gap-3">
                  <span className="font-mono text-cbox-text">{ev.action}</span>
                  <div className="flex items-center gap-3">
                    <span className={`px-2 py-0.5 rounded-full font-semibold ${ev.outcome === 'SUCCESS' ? 'bg-cbox-success/15 text-cbox-success' : 'bg-cbox-danger/15 text-cbox-danger'}`}>
                      {ev.outcome}
                    </span>
                    <span className="text-cbox-muted">{new Date(ev.createdAt).toLocaleString()}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};

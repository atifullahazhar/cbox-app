import React, { useEffect, useState } from 'react';
import {
  Bell,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  MessageSquarePlus,
  Palette,
  Plus,
  Shield,
  ShieldCheck,
  Smartphone,
  Search,
  Terminal,
  Trash2,
  User,
  UserX,
  X,
} from 'lucide-react';
import type { BlockedUserItem, SafeUser, SessionInfo } from '../../types';
import { CHATTERBOX_THEMES, type ThemeKey } from '../../themes';
import { apiFetch } from '../../lib/api';
import { Modal } from '../ui/Modal';
import { Avatar } from '../ui/Avatar';

interface SettingsPanelProps {
  open: boolean;
  onClose: () => void;
  user: SafeUser;
  onUserUpdated: (user: SafeUser) => void;
  onPickAvatar: () => void;
  onPickBanner: () => void;
  onResetAvatar: () => Promise<void>;
  onResetBanner: () => Promise<void>;
  onLogout: () => Promise<void>;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

type SettingsTab = 'profile' | 'notifications' | 'themes' | 'privacy' | 'security' | 'developer' | 'feedback';

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  open,
  onClose,
  user,
  onUserUpdated,
  onPickAvatar,
  onPickBanner,
  onResetAvatar,
  onResetBanner,
  onLogout,
  onNotify,
}) => {
  const [tab, setTab] = useState<SettingsTab>('profile');

  // Profile fields
  const [username, setUsername] = useState(user.username);
  const [primaryNickname, setPrimaryNickname] = useState(user.primaryNickname);
  const [alternateNicknames, setAlternateNicknames] = useState<string[]>(user.alternateNicknames);
  const [newAlias, setNewAlias] = useState('');
  const [bio, setBio] = useState(user.bio);
  const [themeKey, setThemeKey] = useState<ThemeKey>(user.themeKey || 'midnight-neon');
  const [themeCategory, setThemeCategory] = useState<string>('All');
  const [themeSearch, setThemeSearch] = useState<string>('');
  const [saving, setSaving] = useState(false);

  // CB1.1 Granular Web Push & Notification Preferences (Default ON!)
  const [notifPrefs, setNotifPrefs] = useState<{
    all: boolean;
    dmMessages: boolean;
    dmCalls: boolean;
    groupMessages: boolean;
    groupCalls: boolean;
    hubs: boolean;
    postsAndStories: boolean;
    showPreview: boolean;
    sound: 'crystal' | 'pop' | 'bell' | 'silent';
    snoozeUntil: string | null;
  }>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('cbox_notif_prefs') || '{}');
      return {
        all: true,
        dmMessages: true,
        dmCalls: true,
        groupMessages: true,
        groupCalls: true,
        hubs: true,
        postsAndStories: true,
        showPreview: true,
        sound: 'crystal',
        snoozeUntil: null,
        ...saved,
      };
    } catch {
      return {
        all: true,
        dmMessages: true,
        dmCalls: true,
        groupMessages: true,
        groupCalls: true,
        hubs: true,
        postsAndStories: true,
        showPreview: true,
        sound: 'crystal',
        snoozeUntil: null,
      };
    }
  });
  const [privacyCurtain, setPrivacyCurtain] = useState(() => localStorage.getItem('cbox_privacy_curtain') === 'true');
  const [cacheKb, setCacheKb] = useState(0);

  function playNotifChime(sound: 'crystal' | 'pop' | 'bell' | 'silent') {
    if (sound === 'silent') return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const freqs = sound === 'crystal' ? [880, 1174] : sound === 'pop' ? [520, 740] : [659, 987, 1318];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = f;
        gain.gain.setValueAtTime(0.08, ctx.currentTime + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.08 + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + idx * 0.08);
        osc.stop(ctx.currentTime + idx * 0.08 + 0.2);
      });
    } catch {}
  }

  async function updateNotifPref(patch: Partial<typeof notifPrefs>) {
    const next = { ...notifPrefs, ...patch };
    setNotifPrefs(next);
    localStorage.setItem('cbox_notif_prefs', JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('cbox:notif-prefs', { detail: next }));
    try {
      await apiFetch('/api/push/preferences', { method: 'PATCH', body: JSON.stringify(patch) });
    } catch {}
  }

  async function handleSendTestPush() {
    playNotifChime(notifPrefs.sound);
    try {
      if ('Notification' in window) {
        if (Notification.permission === 'default') await Notification.requestPermission();
        if (Notification.permission === 'granted') {
          const reg = await navigator.serviceWorker?.getRegistration();
          const body = notifPrefs.showPreview
            ? 'Real Web Push Notifications are active on this device!'
            : 'New Chatterbox alert (preview hidden)';
          if (reg) {
            await reg.showNotification('Chatterbox CB1.1 🔔', { body, icon: '/icons/icon-192.png' });
          } else {
            new Notification('Chatterbox CB1.1 🔔', { body });
          }
          onNotify('Test notification sent! 🔔', 'success');
          return;
        }
      }
      onNotify('Browser notifications blocked — enable in site permissions.', 'info');
    } catch {
      onNotify('Test notification triggered!', 'success');
    }
  }

  // Privacy fields
  const [isPrivateProfile, setIsPrivateProfile] = useState(Boolean(user.isPrivateProfile));
  const [hideOnlineStatus, setHideOnlineStatus] = useState(Boolean(user.hideOnlineStatus));
  const [disableReadReceipts, setDisableReadReceipts] = useState(Boolean(user.disableReadReceipts));
  const [pushEnabled, setPushEnabled] = useState(false);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserItem[]>([]);

  // Security fields
  const [secretPin, setSecretPin] = useState('');
  const [savingPin, setSavingPin] = useState(false);
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [totpBusy, setTotpBusy] = useState(false);
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  // Developer Control unlock
  const [devCodeInput, setDevCodeInput] = useState('');
  const [verifyingDevCode, setVerifyingDevCode] = useState(false);

  // Feedback to Developer Control
  const [fbCategory, setFbCategory] = useState('Feature Request');
  const [fbMessage, setFbMessage] = useState('');
  const [sendingFb, setSendingFb] = useState(false);

  useEffect(() => {
    if (!open) return;
    setUsername(user.username);
    setPrimaryNickname(user.primaryNickname);
    setAlternateNicknames(user.alternateNicknames);
    setBio(user.bio);
    setThemeKey(user.themeKey || 'midnight-neon');
    setIsPrivateProfile(Boolean(user.isPrivateProfile));
    setHideOnlineStatus(Boolean(user.hideOnlineStatus));
    setDisableReadReceipts(Boolean(user.disableReadReceipts));
    setTotpSecret(null);

    Promise.all([
      apiFetch<{ sessions: SessionInfo[] }>('/api/auth/sessions'),
      apiFetch<{ blockedUsers: BlockedUserItem[] }>('/api/friends/blocks'),
      apiFetch<{ preferences?: typeof notifPrefs }>('/api/push/preferences').catch(() => ({ preferences: undefined })),
    ])
      .then(([sRes, bRes, nRes]) => {
        setSessions(sRes.sessions);
        setBlockedUsers(bRes.blockedUsers);
        if (nRes?.preferences) {
          setNotifPrefs((prev) => ({ ...prev, ...nRes.preferences }));
          localStorage.setItem('cbox_notif_prefs', JSON.stringify(nRes.preferences));
        }
        try {
          let bytes = 0;
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i) || '';
            bytes += (k.length + (localStorage.getItem(k) || '').length) * 2;
          }
          setCacheKb(Math.max(1, Math.round(bytes / 1024)));
        } catch {}
      })
      .catch(() => {});
  }, [open, user]);

  async function handleSelectTheme(key: ThemeKey) {
    setThemeKey(key);
    try {
      const res = await apiFetch<{ profile: SafeUser }>('/api/profile/me', {
        method: 'PATCH',
        body: JSON.stringify({ themeKey: key }),
      });
      onUserUpdated(res.profile);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to switch theme.', 'error');
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ profile: SafeUser }>('/api/profile/me', {
        method: 'PATCH',
        body: JSON.stringify({ username, primaryNickname, alternateNicknames, bio, themeKey }),
      });
      onUserUpdated(res.profile);
      onNotify('Profile saved.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handlePrivacyToggle(
    field: 'isPrivateProfile' | 'hideOnlineStatus' | 'disableReadReceipts',
    val: boolean
  ) {
    if (field === 'isPrivateProfile') setIsPrivateProfile(val);
    else if (field === 'hideOnlineStatus') setHideOnlineStatus(val);
    else setDisableReadReceipts(val);
    try {
      const res = await apiFetch<{ profile: SafeUser }>('/api/profile/me', {
        method: 'PATCH',
        body: JSON.stringify({ [field]: val }),
      });
      onUserUpdated(res.profile);
    } catch {}
  }

  async function handleUnlockDeveloperControl(e: React.FormEvent) {
    e.preventDefault();
    if (!devCodeInput.trim()) return;
    setVerifyingDevCode(true);
    try {
      const res = await apiFetch<{ user: SafeUser }>('/api/auth/developer-code', {
        method: 'POST',
        body: JSON.stringify({ code: devCodeInput.trim() }),
      });
      onUserUpdated(res.user);
      setDevCodeInput('');
      onNotify('Developer Control unlocked in your dashboard!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Invalid developer code.', 'error');
    } finally {
      setVerifyingDevCode(false);
    }
  }

  async function handleSaveSecretPin(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(secretPin)) {
      onNotify('Secret PIN must be 4–6 digits.', 'error');
      return;
    }
    setSavingPin(true);
    try {
      const res = await apiFetch<{ user: SafeUser }>('/api/auth/secret-pin/set', {
        method: 'POST',
        body: JSON.stringify({ pin: secretPin }),
      });
      onUserUpdated(res.user);
      setSecretPin('');
      onNotify('Secret Mode PIN updated!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save PIN.', 'error');
    } finally {
      setSavingPin(false);
    }
  }

  async function handleStart2fa() {
    setTotpBusy(true);
    try {
      const res = await apiFetch<{ secret: string }>('/api/auth/2fa/setup', { method: 'POST' });
      setTotpSecret(res.secret);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '2FA setup failed.', 'error');
    } finally {
      setTotpBusy(false);
    }
  }

  async function handleEnable2fa(e: React.FormEvent) {
    e.preventDefault();
    setTotpBusy(true);
    try {
      const res = await apiFetch<{ user: SafeUser }>('/api/auth/2fa/enable', {
        method: 'POST',
        body: JSON.stringify({ code: totpCode }),
      });
      onUserUpdated(res.user);
      setTotpSecret(null);
      setTotpCode('');
      onNotify('Two-Factor Authentication (2FA) enabled!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Invalid 2FA code.', 'error');
    } finally {
      setTotpBusy(false);
    }
  }

  async function handleDisable2fa() {
    setTotpBusy(true);
    try {
      const res = await apiFetch<{ user: SafeUser }>('/api/auth/2fa/disable', { method: 'POST' });
      onUserUpdated(res.user);
      onNotify('2FA disabled.', 'info');
    } finally {
      setTotpBusy(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setChangingPassword(true);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      onNotify('Password updated.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Password change failed.', 'error');
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleSendFeedback(e: React.FormEvent) {
    e.preventDefault();
    if (fbMessage.trim().length < 5) return;
    setSendingFb(true);
    try {
      await apiFetch('/api/developer/feedback', {
        method: 'POST',
        body: JSON.stringify({ category: fbCategory, message: fbMessage.trim() }),
      });
      setFbMessage('');
      onNotify('Feedback sent directly to Developer Control!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not send feedback.', 'error');
    } finally {
      setSendingFb(false);
    }
  }

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
    { id: 'profile', label: 'Profile', icon: <User className="h-3.5 w-3.5" /> },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="h-3.5 w-3.5" /> },
    { id: 'themes', label: 'Themes', icon: <Palette className="h-3.5 w-3.5" /> },
    { id: 'privacy', label: 'Privacy', icon: <EyeOff className="h-3.5 w-3.5" /> },
    { id: 'security', label: 'Security', icon: <Shield className="h-3.5 w-3.5" /> },
    { id: 'developer', label: 'Developer', icon: <Terminal className="h-3.5 w-3.5" /> },
    { id: 'feedback', label: 'Feedback', icon: <MessageSquarePlus className="h-3.5 w-3.5" /> },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Chatterbox Settings"
      description="Manage your profile, animated themes, privacy, security, and Developer Control access."
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-6">
        {/* Clean Structured Category Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-cbox-border">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                  active
                    ? 'bg-cbox-accent text-slate-950 shadow'
                    : 'bg-cbox-elevated/60 text-cbox-muted hover:text-cbox-text'
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            );
          })}
        </div>

        {/* ===================== CB1.1 DEDICATED NOTIFICATIONS TAB ===================== */}
        {tab === 'notifications' && (
          <div className="space-y-4">
            {/* Master All Notifications Toggle */}
            <div className="p-4 rounded-3xl cb-bento-card flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-extrabold text-cbox-text flex items-center gap-1.5">
                  <Bell className="h-4 w-4 text-cbox-accent" /> All Notifications
                </p>
                <p className="text-xs text-cbox-muted">Master switch for Real Web Push & in-app alerts (Default ON)</p>
              </div>
              <button
                type="button"
                onClick={() => updateNotifPref({ all: !notifPrefs.all })}
                className={`relative w-12 h-7 rounded-full transition-colors ${notifPrefs.all ? 'bg-cbox-accent' : 'bg-cbox-border'}`}
              >
                <span className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${notifPrefs.all ? 'translate-x-5' : 'translate-x-0'}`} />
              </button>
            </div>

            {/* Granular Category Toggles */}
            <div className={`rounded-3xl cb-bento-card divide-y divide-cbox-border/50 overflow-hidden transition-opacity ${notifPrefs.all ? 'opacity-100' : 'opacity-45 pointer-events-none'}`}>
              {[
                { key: 'dmMessages' as const, label: '1:1 Messages', desc: 'Direct chat messages & replies' },
                { key: 'dmCalls' as const, label: '1:1 Voice & Video Calls', desc: 'Incoming audio & video call rings' },
                { key: 'groupMessages' as const, label: 'Group Messages', desc: 'Group chat messages & @mentions' },
                { key: 'groupCalls' as const, label: 'Group / Hub Voice Calls (VC)', desc: 'When friends go live in Voice Lounges' },
                { key: 'hubs' as const, label: 'Hubs / Communities', desc: 'Channel announcements, polls & events' },
                { key: 'postsAndStories' as const, label: 'Posts, Likes & Story Replies', desc: 'Reactions, comments & story replies' },
                { key: 'showPreview' as const, label: 'Show Message Preview', desc: 'Hide message text on lock screen when OFF' },
              ].map((row) => (
                <div key={row.key} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-cbox-text">{row.label}</p>
                    <p className="text-[11px] text-cbox-muted">{row.desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateNotifPref({ [row.key]: !notifPrefs[row.key] })}
                    className={`relative w-10 h-6 rounded-full transition-colors shrink-0 ${notifPrefs[row.key] ? 'bg-cbox-accent' : 'bg-cbox-border'}`}
                  >
                    <span className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${notifPrefs[row.key] ? 'translate-x-4' : 'translate-x-0'}`} />
                  </button>
                </div>
              ))}
            </div>

            {/* Sound Chime Picker + Snooze + Test Push */}
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-2xl cb-bento-card space-y-2">
                <p className="text-xs font-bold text-cbox-text">Notification Sound</p>
                <div className="flex flex-wrap gap-1.5">
                  {(['crystal', 'pop', 'bell', 'silent'] as const).map((snd) => (
                    <button
                      key={snd}
                      type="button"
                      onClick={() => {
                        updateNotifPref({ sound: snd });
                        playNotifChime(snd);
                      }}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold capitalize border transition ${
                        notifPrefs.sound === snd ? 'cb-cobalt-bubble border-transparent' : 'bg-cbox-surface/70 border-cbox-border text-cbox-muted'
                      }`}
                    >
                      {snd}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl cb-bento-card space-y-2">
                <p className="text-xs font-bold text-cbox-text">Quick Snooze</p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: 'Off', mins: 0 },
                    { label: '15m', mins: 15 },
                    { label: '1h', mins: 60 },
                    { label: '8h', mins: 480 },
                  ].map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      onClick={() => {
                        const until = s.mins > 0 ? new Date(Date.now() + s.mins * 60000).toISOString() : null;
                        updateNotifPref({ snoozeUntil: until });
                        onNotify(s.mins > 0 ? `Notifications snoozed for ${s.label}.` : 'Snooze cleared.', 'info');
                      }}
                      className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-cbox-surface/70 border border-cbox-border text-cbox-text hover:border-cbox-accent"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleSendTestPush}
                className="px-4 py-2 rounded-full cb-cobalt-bubble text-xs font-bold shadow-sm"
              >
                🔔 Send Test Notification
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = !privacyCurtain;
                    setPrivacyCurtain(next);
                    localStorage.setItem('cbox_privacy_curtain', next ? 'true' : 'false');
                    window.dispatchEvent(new CustomEvent('cbox:privacy-curtain', { detail: next }));
                    onNotify(next ? 'Privacy Curtain ON (auto-blurs on tab switch)' : 'Privacy Curtain OFF', 'info');
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${privacyCurtain ? 'bg-cbox-violet/15 border-cbox-violet text-cbox-violet' : 'border-cbox-border text-cbox-muted'}`}
                >
                  🛡️ Privacy Curtain: {privacyCurtain ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    localStorage.removeItem('cbox_chat_cache');
                    localStorage.removeItem('cbox_friends_cache');
                    setCacheKb(1);
                    onNotify('App cache cleared! 🧹', 'success');
                  }}
                  className="px-3 py-1.5 rounded-full border border-cbox-border text-xs font-semibold text-cbox-muted hover:text-cbox-text"
                >
                  🧹 Clear Cache ({cacheKb} KB)
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ===================== TAB 1: PROFILE ===================== */}
        {tab === 'profile' && (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="p-3.5 rounded-2xl border border-cbox-border bg-cbox-elevated/40 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Avatar src={user.avatarUrl} name={user.primaryNickname} size="md" />
                <div>
                  <p className="text-sm font-bold text-cbox-text">{user.primaryNickname}</p>
                  <p className="text-xs text-cbox-muted">@{user.username}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={onPickAvatar} className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-cbox-border hover:border-cbox-accent">
                  Change Avatar
                </button>
                {user.avatarUrl && (
                  <button type="button" onClick={onResetAvatar} className="px-2.5 py-1.5 rounded-xl text-xs text-cbox-danger border border-cbox-danger/30">
                    Reset
                  </button>
                )}
                <button type="button" onClick={onPickBanner} className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-cbox-border hover:border-cbox-accent">
                  Change Banner
                </button>
                {user.bannerUrl && (
                  <button type="button" onClick={onResetBanner} className="px-2.5 py-1.5 rounded-xl text-xs text-cbox-danger border border-cbox-danger/30">
                    Reset
                  </button>
                )}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-cbox-muted">Username</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3.5 py-2 text-sm text-cbox-text"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-cbox-muted">Primary Nickname</label>
                <input
                  type="text"
                  value={primaryNickname}
                  onChange={(e) => setPrimaryNickname(e.target.value)}
                  required
                  className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3.5 py-2 text-sm text-cbox-text"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-cbox-muted">Alternate Nicknames</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newAlias}
                  onChange={(e) => setNewAlias(e.target.value)}
                  placeholder="Add alternate nickname…"
                  className="flex-1 rounded-xl bg-cbox-elevated border border-cbox-border px-3.5 py-2 text-sm text-cbox-text"
                />
                <button
                  type="button"
                  onClick={() => {
                    const c = newAlias.trim();
                    if (c && !alternateNicknames.includes(c)) setAlternateNicknames((p) => [...p, c]);
                    setNewAlias('');
                  }}
                  className="px-3.5 py-2 rounded-xl border border-cbox-border text-xs font-semibold text-cbox-text"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              {alternateNicknames.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {alternateNicknames.map((a) => (
                    <span key={a} className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs bg-cbox-elevated border border-cbox-border">
                      {a}
                      <button type="button" onClick={() => setAlternateNicknames((p) => p.filter((x) => x !== a))}>
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-cbox-muted">Bio</label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell friends about yourself…"
                className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3.5 py-2 text-sm text-cbox-text"
              />
            </div>

            <div className="flex justify-end">
              <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl bg-cbox-accent text-slate-950 font-bold text-xs">
                {saving ? 'Saving…' : 'Save Profile Changes'}
              </button>
            </div>
          </form>
        )}

        {/* ===================== TAB 2: THEMES (3 PERFORMANCE & EFFECT TIERS) ===================== */}
        {tab === 'themes' && (() => {
          const TIER_TABS = [
            { id: 'high', label: '⚡ Ultra Animated', sub: 'Rich effects & animations' },
            { id: 'lite', label: '✨ Lite Effects', sub: 'Subtle smooth effects' },
            { id: 'normal', label: '🔋 Normal (No FX)', sub: 'Zero animation · Best speed' },
            { id: 'All', label: '🎨 All (100)', sub: 'Browse all themes' },
          ];
          const activeTier = ['high', 'lite', 'normal', 'All'].includes(themeCategory) ? themeCategory : 'high';
          const filteredThemes = CHATTERBOX_THEMES.filter((t) => {
            const tierOk = activeTier === 'All' || t.effectTier === activeTier;
            const q = themeSearch.trim().toLowerCase();
            const qOk = !q || t.name.toLowerCase().includes(q) || t.tagline.toLowerCase().includes(q) || t.category.toLowerCase().includes(q);
            return tierOk && qOk;
          });
          return (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-cbox-muted">
                  <strong className="text-cbox-text">100 Themes</strong> divided into 3 effect levels ({filteredThemes.length} shown)
                </p>
                <div className="relative w-full sm:w-56">
                  <Search className="h-3.5 w-3.5 text-cbox-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={themeSearch}
                    onChange={(e) => setThemeSearch(e.target.value)}
                    placeholder="Search 100 themes…"
                    className="w-full rounded-xl bg-cbox-elevated border border-cbox-border pl-8 pr-3 py-1.5 text-xs text-cbox-text focus:outline-none focus:border-cbox-accent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {TIER_TABS.map((tier) => {
                  const count = tier.id === 'All' ? CHATTERBOX_THEMES.length : CHATTERBOX_THEMES.filter((t) => t.effectTier === tier.id).length;
                  const selected = activeTier === tier.id;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => setThemeCategory(tier.id)}
                      className={`p-2.5 rounded-xl border text-left transition ${
                        selected
                          ? 'bg-cbox-accent/15 border-cbox-accent ring-1 ring-cbox-accent'
                          : 'bg-cbox-elevated/50 border-cbox-border hover:bg-cbox-elevated'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-bold text-cbox-text truncate">{tier.label}</span>
                        <span className="text-[10px] font-bold text-cbox-accent">{count}</span>
                      </div>
                      <p className="text-[10px] text-cbox-muted truncate mt-0.5">{tier.sub}</p>
                    </button>
                  );
                })}
              </div>


              <div className="p-3.5 rounded-2xl border border-cbox-border bg-cbox-elevated/40 space-y-3">
                <p className="text-xs font-bold text-cbox-text">Apple Glass Appearance Controls (CB2.5)</p>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-cbox-muted">Accent:</span>
                  {[
                    { id: '', label: 'Theme', color: '#007aff' },
                    { id: 'cobalt', label: 'Cobalt', color: '#007aff' },
                    { id: 'rose', label: 'Rose', color: '#e11d48' },
                    { id: 'emerald', label: 'Emerald', color: '#10b981' },
                    { id: 'violet', label: 'Violet', color: '#7c3aed' },
                    { id: 'amber', label: 'Amber', color: '#d97706' },
                  ].map((ac) => (
                    <button
                      key={ac.label}
                      type="button"
                      onClick={() => {
                        if (ac.id) {
                          localStorage.setItem('cbox_accent', ac.id);
                          document.documentElement.setAttribute('data-accent', ac.id);
                        } else {
                          localStorage.removeItem('cbox_accent');
                          document.documentElement.removeAttribute('data-accent');
                        }
                        onNotify(`Accent set to ${ac.label}!`, 'success');
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-full border border-cbox-border bg-cbox-surface text-[10px] font-bold text-cbox-text"
                    >
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: ac.color }} />
                      {ac.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-cbox-muted">Size:</span>
                    {(['compact', 'comfortable', 'large'] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          localStorage.setItem('cbox_density', d);
                          document.documentElement.setAttribute('data-density', d);
                          onNotify(`UI density: ${d}`, 'info');
                        }}
                        className="px-2 py-1 rounded-lg border border-cbox-border bg-cbox-surface text-[10px] font-bold capitalize text-cbox-text"
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = localStorage.getItem('cbox_battery_saver') !== 'true';
                      localStorage.setItem('cbox_battery_saver', next ? 'true' : 'false');
                      document.documentElement.setAttribute('data-battery-saver', next ? 'true' : 'false');
                      onNotify(next ? 'Battery Saver ON (Animations paused)' : 'Battery Saver OFF', 'info');
                    }}
                    className="px-2.5 py-1 rounded-lg border border-cbox-border bg-cbox-surface text-[10px] font-bold text-cbox-text"
                  >
                    🔋 Toggle Battery Saver
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-[340px] overflow-y-auto pr-1">
                {filteredThemes.map((t) => {
                  const active = themeKey === t.key;
                  const tierBadge = t.effectTier === 'high' ? '⚡' : t.effectTier === 'lite' ? '✨' : '🔋';
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => handleSelectTheme(t.key)}
                      className={`p-2.5 rounded-2xl border text-left transition hover:scale-[1.02] active:scale-[0.98] ${
                        active
                          ? 'border-cbox-accent bg-cbox-accent/15 ring-1 ring-cbox-accent'
                          : 'border-cbox-border bg-cbox-elevated/50 hover:bg-cbox-elevated'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-base">{t.emoji}</span>
                        <div className="flex items-center gap-1">
                          <span className="text-[10px]" title={t.effectTier}>{tierBadge}</span>
                          <div className="flex -space-x-1">
                            {t.swatch.map((hex, i) => (
                              <span key={i} style={{ backgroundColor: hex }} className="h-3.5 w-3.5 rounded-full border border-white/30" />
                            ))}
                          </div>
                        </div>
                      </div>
                      <p className="text-[11px] font-bold text-cbox-text truncate">{t.name}</p>
                      <p className="text-[10px] text-cbox-muted truncate">{t.tagline}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* ===================== TAB 3: PRIVACY ===================== */}
        {tab === 'privacy' && (
          <div className="space-y-5">
            <div className="space-y-2.5">
              <label className="flex items-center justify-between p-3.5 rounded-2xl border border-cbox-border bg-cbox-elevated/40 text-xs cursor-pointer">
                <div>
                  <p className="font-semibold text-cbox-text">Private Profile</p>
                  <p className="text-[11px] text-cbox-muted">Only approved friends can view your posts</p>
                </div>
                <input type="checkbox" checked={isPrivateProfile} onChange={(e) => handlePrivacyToggle('isPrivateProfile', e.target.checked)} className="h-4 w-4 accent-cbox-accent" />
              </label>

              <label className="flex items-center justify-between p-3.5 rounded-2xl border border-cbox-border bg-cbox-elevated/40 text-xs cursor-pointer">
                <div>
                  <p className="font-semibold text-cbox-text">Hide Online Status</p>
                  <p className="text-[11px] text-cbox-muted">Appear offline to other users</p>
                </div>
                <input type="checkbox" checked={hideOnlineStatus} onChange={(e) => handlePrivacyToggle('hideOnlineStatus', e.target.checked)} className="h-4 w-4 accent-cbox-accent" />
              </label>

              <label className="flex items-center justify-between p-3.5 rounded-2xl border border-cbox-border bg-cbox-elevated/40 text-xs cursor-pointer">
                <div>
                  <p className="font-semibold text-cbox-text">Disable Read Receipts</p>
                  <p className="text-[11px] text-cbox-muted">Turn off blue ticks when reading messages</p>
                </div>
                <input type="checkbox" checked={disableReadReceipts} onChange={(e) => handlePrivacyToggle('disableReadReceipts', e.target.checked)} className="h-4 w-4 accent-cbox-accent" />
              </label>

              <div className="flex items-center justify-between p-3.5 rounded-2xl border border-cbox-border bg-cbox-elevated/40 text-xs">
                <span className="flex items-center gap-2 font-semibold text-cbox-text">
                  <Bell className="h-4 w-4 text-cbox-accent" /> Browser Push Notifications
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    if ('Notification' in window && (await Notification.requestPermission()) === 'granted') {
                      setPushEnabled(true);
                      onNotify('Notifications enabled!', 'success');
                    }
                  }}
                  className="px-3.5 py-1.5 rounded-xl border border-cbox-accent text-cbox-accent font-semibold"
                >
                  {pushEnabled ? 'Enabled' : 'Enable'}
                </button>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-cbox-border">
              <h3 className="text-xs font-bold uppercase tracking-wider text-cbox-muted flex items-center gap-1.5">
                <UserX className="h-4 w-4" /> Blocked Users ({blockedUsers.length})
              </h3>
              {blockedUsers.length === 0 ? (
                <p className="text-xs text-cbox-muted">You haven't blocked anyone.</p>
              ) : (
                blockedUsers.map((b) => (
                  <div key={b.id} className="flex items-center justify-between p-2.5 rounded-xl border border-cbox-border text-xs">
                    <div className="flex items-center gap-2">
                      <Avatar src={b.user.avatarUrl} name={b.user.primaryNickname} size="sm" />
                      <span>{b.user.primaryNickname} (@{b.user.username})</span>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/friends/blocks/${b.user.id}`, { method: 'DELETE' });
                        setBlockedUsers((p) => p.filter((x) => x.user.id !== b.user.id));
                      }}
                      className="px-2.5 py-1 rounded-lg border border-cbox-border font-semibold"
                    >
                      Unblock
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ===================== TAB 4: SECURITY ===================== */}
        {tab === 'security' && (
          <div className="space-y-5">
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="p-4 rounded-2xl border border-cbox-violet/35 bg-cbox-violet/5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-cbox-text flex items-center gap-1.5">
                    <Lock className="h-4 w-4 text-cbox-violet" /> Secret Mode PIN
                  </span>
                  <span className="text-[10px] font-semibold text-cbox-success">{user.hasSecretPin ? 'Active' : 'Off'}</span>
                </div>
                <form onSubmit={handleSaveSecretPin} className="flex gap-1.5">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={secretPin}
                    onChange={(e) => setSecretPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="4–6 digit PIN"
                    className="flex-1 min-w-0 rounded-xl bg-cbox-surface border border-cbox-border px-3 py-1.5 text-xs tracking-widest text-cbox-text"
                  />
                  <button type="submit" disabled={savingPin || secretPin.length < 4} className="px-3 py-1.5 rounded-xl bg-cbox-violet text-white text-xs font-semibold disabled:opacity-40">
                    Save
                  </button>
                </form>
              </div>

              <div className="p-4 rounded-2xl border border-cbox-accent/35 bg-cbox-accent/5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-cbox-text flex items-center gap-1.5">
                    <Smartphone className="h-4 w-4 text-cbox-accent" /> 2FA Authenticator
                  </span>
                  <span className="text-[10px] font-semibold text-cbox-accent">{user.totpEnabled ? 'Enabled' : 'Off'}</span>
                </div>
                {user.totpEnabled ? (
                  <button type="button" disabled={totpBusy} onClick={handleDisable2fa} className="w-full py-1.5 rounded-xl border border-cbox-danger/40 text-cbox-danger text-xs font-semibold">
                    Disable 2FA
                  </button>
                ) : totpSecret ? (
                  <form onSubmit={handleEnable2fa} className="space-y-2">
                    <p className="text-[10px] text-cbox-muted break-all">
                      Key: <strong className="font-mono text-cbox-text">{totpSecret}</strong>
                    </p>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                        placeholder="6-digit code"
                        className="flex-1 min-w-0 rounded-xl bg-cbox-surface border border-cbox-border px-2.5 py-1.5 text-xs font-mono text-cbox-text"
                      />
                      <button type="submit" disabled={totpBusy} className="px-3 py-1.5 rounded-xl bg-cbox-accent text-slate-950 text-xs font-semibold">
                        Verify
                      </button>
                    </div>
                  </form>
                ) : (
                  <button type="button" disabled={totpBusy} onClick={handleStart2fa} className="w-full py-1.5 rounded-xl bg-cbox-accent text-slate-950 text-xs font-semibold">
                    Setup 2FA TOTP
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-cbox-border">
              <h3 className="text-xs font-bold uppercase tracking-wider text-cbox-muted">Change Password</h3>
              <form onSubmit={handleChangePassword} className="grid sm:grid-cols-3 gap-2">
                <input type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="Current password" className="rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text" />
                <input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password (8+)" className="rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text" />
                <button type="submit" disabled={changingPassword} className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-cbox-accent text-slate-950 text-xs font-bold">
                  <KeyRound className="h-3.5 w-3.5" /> Update
                </button>
              </form>
            </div>

            <div className="space-y-2 pt-2 border-t border-cbox-border">
              <h3 className="text-xs font-bold uppercase tracking-wider text-cbox-muted">
                Active Sessions ({sessions.length})
                {sessions.length > 1 && (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch('/api/profile/me/sessions/others', { method: 'DELETE' }).catch(() => {});
                      setSessions((prev) => prev.filter((s) => s.isCurrent));
                      onNotify('Logged out of all other devices! 🔒', 'success');
                    }}
                    className="ml-2 px-2.5 py-0.5 rounded-full bg-cbox-danger/15 text-cbox-danger text-[10px] font-bold"
                  >
                    Log Out Other Devices
                  </button>
                )}
              </h3>
              {sessions.filter((s) => !s.isCurrent).length === 0 ? (
                <p className="text-xs text-cbox-muted">Only this device is currently signed in.</p>
              ) : (
                sessions.filter((s) => !s.isCurrent).map((s) => (
                  <div key={s.id} className="flex items-center justify-between p-2.5 rounded-xl border border-cbox-border text-xs">
                    <span className="truncate text-cbox-muted">{s.userAgent || 'Other device'}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/auth/sessions/${s.id}`, { method: 'DELETE' });
                        setSessions((p) => p.filter((x) => x.id !== s.id));
                      }}
                      className="text-cbox-danger p-1"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ===================== TAB 5: DEVELOPER ===================== */}
        {tab === 'developer' && (
          <div className="p-5 rounded-2xl border border-cbox-violet/40 bg-cbox-violet/10 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-cbox-text flex items-center gap-2">
                <Terminal className="h-4 w-4 text-cbox-violet" /> Developer Control Access
              </span>
              {user.role === 'DEVELOPER' ? (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-cbox-success/15 text-cbox-success">
                  <ShieldCheck className="h-3.5 w-3.5" /> Active
                </span>
              ) : (
                <span className="text-xs font-semibold text-cbox-muted">Locked</span>
              )}
            </div>
            {user.role === 'DEVELOPER' ? (
              <p className="text-xs text-cbox-muted leading-relaxed">
                Developer Control is unlocked on your account! Open the <strong>Developer Control</strong> tab from the main navigation to host official Events, broadcast announcements, tune Safety Filters, and manage platform flags.
              </p>
            ) : (
              <form onSubmit={handleUnlockDeveloperControl} className="space-y-3">
                <p className="text-xs text-cbox-muted">
                  Enter your 8-character server-verified Developer Code to unlock the Developer Control dashboard.
                </p>
                <div className="flex gap-2">
                  <input
                    type="password"
                    maxLength={32}
                    value={devCodeInput}
                    onChange={(e) => setDevCodeInput(e.target.value)}
                    placeholder="Enter 8-character Developer Code"
                    className="flex-1 rounded-xl bg-cbox-surface border border-cbox-border px-3.5 py-2 text-xs font-mono tracking-wider text-cbox-text"
                  />
                  <button
                    type="submit"
                    disabled={verifyingDevCode || !devCodeInput.trim()}
                    className="px-4 py-2 rounded-xl bg-cbox-violet text-white text-xs font-bold disabled:opacity-40"
                  >
                    {verifyingDevCode ? 'Verifying…' : 'Unlock'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* ===================== TAB 6: FEEDBACK ===================== */}
        {tab === 'feedback' && (
          <form onSubmit={handleSendFeedback} className="space-y-3.5">
            <p className="text-xs text-cbox-muted">
              Spot a bug or want a new feature? Send a direct note to the Chatterbox Developer Control Inbox.
            </p>
            <select
              value={fbCategory}
              onChange={(e) => setFbCategory(e.target.value)}
              className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3.5 py-2 text-xs font-semibold text-cbox-text"
            >
              <option value="Feature Request">Feature Request</option>
              <option value="Bug Report">Bug Report</option>
              <option value="Safety Concern">Safety Concern</option>
              <option value="General Feedback">General Feedback</option>
            </select>
            <textarea
              rows={3}
              required
              minLength={5}
              maxLength={600}
              value={fbMessage}
              onChange={(e) => setFbMessage(e.target.value)}
              placeholder="Write your feedback or bug details…"
              className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3.5 py-2 text-sm text-cbox-text"
            />
            <button
              type="submit"
              disabled={sendingFb || fbMessage.trim().length < 5}
              className="px-5 py-2 rounded-xl bg-cbox-accent text-slate-950 font-bold text-xs disabled:opacity-40"
            >
              {sendingFb ? 'Sending…' : 'Send to Developer Control'}
            </button>
          </form>
        )}

        {/* Footer: Always-Accessible Log Out */}
        <div className="pt-4 border-t border-cbox-border flex justify-end">
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cbox-danger/15 text-cbox-danger font-semibold text-xs hover:bg-cbox-danger/25 transition"
          >
            <LogOut className="h-4 w-4" /> Log out
          </button>
        </div>
      </div>
    </Modal>
  );
};

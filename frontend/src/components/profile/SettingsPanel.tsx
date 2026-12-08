import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  ChevronRight,
  Database,
  EyeOff,
  HardDrive,
  Info,
  KeyRound,
  Keyboard,
  Lock,
  LogOut,
  MessageSquare,
  MessageSquarePlus,
  Mic,
  Palette,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Terminal,
  Trash2,
  User,
  UserX,
  Volume2,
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

type SettingsView =
  | 'home'
  | 'profile'
  | 'security'
  | 'data'
  | 'themes'
  | 'chat'
  | 'audio'
  | 'notifications'
  | 'privacy'
  | 'storage'
  | 'developer'
  | 'shortcuts'
  | 'feedback'
  | 'about';

const DEFAULT_NOTIFS = {
  all: true,
  dmMessages: true,
  dmCalls: true,
  groupMessages: true,
  groupCalls: true,
  hubs: true,
  postsAndStories: true,
  showPreview: true,
  sound: 'crystal' as 'crystal' | 'pop' | 'bell' | 'silent',
  snoozeUntil: null as string | null,
  dndStart: '23:00',
  dndEnd: '07:00',
};

const Switch: React.FC<{ checked: boolean; onChange: () => void }> = ({ checked, onChange }) => (
  <button
    type="button"
    onClick={onChange}
    className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${checked ? 'bg-cbox-accent' : 'bg-cbox-border'}`}
  >
    <span
      className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
        checked ? 'translate-x-5' : 'translate-x-0'
      }`}
    />
  </button>
);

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
  const [view, setView] = useState<SettingsView>('home');
  const [searchQ, setSearchQ] = useState('');

  // Profile fields
  const [username, setUsername] = useState(user.username);
  const [primaryNickname, setPrimaryNickname] = useState(user.primaryNickname);
  const [alternateNicknames, setAlternateNicknames] = useState<string[]>(user.alternateNicknames);
  const [newAlias, setNewAlias] = useState('');
  const [bio, setBio] = useState(user.bio);
  const [themeKey, setThemeKey] = useState<ThemeKey>(user.themeKey || 'crystal-glass');
  const [saving, setSaving] = useState(false);

  // Appearance & Chat Preferences (localStorage persisted)
  const [accentPref, setAccentPref] = useState(() => localStorage.getItem('cbox_accent') || '');
  const [densityPref, setDensityPref] = useState(() => localStorage.getItem('cbox_density') || 'comfortable');
  const [batterySaver, setBatterySaver] = useState(() => localStorage.getItem('cbox_battery_saver') === 'true');
  const [highContrast, setHighContrast] = useState(() => localStorage.getItem('cbox_high_contrast') === 'true');
  const [enterToSend, setEnterToSend] = useState(() => localStorage.getItem('cbox_enter_send') !== 'false');
  const [dataSaver, setDataSaver] = useState(() => localStorage.getItem('cbox_data_saver') === 'true');
  const [autoPlayVoice, setAutoPlayVoice] = useState(() => localStorage.getItem('cbox_autoplay_voice') !== 'false');
  const [time24h, setTime24h] = useState(() => localStorage.getItem('cbox_time_24h') === 'true');
  const [hapticsOn, setHapticsOn] = useState(() => localStorage.getItem('cbox_haptics') !== 'false');
  const [quickReplies, setQuickReplies] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('cbox_quick_replies') || '[]');
      return Array.isArray(saved) && saved.length > 0 ? saved : ['On my way! 🚀', 'Busy right now 📞', 'Sounds awesome! 🔥', 'GG WP! 🎮'];
    } catch {
      return ['On my way! 🚀', 'Busy right now 📞', 'Sounds awesome! 🔥', 'GG WP! 🎮'];
    }
  });
  const [newQr, setNewQr] = useState('');

  // Notifications
  const [notifPrefs, setNotifPrefs] = useState<typeof DEFAULT_NOTIFS>(() => {
    try {
      return { ...DEFAULT_NOTIFS, ...JSON.parse(localStorage.getItem('cbox_notif_prefs') || '{}') };
    } catch {
      return { ...DEFAULT_NOTIFS };
    }
  });

  // Privacy & Safety
  const [isPrivateProfile, setIsPrivateProfile] = useState(Boolean(user.isPrivateProfile));
  const [hideOnlineStatus, setHideOnlineStatus] = useState(Boolean(user.hideOnlineStatus));
  const [disableReadReceipts, setDisableReadReceipts] = useState(Boolean(user.disableReadReceipts));
  const [privacyCurtain, setPrivacyCurtain] = useState(() => localStorage.getItem('cbox_privacy_curtain') === 'true');
  const [tabCloak, setTabCloak] = useState(() => localStorage.getItem('cbox_tab_cloak') || 'default');
  const [whoCanAdd, setWhoCanAdd] = useState(() => localStorage.getItem('cbox_who_add') || 'everyone');
  const [whoCanMention, setWhoCanMention] = useState(() => localStorage.getItem('cbox_who_mention') || 'everyone');
  const [mutedWords, setMutedWords] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('cbox_muted_words') || '[]'); } catch { return []; }
  });
  const [newMutedWord, setNewMutedWord] = useState('');
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserItem[]>([]);

  // Security
  const [secretPin, setSecretPin] = useState('');
  const [savingPin, setSavingPin] = useState(false);
  const [vaultLockMin, setVaultLockMin] = useState(() => localStorage.getItem('cbox_vault_lock_min') || '5');
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [totpBusy, setTotpBusy] = useState(false);
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  // Voice & Audio Mic Test
  const [micTesting, setMicTesting] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micRafRef = useRef<number | null>(null);

  // Storage, Developer & Feedback
  const [cacheKb, setCacheKb] = useState(1);
  const [devCodeInput, setDevCodeInput] = useState('');
  const [verifyingDevCode, setVerifyingDevCode] = useState(false);
  const [fbCategory, setFbCategory] = useState('Feature Request');
  const [fbMessage, setFbMessage] = useState('');
  const [sendingFb, setSendingFb] = useState(false);

  function stopMicTest() {
    if (micRafRef.current) cancelAnimationFrame(micRafRef.current);
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    setMicTesting(false);
    setMicLevel(0);
  }

  useEffect(() => {
    if (!open) {
      stopMicTest();
      setView('home');
      setSearchQ('');
      return;
    }
    setUsername(user.username);
    setPrimaryNickname(user.primaryNickname);
    setAlternateNicknames(user.alternateNicknames);
    setBio(user.bio);
    setThemeKey(user.themeKey || 'crystal-glass');
    setIsPrivateProfile(Boolean(user.isPrivateProfile));
    setHideOnlineStatus(Boolean(user.hideOnlineStatus));
    setDisableReadReceipts(Boolean(user.disableReadReceipts));

    Promise.all([
      apiFetch<{ sessions: SessionInfo[] }>('/api/auth/sessions'),
      apiFetch<{ blockedUsers: BlockedUserItem[] }>('/api/friends/blocks'),
      apiFetch<{ preferences?: typeof notifPrefs }>('/api/push/preferences').catch(() => ({ preferences: undefined })),
    ])
      .then(([sRes, bRes, nRes]) => {
        setSessions(Array.isArray(sRes.sessions) ? sRes.sessions : []);
        setBlockedUsers(Array.isArray(bRes.blockedUsers) ? bRes.blockedUsers : []);
        if (nRes?.preferences) {
          setNotifPrefs((prev) => ({ ...prev, ...nRes.preferences }));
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

  function playChime(sound: 'crystal' | 'pop' | 'bell' | 'silent') {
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

  async function startMicTest() {
    if (micTesting) {
      stopMicTest();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      setMicTesting(true);
      const loop = () => {
        analyser.getByteFrequencyData(buf);
        const avg = buf.reduce((a, b) => a + b, 0) / buf.length;
        setMicLevel(Math.min(100, Math.round(avg * 1.8)));
        micRafRef.current = requestAnimationFrame(loop);
      };
      loop();
    } catch {
      onNotify('Microphone permission denied or unavailable.', 'error');
    }
  }

  async function updateNotifPref(patch: Partial<typeof notifPrefs>) {
    const next = { ...notifPrefs, ...patch };
    setNotifPrefs(next);
    localStorage.setItem('cbox_notif_prefs', JSON.stringify(next));
    try {
      await apiFetch('/api/push/preferences', { method: 'PATCH', body: JSON.stringify(patch) });
    } catch {}
  }

  async function handleSendTestPush() {
    playChime(notifPrefs.sound);
    try {
      if ('Notification' in window) {
        if (Notification.permission === 'default') await Notification.requestPermission();
        if (Notification.permission === 'granted') {
          const reg = await navigator.serviceWorker?.getRegistration();
          const body = notifPrefs.showPreview ? 'Real Web Push Notifications are active on this device!' : 'New Chatterbox alert (preview hidden)';
          if (reg) await reg.showNotification('Chatterbox CB1.1 🔔', { body, icon: '/icons/icon-192.png' });
          else new Notification('Chatterbox CB1.1 🔔', { body });
          onNotify('Test notification sent! 🔔', 'success');
          return;
        }
      }
      onNotify('Enable browser notifications in site settings to see OS popups.', 'info');
    } catch {
      onNotify('Test notification triggered!', 'success');
    }
  }

  async function handleSelectTheme(key: ThemeKey) {
    setThemeKey(key);
    localStorage.setItem('chatterbox_theme_key', key);
    try {
      const res = await apiFetch<{ profile: SafeUser }>('/api/profile/me', {
        method: 'PATCH',
        body: JSON.stringify({ themeKey: key }),
      });
      onUserUpdated(res.profile);
      onNotify(`Theme switched to ${CHATTERBOX_THEMES.find((t) => t.key === key)?.name || key}!`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Theme update failed.', 'error');
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ profile: SafeUser }>('/api/profile/me', {
        method: 'PATCH',
        body: JSON.stringify({ username, primaryNickname, alternateNicknames, bio }),
      });
      onUserUpdated(res.profile);
      onNotify('Profile updated!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save profile.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handlePrivacyToggle(field: 'isPrivateProfile' | 'hideOnlineStatus' | 'disableReadReceipts', value: boolean) {
    if (field === 'isPrivateProfile') setIsPrivateProfile(value);
    if (field === 'hideOnlineStatus') setHideOnlineStatus(value);
    if (field === 'disableReadReceipts') setDisableReadReceipts(value);
    try {
      const res = await apiFetch<{ profile: SafeUser }>('/api/profile/me', {
        method: 'PATCH',
        body: JSON.stringify({ [field]: value }),
      });
      onUserUpdated(res.profile);
      onNotify('Privacy setting saved.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  }

  async function handleSaveSecretPin(e: React.FormEvent) {
    e.preventDefault();
    setSavingPin(true);
    try {
      await apiFetch('/api/auth/secret-pin', { method: 'POST', body: JSON.stringify({ pin: secretPin }) });
      setSecretPin('');
      onNotify('Secret Vault PIN saved!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Invalid PIN (use 4-6 digits).', 'error');
    } finally {
      setSavingPin(false);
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
      onNotify('Password changed successfully!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Password change failed.', 'error');
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleSetupTotp() {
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

  async function handleVerifyTotp(e: React.FormEvent) {
    e.preventDefault();
    setTotpBusy(true);
    try {
      await apiFetch('/api/auth/2fa/verify', { method: 'POST', body: JSON.stringify({ code: totpCode }) });
      setTotpSecret(null);
      setTotpCode('');
      onNotify('2FA Authenticator enabled! 🛡️', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Invalid 6-digit code.', 'error');
    } finally {
      setTotpBusy(false);
    }
  }

  async function handleVerifyDevCode(e: React.FormEvent) {
    e.preventDefault();
    setVerifyingDevCode(true);
    try {
      const res = await apiFetch<{ user: SafeUser }>('/api/developer/verify-code', {
        method: 'POST',
        body: JSON.stringify({ code: devCodeInput }),
      });
      onUserUpdated(res.user);
      setDevCodeInput('');
      onNotify('Developer Control unlocked!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Invalid developer code.', 'error');
    } finally {
      setVerifyingDevCode(false);
    }
  }

  async function handleSendFeedback(e: React.FormEvent) {
    e.preventDefault();
    if (!fbMessage.trim()) return;
    setSendingFb(true);
    try {
      await apiFetch('/api/developer/feedback', {
        method: 'POST',
        body: JSON.stringify({ category: fbCategory, message: fbMessage.trim() }),
      });
      setFbMessage('');
      onNotify('Feedback sent to Developer Control!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not send feedback.', 'error');
    } finally {
      setSendingFb(false);
    }
  }

  const menuSections: Array<{
    title: string;
    items: Array<{ id: SettingsView; label: string; sub: string; icon: React.ReactNode; tone: string; badge?: string }>;
  }> = [
    {
      title: 'YOUR ACCOUNT',
      items: [
        { id: 'profile', label: 'Edit Profile & Media', sub: 'Avatar, banner, username & bio', icon: <User className="h-4 w-4" />, tone: 'bg-sky-500/15 text-sky-500' },
        { id: 'security', label: 'Password & Security', sub: 'Password, 2FA, Vault PIN & devices', icon: <Lock className="h-4 w-4" />, tone: 'bg-indigo-500/15 text-indigo-500' },
        { id: 'data', label: 'Account Data & Backup', sub: 'JSON export & Python PNG card', icon: <Database className="h-4 w-4" />, tone: 'bg-emerald-500/15 text-emerald-500' },
      ],
    },
    {
      title: 'APPEARANCE & MEDIA',
      items: [
        { id: 'themes', label: 'Themes & Animations', sub: '11 animated themes, accent & size', icon: <Palette className="h-4 w-4" />, tone: 'bg-fuchsia-500/15 text-fuchsia-500', badge: `${CHATTERBOX_THEMES.length} themes` },
        { id: 'chat', label: 'Chat & Media', sub: 'Enter send, Data Saver, Quick Replies', icon: <MessageSquare className="h-4 w-4" />, tone: 'bg-cbox-accent/15 text-cbox-accent' },
        { id: 'audio', label: 'Voice & Audio Test', sub: 'Microphone level & speaker check', icon: <Mic className="h-4 w-4" />, tone: 'bg-violet-500/15 text-violet-500' },
      ],
    },
    {
      title: 'NOTIFICATIONS & PRIVACY',
      items: [
        { id: 'notifications', label: 'Notifications', sub: 'Push alerts, calls, groups, DND', icon: <Bell className="h-4 w-4" />, tone: 'bg-amber-500/15 text-amber-500', badge: notifPrefs.all ? 'ON' : 'OFF' },
        { id: 'privacy', label: 'Privacy & Safety', sub: 'Private profile, Curtain, cloak, blocks', icon: <EyeOff className="h-4 w-4" />, tone: 'bg-rose-500/15 text-rose-500' },
        { id: 'storage', label: 'Storage & Cache', sub: `Cached data (${cacheKb} KB) & reset`, icon: <HardDrive className="h-4 w-4" />, tone: 'bg-cyan-500/15 text-cyan-500' },
      ],
    },
    {
      title: 'MORE & APP INFO',
      items: [
        { id: 'developer', label: 'Developer Access', sub: 'Verify developer key & tools', icon: <Terminal className="h-4 w-4" />, tone: 'bg-purple-500/15 text-purple-500' },
        { id: 'shortcuts', label: 'Keyboard Shortcuts', sub: 'Desktop navigation cheat sheet', icon: <Keyboard className="h-4 w-4" />, tone: 'bg-slate-500/15 text-cbox-muted' },
        { id: 'feedback', label: 'Send Feedback', sub: 'Suggest features or improvements', icon: <MessageSquarePlus className="h-4 w-4" />, tone: 'bg-teal-500/15 text-teal-500' },
        { id: 'about', label: 'About Chatterbox CB1.1', sub: 'Version info & force PWA update', icon: <Info className="h-4 w-4" />, tone: 'bg-sky-500/15 text-sky-500' },
      ],
    },
  ];

  const viewTitles: Record<SettingsView, string> = {
    home: 'Settings',
    profile: 'Edit Profile',
    security: 'Password & Security',
    data: 'Account Data & Backup',
    themes: 'Themes & Animations',
    chat: 'Chat & Media',
    audio: 'Voice & Audio Test',
    notifications: 'Notifications',
    privacy: 'Privacy & Safety',
    storage: 'Storage & Cache',
    developer: 'Developer Access',
    shortcuts: 'Keyboard Shortcuts',
    feedback: 'Send Feedback',
    about: 'About Chatterbox CB1.1',
  };

  return (
    <Modal open={open} onClose={onClose} title={view === 'home' ? 'Chatterbox Settings' : viewTitles[view]} maxWidthClass="max-w-lg">
      <div className="space-y-4">
        {/* Clean Back Header when inside a sub-page */}
        {view !== 'home' && (
          <button
            type="button"
            onClick={() => { stopMicTest(); setView('home'); }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-cbox-elevated/80 border border-cbox-border/70 text-xs font-bold text-cbox-accent hover:opacity-90 transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Settings
          </button>
        )}

        {/* ===================== HOME: INSTAGRAM-STYLE VERTICAL SCROLL LIST ===================== */}
        {view === 'home' && (
          <div className="space-y-4">
            <div className="relative">
              <Search className="h-4 w-4 text-cbox-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Search settings…"
                className="w-full pl-10 pr-4 py-2.5 rounded-full bg-cbox-elevated/80 border border-cbox-border/70 text-xs text-cbox-text focus:outline-none focus:border-cbox-accent"
              />
            </div>

            {menuSections.map((sec) => {
              const q = searchQ.trim().toLowerCase();
              const filtered = sec.items.filter(
                (it) => !q || it.label.toLowerCase().includes(q) || it.sub.toLowerCase().includes(q)
              );
              if (filtered.length === 0) return null;
              return (
                <div key={sec.title} className="space-y-1.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-cbox-muted px-2">{sec.title}</p>
                  <div className="rounded-3xl cb-bento-card overflow-hidden divide-y divide-cbox-border/45">
                    {filtered.map((it) => (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() => setView(it.id)}
                        className="w-full px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-cbox-surface/65 transition text-left"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 ${it.tone}`}>
                            {it.icon}
                          </span>
                          <div className="min-w-0">
                            <p className="text-[13px] font-bold text-cbox-text truncate">{it.label}</p>
                            <p className="text-[11px] text-cbox-muted truncate">{it.sub}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {it.badge && (
                            <span className="px-2 py-0.5 rounded-full bg-cbox-accent/15 text-cbox-accent text-[10px] font-extrabold">
                              {it.badge}
                            </span>
                          )}
                          <ChevronRight className="h-4 w-4 text-cbox-muted" />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              onClick={onLogout}
              className="w-full py-3 rounded-3xl bg-cbox-danger/10 border border-cbox-danger/25 text-cbox-danger text-xs font-extrabold flex items-center justify-center gap-2 hover:bg-cbox-danger/15 transition"
            >
              <LogOut className="h-4 w-4" /> Log Out
            </button>
          </div>
        )}

        {/* ===================== THEMES & ANIMATIONS (11 CURATED THEMES) ===================== */}
        {view === 'themes' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5">
              {CHATTERBOX_THEMES.map((t) => {
                const active = themeKey === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => handleSelectTheme(t.key)}
                    style={{ background: `linear-gradient(135deg, ${t.swatch[0]} 0%, ${t.swatch[1]} 55%, ${t.swatch[2]} 100%)` }}
                    className={`relative p-3.5 rounded-2xl text-left border transition hover:scale-[1.02] ${
                      active ? 'ring-2 ring-cbox-accent border-white shadow-md' : 'border-cbox-border/60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-lg">{t.emoji}</span>
                      {active && (
                        <span className="px-2 py-0.5 rounded-full bg-white/90 text-slate-900 text-[9px] font-black">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <p className={`mt-2 text-xs font-extrabold ${t.isDark ? 'text-white' : 'text-slate-900'}`}>
                      {t.name}
                    </p>
                    <p className={`text-[10px] line-clamp-1 ${t.isDark ? 'text-white/80' : 'text-slate-700'}`}>
                      {t.tagline}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="rounded-3xl cb-bento-card p-4 space-y-3">
              <div>
                <p className="text-[11px] font-bold uppercase text-cbox-muted mb-2">Accent Override</p>
                <div className="flex items-center gap-2 flex-wrap">
                  {[
                    { id: '', label: 'Theme', cls: 'bg-cbox-elevated border border-cbox-border text-cbox-text' },
                    { id: 'cobalt', label: 'Cobalt', cls: 'bg-[#007aff] text-white' },
                    { id: 'rose', label: 'Rose', cls: 'bg-rose-500 text-white' },
                    { id: 'emerald', label: 'Emerald', cls: 'bg-emerald-500 text-white' },
                    { id: 'violet', label: 'Violet', cls: 'bg-violet-600 text-white' },
                    { id: 'amber', label: 'Amber', cls: 'bg-amber-500 text-slate-950' },
                  ].map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        setAccentPref(a.id);
                        if (a.id) {
                          localStorage.setItem('cbox_accent', a.id);
                          document.documentElement.setAttribute('data-accent', a.id);
                        } else {
                          localStorage.removeItem('cbox_accent');
                          document.documentElement.removeAttribute('data-accent');
                        }
                      }}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold ${a.cls} ${accentPref === a.id ? 'ring-2 ring-offset-1 ring-cbox-text' : 'opacity-80'}`}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-bold uppercase text-cbox-muted mb-2">Text Size</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['compact', 'comfortable', 'large'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => {
                        setDensityPref(sz);
                        localStorage.setItem('cbox_density', sz);
                        document.documentElement.setAttribute('data-density', sz);
                      }}
                      className={`py-1.5 rounded-full text-xs font-bold capitalize border ${
                        densityPref === sz ? 'cb-cobalt-bubble border-transparent' : 'border-cbox-border text-cbox-muted'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <div>
                  <p className="text-xs font-bold text-cbox-text">Battery Saver (Disable FX)</p>
                  <p className="text-[11px] text-cbox-muted">Pause animations for maximum battery</p>
                </div>
                <Switch
                  checked={batterySaver}
                  onChange={() => {
                    const next = !batterySaver;
                    setBatterySaver(next);
                    localStorage.setItem('cbox_battery_saver', next ? 'true' : 'false');
                    document.documentElement.setAttribute('data-battery-saver', next ? 'true' : 'false');
                  }}
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <div>
                  <p className="text-xs font-bold text-cbox-text">High-Contrast Glass</p>
                  <p className="text-[11px] text-cbox-muted">Stronger card borders & sharper legibility</p>
                </div>
                <Switch
                  checked={highContrast}
                  onChange={() => {
                    const next = !highContrast;
                    setHighContrast(next);
                    localStorage.setItem('cbox_high_contrast', next ? 'true' : 'false');
                    document.documentElement.setAttribute('data-high-contrast', next ? 'true' : 'false');
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* ===================== NOTIFICATIONS ===================== */}
        {view === 'notifications' && (
          <div className="space-y-3.5">
            <div className="p-4 rounded-3xl cb-bento-card flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-extrabold text-cbox-text">All Notifications</p>
                <p className="text-[11px] text-cbox-muted">Real Web Push & in-app alerts (Default ON)</p>
              </div>
              <Switch checked={notifPrefs.all} onChange={() => updateNotifPref({ all: !notifPrefs.all })} />
            </div>

            <div className={`rounded-3xl cb-bento-card divide-y divide-cbox-border/45 overflow-hidden ${notifPrefs.all ? '' : 'opacity-45 pointer-events-none'}`}>
              {[
                { key: 'dmMessages' as const, label: '1:1 Messages' },
                { key: 'dmCalls' as const, label: '1:1 Voice & Video Calls' },
                { key: 'groupMessages' as const, label: 'Group Messages' },
                { key: 'groupCalls' as const, label: 'Group / Hub VC Calls' },
                { key: 'hubs' as const, label: 'Hubs / Communities' },
                { key: 'postsAndStories' as const, label: 'Posts, Likes & Story Replies' },
                { key: 'showPreview' as const, label: 'Show Message Preview on Lock Screen' },
              ].map((r) => (
                <div key={r.key} className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-cbox-text">{r.label}</span>
                  <Switch checked={Boolean(notifPrefs[r.key])} onChange={() => updateNotifPref({ [r.key]: !notifPrefs[r.key] })} />
                </div>
              ))}
            </div>

            <div className="rounded-3xl cb-bento-card p-3.5 space-y-3">
              <div>
                <p className="text-[11px] font-bold uppercase text-cbox-muted mb-1.5">Notification Sound</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['crystal', 'pop', 'bell', 'silent'] as const).map((snd) => (
                    <button
                      key={snd}
                      type="button"
                      onClick={() => { updateNotifPref({ sound: snd }); playChime(snd); }}
                      className={`py-1.5 rounded-full text-[11px] font-bold capitalize border ${notifPrefs.sound === snd ? 'cb-cobalt-bubble border-transparent' : 'border-cbox-border text-cbox-muted'}`}
                    >
                      {snd}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="space-y-1">
                  <span className="text-[10px] font-bold uppercase text-cbox-muted">Quiet Hours Start</span>
                  <input type="time" value={notifPrefs.dndStart} onChange={(e) => updateNotifPref({ dndStart: e.target.value })} className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-2.5 py-1.5 text-xs text-cbox-text" />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-bold uppercase text-cbox-muted">Quiet Hours End</span>
                  <input type="time" value={notifPrefs.dndEnd} onChange={(e) => updateNotifPref({ dndEnd: e.target.value })} className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-2.5 py-1.5 text-xs text-cbox-text" />
                </label>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-bold uppercase text-cbox-muted mr-1">Snooze:</span>
                {[{ l: 'Off', m: 0 }, { l: '15m', m: 15 }, { l: '1h', m: 60 }, { l: '8h', m: 480 }].map((s) => (
                  <button
                    key={s.l}
                    type="button"
                    onClick={() => {
                      updateNotifPref({ snoozeUntil: s.m > 0 ? new Date(Date.now() + s.m * 60000).toISOString() : null });
                      onNotify(s.m > 0 ? `Snoozed for ${s.l}` : 'Snooze cleared', 'info');
                    }}
                    className="px-2.5 py-1 rounded-full border border-cbox-border text-[11px] font-semibold text-cbox-text hover:border-cbox-accent"
                  >
                    {s.l}
                  </button>
                ))}
              </div>
            </div>

            <button type="button" onClick={handleSendTestPush} className="w-full py-2.5 rounded-full cb-cobalt-bubble text-xs font-bold shadow-sm">
              🔔 Send Test Notification
            </button>
          </div>
        )}

        {/* ===================== EDIT PROFILE ===================== */}
        {view === 'profile' && (
          <form onSubmit={handleSaveProfile} className="space-y-3.5">
            <div className="p-3.5 rounded-3xl cb-bento-card flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Avatar src={user.avatarUrl} name={user.primaryNickname} size="md" />
                <div>
                  <p className="text-sm font-bold text-cbox-text">{user.primaryNickname}</p>
                  <p className="text-xs text-cbox-muted">@{user.username}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={onPickAvatar} className="px-3 py-1.5 rounded-full text-xs font-semibold border border-cbox-border">Avatar</button>
                {user.avatarUrl && <button type="button" onClick={onResetAvatar} className="px-2.5 py-1.5 rounded-full text-xs text-cbox-danger border border-cbox-danger/30">Reset</button>}
                <button type="button" onClick={onPickBanner} className="px-3 py-1.5 rounded-full text-xs font-semibold border border-cbox-border">Banner</button>
                {user.bannerUrl && <button type="button" onClick={onResetBanner} className="px-2.5 py-1.5 rounded-full text-xs text-cbox-danger border border-cbox-danger/30">Reset</button>}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} required placeholder="Username" className="rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text" />
              <input type="text" value={primaryNickname} onChange={(e) => setPrimaryNickname(e.target.value)} required placeholder="Display Name" className="rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text" />
            </div>
            <textarea rows={2} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={280} placeholder="Write your bio..." className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text" />

            <div className="space-y-1.5">
              <div className="flex gap-1.5">
                <input type="text" value={newAlias} onChange={(e) => setNewAlias(e.target.value)} placeholder="Add alternate nickname..." className="flex-1 rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-1.5 text-xs text-cbox-text" />
                <button
                  type="button"
                  onClick={() => { if (newAlias.trim() && alternateNicknames.length < 6) { setAlternateNicknames([...alternateNicknames, newAlias.trim()]); setNewAlias(''); } }}
                  className="px-3 py-1.5 rounded-xl bg-cbox-accent/15 text-cbox-accent text-xs font-bold"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              {alternateNicknames.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {alternateNicknames.map((al) => (
                    <span key={al} className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cbox-elevated text-xs text-cbox-text">
                      {al}
                      <button type="button" onClick={() => setAlternateNicknames(alternateNicknames.filter((x) => x !== al))}><X className="h-3 w-3" /></button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <button type="submit" disabled={saving} className="w-full py-2.5 rounded-full cb-cobalt-bubble text-xs font-bold">
              {saving ? 'Saving…' : 'Save Profile'}
            </button>
          </form>
        )}

        {/* ===================== CHAT & MEDIA PREFERENCES ===================== */}
        {view === 'chat' && (
          <div className="space-y-3.5">
            <div className="rounded-3xl cb-bento-card divide-y divide-cbox-border/45 overflow-hidden">
              {[
                { label: 'Enter Key to Send', sub: 'Press Enter to send messages on desktop', val: enterToSend, set: (v: boolean) => { setEnterToSend(v); localStorage.setItem('cbox_enter_send', v ? 'true' : 'false'); } },
                { label: 'Data Saver Mode', sub: 'Reduce media preload on mobile data', val: dataSaver, set: (v: boolean) => { setDataSaver(v); localStorage.setItem('cbox_data_saver', v ? 'true' : 'false'); } },
                { label: 'Auto-Play Voice Notes', sub: 'Play consecutive voice notes smoothly', val: autoPlayVoice, set: (v: boolean) => { setAutoPlayVoice(v); localStorage.setItem('cbox_autoplay_voice', v ? 'true' : 'false'); } },
                { label: '24-Hour Time Format', sub: 'Show 14:30 instead of 2:30 PM', val: time24h, set: (v: boolean) => { setTime24h(v); localStorage.setItem('cbox_time_24h', v ? 'true' : 'false'); } },
                { label: 'Haptic Tap Feedback', sub: 'Subtle mobile vibration on send & react', val: hapticsOn, set: (v: boolean) => { setHapticsOn(v); localStorage.setItem('cbox_haptics', v ? 'true' : 'false'); } },
              ].map((row) => (
                <div key={row.label} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-cbox-text">{row.label}</p>
                    <p className="text-[11px] text-cbox-muted">{row.sub}</p>
                  </div>
                  <Switch checked={row.val} onChange={() => row.set(!row.val)} />
                </div>
              ))}
            </div>

            <div className="rounded-3xl cb-bento-card p-4 space-y-2.5">
              <p className="text-xs font-bold text-cbox-text">Custom Quick Replies (⚡)</p>
              <div className="flex gap-1.5">
                <input type="text" value={newQr} onChange={(e) => setNewQr(e.target.value)} placeholder="Add quick reply snippet..." className="flex-1 rounded-full bg-cbox-elevated border border-cbox-border px-3 py-1.5 text-xs text-cbox-text" />
                <button
                  type="button"
                  onClick={() => {
                    if (!newQr.trim()) return;
                    const next = [...quickReplies, newQr.trim()].slice(0, 10);
                    setQuickReplies(next);
                    localStorage.setItem('cbox_quick_replies', JSON.stringify(next));
                    setNewQr('');
                  }}
                  className="px-3.5 py-1.5 rounded-full cb-cobalt-bubble text-xs font-bold"
                >
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {quickReplies.map((qr) => (
                  <span key={qr} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-cbox-elevated border border-cbox-border text-[11px] text-cbox-text">
                    {qr}
                    <button
                      type="button"
                      onClick={() => {
                        const next = quickReplies.filter((x) => x !== qr);
                        setQuickReplies(next);
                        localStorage.setItem('cbox_quick_replies', JSON.stringify(next));
                      }}
                    >
                      <X className="h-3 w-3 text-cbox-muted" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ===================== VOICE & AUDIO TEST ===================== */}
        {view === 'audio' && (
          <div className="rounded-3xl cb-bento-card p-5 space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-cbox-text">
                <span className="flex items-center gap-1.5"><Mic className="h-4 w-4 text-cbox-accent" /> Microphone Input Level</span>
                <span className="text-cbox-accent">{micTesting ? `${micLevel}%` : 'Idle'}</span>
              </div>
              <div className="h-3 rounded-full bg-cbox-elevated overflow-hidden">
                <div className="h-full bg-gradient-to-r from-emerald-400 via-cbox-accent to-violet-500 transition-all duration-75" style={{ width: `${micLevel}%` }} />
              </div>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={startMicTest} className="flex-1 py-2.5 rounded-full cb-cobalt-bubble text-xs font-bold">
                {micTesting ? 'Stop Mic Test' : '🎙️ Start Mic Test'}
              </button>
              <button type="button" onClick={() => playChime('bell')} className="px-4 py-2.5 rounded-full border border-cbox-border text-xs font-bold text-cbox-text flex items-center gap-1.5">
                <Volume2 className="h-4 w-4 text-cbox-accent" /> Test Speaker
              </button>
            </div>
          </div>
        )}

        {/* ===================== PRIVACY & SAFETY ===================== */}
        {view === 'privacy' && (
          <div className="space-y-3.5">
            <div className="rounded-3xl cb-bento-card divide-y divide-cbox-border/45 overflow-hidden">
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div><p className="text-xs font-bold text-cbox-text">Private Profile</p><p className="text-[11px] text-cbox-muted">Only friends can view your posts</p></div>
                <Switch checked={isPrivateProfile} onChange={() => handlePrivacyToggle('isPrivateProfile', !isPrivateProfile)} />
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div><p className="text-xs font-bold text-cbox-text">Hide Online Status</p><p className="text-[11px] text-cbox-muted">Appear offline in chats</p></div>
                <Switch checked={hideOnlineStatus} onChange={() => handlePrivacyToggle('hideOnlineStatus', !hideOnlineStatus)} />
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div><p className="text-xs font-bold text-cbox-text">Disable Read Receipts</p><p className="text-[11px] text-cbox-muted">Hide blue seen ticks</p></div>
                <Switch checked={disableReadReceipts} onChange={() => handlePrivacyToggle('disableReadReceipts', !disableReadReceipts)} />
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div><p className="text-xs font-bold text-cbox-text">Privacy Curtain (Auto-Blur)</p><p className="text-[11px] text-cbox-muted">Blur screen when switching browser tabs</p></div>
                <Switch
                  checked={privacyCurtain}
                  onChange={() => {
                    const next = !privacyCurtain;
                    setPrivacyCurtain(next);
                    localStorage.setItem('cbox_privacy_curtain', next ? 'true' : 'false');
                  }}
                />
              </div>
            </div>

            <div className="rounded-3xl cb-bento-card p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-cbox-text">Tab Title Cloak</span>
                <select
                  value={tabCloak}
                  onChange={(e) => {
                    setTabCloak(e.target.value);
                    localStorage.setItem('cbox_tab_cloak', e.target.value);
                    document.title = e.target.value === 'notes' ? 'Notes' : e.target.value === 'dashboard' ? 'Dashboard' : 'Chatterbox CB1.1';
                    onNotify('Browser tab title updated!', 'info');
                  }}
                  className="rounded-xl bg-cbox-elevated border border-cbox-border px-2.5 py-1 text-xs font-semibold text-cbox-text"
                >
                  <option value="default">Chatterbox CB1.1</option>
                  <option value="notes">Notes (Stealth)</option>
                  <option value="dashboard">Dashboard (Stealth)</option>
                </select>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-bold text-cbox-text">Who Can Add Me</span>
                <select value={whoCanAdd} onChange={(e) => { setWhoCanAdd(e.target.value); localStorage.setItem('cbox_who_add', e.target.value); }} className="rounded-xl bg-cbox-elevated border border-cbox-border px-2.5 py-1 text-xs font-semibold text-cbox-text">
                  <option value="everyone">Everyone</option>
                  <option value="mutuals">Mutual Friends Only</option>
                </select>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-bold text-cbox-text">Who Can @Mention Me</span>
                <select value={whoCanMention} onChange={(e) => { setWhoCanMention(e.target.value); localStorage.setItem('cbox_who_mention', e.target.value); }} className="rounded-xl bg-cbox-elevated border border-cbox-border px-2.5 py-1 text-xs font-semibold text-cbox-text">
                  <option value="everyone">Everyone</option>
                  <option value="friends">Friends Only</option>
                  <option value="nobody">Nobody</option>
                </select>
              </div>
            </div>

            <div className="rounded-3xl cb-bento-card p-4 space-y-2">
              <p className="text-xs font-bold text-cbox-text">Muted Feed Keywords</p>
              <div className="flex gap-1.5">
                <input type="text" value={newMutedWord} onChange={(e) => setNewMutedWord(e.target.value)} placeholder="Hide posts containing word..." className="flex-1 rounded-full bg-cbox-elevated border border-cbox-border px-3 py-1.5 text-xs text-cbox-text" />
                <button
                  type="button"
                  onClick={() => {
                    if (!newMutedWord.trim()) return;
                    const next = Array.from(new Set([...mutedWords, newMutedWord.trim().toLowerCase()]));
                    setMutedWords(next);
                    localStorage.setItem('cbox_muted_words', JSON.stringify(next));
                    setNewMutedWord('');
                  }}
                  className="px-3.5 py-1.5 rounded-full cb-cobalt-bubble text-xs font-bold"
                >
                  Mute
                </button>
              </div>
              {mutedWords.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {mutedWords.map((w) => (
                    <span key={w} className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cbox-elevated text-[11px] text-cbox-text">
                      #{w}
                      <button type="button" onClick={() => { const next = mutedWords.filter((x) => x !== w); setMutedWords(next); localStorage.setItem('cbox_muted_words', JSON.stringify(next)); }}><X className="h-3 w-3" /></button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {blockedUsers.length > 0 && (
              <div className="rounded-3xl cb-bento-card p-4 space-y-2">
                <p className="text-xs font-bold text-cbox-text flex items-center gap-1.5"><UserX className="h-3.5 w-3.5 text-cbox-danger" /> Blocked Users ({blockedUsers.length})</p>
                {blockedUsers.map((b) => (
                  <div key={b.id} className="flex items-center justify-between text-xs py-1">
                    <span className="font-semibold text-cbox-text">@{b.user.username}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/friends/blocks/${b.user.id}`, { method: 'DELETE' }).catch(() => {});
                        setBlockedUsers((prev) => prev.filter((x) => x.id !== b.id));
                        onNotify(`Unblocked @${b.user.username}`, 'info');
                      }}
                      className="text-cbox-accent font-bold"
                    >
                      Unblock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ===================== PASSWORD & SECURITY ===================== */}
        {view === 'security' && (
          <div className="space-y-3.5">
            <form onSubmit={handleChangePassword} className="rounded-3xl cb-bento-card p-4 space-y-2.5">
              <p className="text-xs font-bold text-cbox-text flex items-center gap-1.5"><KeyRound className="h-3.5 w-3.5 text-cbox-accent" /> Change Password</p>
              <input type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="Current password" className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text" />
              <input type="password" required minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password (min 6 chars)" className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text" />
              <button type="submit" disabled={changingPassword} className="px-4 py-2 rounded-full cb-cobalt-bubble text-xs font-bold">
                {changingPassword ? 'Updating…' : 'Update Password'}
              </button>
            </form>

            <form onSubmit={handleSaveSecretPin} className="rounded-3xl cb-bento-card p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-cbox-text flex items-center gap-1.5"><Lock className="h-3.5 w-3.5 text-cbox-violet" /> Secret Vault PIN</p>
                <select value={vaultLockMin} onChange={(e) => { setVaultLockMin(e.target.value); localStorage.setItem('cbox_vault_lock_min', e.target.value); }} className="rounded-lg bg-cbox-elevated border border-cbox-border px-2 py-0.5 text-[11px] text-cbox-text">
                  <option value="1">Auto-lock 1m</option>
                  <option value="5">Auto-lock 5m</option>
                  <option value="15">Auto-lock 15m</option>
                </select>
              </div>
              <div className="flex gap-2">
                <input type="password" inputMode="numeric" maxLength={6} value={secretPin} onChange={(e) => setSecretPin(e.target.value.replace(/\D/g, ''))} placeholder="4–6 digit PIN" className="flex-1 rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text" />
                <button type="submit" disabled={savingPin || secretPin.length < 4} className="px-4 py-2 rounded-full cb-cobalt-bubble text-xs font-bold">Save PIN</button>
              </div>
            </form>

            <div className="rounded-3xl cb-bento-card p-4 space-y-2.5">
              <p className="text-xs font-bold text-cbox-text flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-emerald-500" /> Two-Factor Auth (2FA TOTP)</p>
              {totpSecret ? (
                <form onSubmit={handleVerifyTotp} className="space-y-2">
                  <p className="text-[11px] font-mono bg-cbox-elevated p-2 rounded-xl text-cbox-text break-all">{totpSecret}</p>
                  <div className="flex gap-2">
                    <input type="text" maxLength={6} value={totpCode} onChange={(e) => setTotpCode(e.target.value)} placeholder="6-digit code" className="flex-1 rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-1.5 text-xs text-cbox-text" />
                    <button type="submit" disabled={totpBusy} className="px-4 py-1.5 rounded-full cb-cobalt-bubble text-xs font-bold">Verify</button>
                  </div>
                </form>
              ) : (
                <button type="button" onClick={handleSetupTotp} disabled={totpBusy} className="px-3.5 py-1.5 rounded-full border border-cbox-border text-xs font-bold text-cbox-text hover:border-cbox-accent">
                  Enable Authenticator App
                </button>
              )}
            </div>

            <div className="rounded-3xl cb-bento-card p-4 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-cbox-text flex items-center gap-1.5"><Smartphone className="h-3.5 w-3.5 text-cbox-accent" /> Active Devices ({sessions.length})</p>
                {sessions.length > 1 && (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch('/api/profile/me/sessions/others', { method: 'DELETE' }).catch(() => {});
                      setSessions((prev) => prev.filter((s) => s.isCurrent));
                      onNotify('Logged out of all other devices! 🔒', 'success');
                    }}
                    className="px-2.5 py-1 rounded-full bg-cbox-danger/15 text-cbox-danger text-[10px] font-bold"
                  >
                    Log Out Others
                  </button>
                )}
              </div>
              {sessions.map((s) => (
                <div key={s.id} className="flex items-center justify-between text-[11px] py-1 border-t border-cbox-border/40">
                  <span className="truncate text-cbox-text">{s.userAgent || 'Web Browser'}</span>
                  {s.isCurrent && <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 text-[10px] font-bold">This device</span>}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ===================== ACCOUNT DATA & BACKUP ===================== */}
        {view === 'data' && (
          <div className="rounded-3xl cb-bento-card p-4 space-y-2.5">
            <a href="/api/profile/me/stats-card.png" download className="w-full py-2.5 rounded-full cb-cobalt-bubble text-xs font-bold flex items-center justify-center gap-2">
              🪪 Download Profile Stats Card (PNG)
            </a>
            <a href="/api/profile/me/export" download className="w-full py-2.5 rounded-full border border-cbox-border text-xs font-bold text-cbox-text flex items-center justify-center gap-2 hover:border-cbox-accent">
              📦 Download Full Account Backup (JSON)
            </a>
          </div>
        )}

        {/* ===================== STORAGE & CACHE ===================== */}
        {view === 'storage' && (
          <div className="rounded-3xl cb-bento-card p-4 space-y-3">
            <p className="text-xs text-cbox-muted">Local app cache & drafts currently use <strong className="text-cbox-text">{cacheKb} KB</strong>.</p>
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem('cbox_chat_cache');
                localStorage.removeItem('cbox_friends_cache');
                setCacheKb(1);
                onNotify('App cache cleared! 🧹', 'success');
              }}
              className="w-full py-2.5 rounded-full cb-cobalt-bubble text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Trash2 className="h-3.5 w-3.5" /> Clear App Cache
            </button>
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem('cbox_accent');
                localStorage.setItem('cbox_density', 'comfortable');
                localStorage.setItem('cbox_battery_saver', 'false');
                localStorage.setItem('cbox_high_contrast', 'false');
                document.documentElement.removeAttribute('data-accent');
                document.documentElement.setAttribute('data-density', 'comfortable');
                document.documentElement.setAttribute('data-battery-saver', 'false');
                document.documentElement.setAttribute('data-high-contrast', 'false');
                handleSelectTheme('crystal-glass');
                onNotify('All UI preferences reset to Crystal Minimal!', 'success');
              }}
              className="w-full py-2.5 rounded-full border border-cbox-border text-xs font-bold text-cbox-text hover:border-cbox-danger hover:text-cbox-danger transition"
            >
              Reset All UI Preferences
            </button>
          </div>
        )}

        {/* ===================== DEVELOPER ACCESS ===================== */}
        {view === 'developer' && (
          <div className="rounded-3xl cb-bento-card p-4 space-y-3">
            {user.role === 'DEVELOPER' ? (
              <p className="text-xs font-bold text-emerald-500 flex items-center gap-1.5"><Shield className="h-4 w-4" /> Verified Developer Control Active</p>
            ) : (
              <form onSubmit={handleVerifyDevCode} className="space-y-2.5">
                <p className="text-xs text-cbox-muted">Enter your server-configured Developer Access Code to unlock Developer Control.</p>
                <input type="password" required value={devCodeInput} onChange={(e) => setDevCodeInput(e.target.value)} placeholder="Developer access code" className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text" />
                <button type="submit" disabled={verifyingDevCode} className="w-full py-2.5 rounded-full cb-cobalt-bubble text-xs font-bold">
                  {verifyingDevCode ? 'Verifying…' : 'Unlock Developer Control'}
                </button>
              </form>
            )}
          </div>
        )}

        {/* ===================== KEYBOARD SHORTCUTS ===================== */}
        {view === 'shortcuts' && (
          <div className="rounded-3xl cb-bento-card divide-y divide-cbox-border/45 overflow-hidden text-xs">
            {[
              { k: 'Ctrl + K', desc: 'Open Universal Search & Command Palette' },
              { k: 'Alt + 1', desc: 'Jump to Profile' },
              { k: 'Alt + 2', desc: 'Jump to Chat & Groups' },
              { k: 'Alt + 3', desc: 'Jump to Posts & Stories' },
              { k: 'Alt + 4', desc: 'Jump to Communities (Hubs)' },
              { k: 'Alt + 5', desc: 'Jump to Developer Control' },
            ].map((s) => (
              <div key={s.k} className="px-4 py-2.5 flex items-center justify-between">
                <span className="text-cbox-muted">{s.desc}</span>
                <kbd className="px-2 py-0.5 rounded-lg bg-cbox-elevated border border-cbox-border font-mono font-bold text-[11px] text-cbox-text">{s.k}</kbd>
              </div>
            ))}
          </div>
        )}

        {/* ===================== SEND FEEDBACK ===================== */}
        {view === 'feedback' && (
          <form onSubmit={handleSendFeedback} className="rounded-3xl cb-bento-card p-4 space-y-3">
            <select value={fbCategory} onChange={(e) => setFbCategory(e.target.value)} className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text">
              <option>Feature Request</option>
              <option>UI / Theme Suggestion</option>
              <option>Performance</option>
              <option>Other</option>
            </select>
            <textarea rows={3} required value={fbMessage} onChange={(e) => setFbMessage(e.target.value)} placeholder="Share your idea with Developer Control..." className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text" />
            <button type="submit" disabled={sendingFb} className="w-full py-2.5 rounded-full cb-cobalt-bubble text-xs font-bold">
              {sendingFb ? 'Sending…' : 'Send Feedback'}
            </button>
          </form>
        )}

        {/* ===================== ABOUT CHATTERBOX CB1.1 ===================== */}
        {view === 'about' && (
          <div className="rounded-3xl cb-bento-card p-5 text-center space-y-3">
            <Sparkles className="h-8 w-8 text-cbox-accent mx-auto" />
            <div>
              <h3 className="text-sm font-extrabold text-cbox-text">Chatterbox CB1.1</h3>
              <p className="text-xs text-cbox-muted">Apple Glass 2.0 · 11 Animated Themes · Python Intelligence Engine</p>
            </div>
            <button
              type="button"
              onClick={async () => {
                try {
                  if ('caches' in window) {
                    const keys = await caches.keys();
                    await Promise.all(keys.map((k) => caches.delete(k)));
                  }
                  const reg = await navigator.serviceWorker?.getRegistration();
                  if (reg) await reg.update();
                } catch {}
                window.location.reload();
              }}
              className="w-full py-2.5 rounded-full cb-cobalt-bubble text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Check for Updates & Force Refresh
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
};

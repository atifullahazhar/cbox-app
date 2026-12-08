import React, { useCallback, useEffect, useState } from 'react';
import type { NavSection, NotificationItem, ProfileStats, SafeUser, WhatsNewInfo } from './types';
import type { ThemeKey } from './lib/themes';
import { apiFetch } from './lib/api';
import { connectSocket, disconnectSocket, getSocket } from './lib/socket';
import { useOnlineStatus, usePwaInstall, useThemeSync } from './hooks/useAppEnvironment';
import { AppShell } from './components/layout/AppShell';
import { Toast, type ToastItem } from './components/ui/Toast';
import { LoadingSkeleton } from './components/ui/LoadingSkeleton';
import { InstallAppModal } from './components/ui/InstallAppModal';
import { ThemeAmbientCanvas } from './components/ui/ThemeAmbientCanvas';
import { CallModal, type ActiveCallState } from './components/chat/CallModal';
import { AuthScreen } from './screens/AuthScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { UserProfileModal } from './components/profile/UserProfileModal';
import { CommandPaletteModal, NotificationsModal, ReportBugModal, WhatsNewModal } from './components/ui/RankBadge';
import { ChatScreen } from './screens/ChatScreen';
import { PostsScreen } from './screens/PostsScreen';
import { CommunitiesScreen } from './screens/CommunitiesScreen';
import { DeveloperSpaceScreen } from './screens/DeveloperSpaceScreen';

class ScreenErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean; message: string }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Something went wrong.' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 rounded-3xl cb-bento-card text-center space-y-3">
          <p className="text-sm font-bold text-cbox-text">Could not display this view</p>
          <p className="text-xs text-cbox-muted">{this.state.message}</p>
          <button
            type="button"
            onClick={() => { this.setState({ hasError: false, message: '' }); window.location.reload(); }}
            className="px-4 py-2 rounded-xl bg-cbox-accent text-white text-xs font-bold"
          >
            Reload App
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export const App: React.FC = () => {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [stats, setStats] = useState<ProfileStats>({ postCount: 0, friendCount: 0 });
  const [booting, setBooting] = useState(true);
  const [activeNav, setActiveNav] = useState<NavSection>('profile');
  const [chatBadgeCount, setChatBadgeCount] = useState(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [bugModalOpen, setBugModalOpen] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [whatsNew, setWhatsNew] = useState<WhatsNewInfo | null>(null);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [confettiOn, setConfettiOn] = useState(false);
  const [maintenanceEndsAt, setMaintenanceEndsAt] = useState('');
  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const [announcement, setAnnouncement] = useState<string>('');
  const [privacyBlur, setPrivacyBlur] = useState(false);
  const [deepLinkProfile, setDeepLinkProfile] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('u');
    } catch {
      return null;
    }
  });

  const isOnline = useOnlineStatus();
  const { canInstall, isInstalled, triggerInstall } = usePwaInstall();

  useEffect(() => {
    if (!localStorage.getItem('cbox_cb26_theme_migrated')) {
      localStorage.setItem('chatterbox_theme_key', 'crystal-glass');
      localStorage.setItem('cbox_cb26_theme_migrated', '1');
    }
  }, []);

  const activeThemeKey: ThemeKey =
    ((user?.themeKey && user.themeKey !== 'midnight-neon' ? user.themeKey : null) as ThemeKey) ||
    (localStorage.getItem('chatterbox_theme_key') as ThemeKey) ||
    'crystal-glass';

  useThemeSync(activeThemeKey);

  useEffect(() => {
    const d = localStorage.getItem('cbox_density') || 'comfortable';
    const a = localStorage.getItem('cbox_accent') || '';
    const b = localStorage.getItem('cbox_battery_saver') === 'true';
    document.documentElement.setAttribute('data-density', d);
    if (a) document.documentElement.setAttribute('data-accent', a);
    document.documentElement.setAttribute('data-battery-saver', b ? 'true' : 'false');
    document.documentElement.setAttribute('data-high-contrast', localStorage.getItem('cbox_high_contrast') === 'true' ? 'true' : 'false');

    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.key === '1') setActiveNav('profile');
        else if (e.key === '2') setActiveNav('chat');
        else if (e.key === '3') setActiveNav('posts');
        else if (e.key === '4') setActiveNav('communities');
        else if (e.key === '5') setActiveNav('developer');
      }
    };
    const onBlur = () => {
      if (localStorage.getItem('cbox_privacy_curtain') === 'true') setPrivacyBlur(true);
    };
    const onFocus = () => setPrivacyBlur(false);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  useEffect(() => {
    const cloak = localStorage.getItem('cbox_tab_cloak');
    document.title = cloak === 'notes' ? 'Notes' : cloak === 'dashboard' ? 'Dashboard' : (chatBadgeCount > 0 ? `(${chatBadgeCount}) Chatterbox CB1.3` : 'Chatterbox CB1.3 — Social Chat & Communities');
    try {
      const nav = navigator as unknown as { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
      if (chatBadgeCount > 0 && nav.setAppBadge) nav.setAppBadge(chatBadgeCount).catch(() => {});
      else if (chatBadgeCount === 0 && nav.clearAppBadge) nav.clearAppBadge().catch(() => {});
    } catch {}
  }, [chatBadgeCount]);

  const notify = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const res = await apiFetch<{ user: SafeUser; stats: ProfileStats }>('/api/auth/me');
      setUser(res.user);
      setStats(res.stats);
      connectSocket();
    } catch {
      setUser(null);
      disconnectSocket();
    } finally {
      setBooting(false);
    }
  }, []);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistration().then((reg) => {
        if (!reg) return;
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          nw?.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              setUpdateReady(true);
            }
          });
        });
      }).catch(() => {});
    }
  }, []);

  useEffect(() => {
    refreshMe();
    return () => disconnectSocket();
  }, [refreshMe]);

  useEffect(() => {
    if (!user) return;
    const socket = getSocket();
    if (!socket) return;

    const onIncomingOffer = (data: {
      fromUserId: string;
      sdp: RTCSessionDescriptionInit;
      kind: 'audio' | 'video';
      callerName: string;
      callerUsername: string;
    }) => {
      setActiveCall((prev) => {
        if (prev) return prev;
        return {
          peerUserId: data.fromUserId,
          peerName: data.callerName,
          peerUsername: data.callerUsername,
          kind: data.kind,
          direction: 'incoming',
          incomingOffer: data.sdp,
        };
      });
    };

    const onNotif = (item: NotificationItem) => {
      setNotifications((prev) => [item, ...prev].slice(0, 40));
      try {
        const prefs = { all: true, dmMessages: true, dmCalls: true, groupMessages: true, groupCalls: true, hubs: true, postsAndStories: true, showPreview: true, snoozeUntil: null, ...JSON.parse(localStorage.getItem('cbox_notif_prefs') || '{}') };
        if (!prefs.all) return;
        if (prefs.snoozeUntil && new Date(prefs.snoozeUntil).getTime() > Date.now()) return;
        if ('Notification' in window && Notification.permission === 'granted') {
          const body = prefs.showPreview ? (item.body || item.title) : 'New Chatterbox notification';
          new Notification(item.title || 'Chatterbox CB1.3', { body, icon: '/icons/icon-192.png' });
        }
      } catch {}
    };
    const onPlatformState = (payload: { announcement?: string; maintenanceEndsAt?: string }) => {
      if (typeof payload.announcement === 'string') setAnnouncement(payload.announcement);
      if (typeof payload.maintenanceEndsAt === 'string') setMaintenanceEndsAt(payload.maintenanceEndsAt);
    };
    const onCelebrate = () => {
      setConfettiOn(true);
      window.setTimeout(() => setConfettiOn(false), 4500);
    };
    socket.on('call:offer', onIncomingOffer);
    socket.on('notification:new', onNotif);
    socket.on('platform:state_updated', onPlatformState);
    socket.on('platform:celebrate', onCelebrate);
    return () => {
      socket.off('call:offer', onIncomingOffer);
      socket.off('notification:new', onNotif);
      socket.off('platform:state_updated', onPlatformState);
      socket.off('platform:celebrate', onCelebrate);
    };
  }, [user?.id]);

  useEffect(() => {
    if (!user) {
      setAnnouncement('');
      return;
    }
    apiFetch<{ announcement: string; whatsNew?: WhatsNewInfo; celebrationNonce?: number; maintenanceEndsAt?: string }>('/api/developer/public-state')
      .then((res) => {
        setAnnouncement(res.announcement || '');
        setMaintenanceEndsAt(res.maintenanceEndsAt || '');
        if (res.celebrationNonce && String(res.celebrationNonce) !== localStorage.getItem('cbox_last_confetti')) {
          localStorage.setItem('cbox_last_confetti', String(res.celebrationNonce));
          setConfettiOn(true);
          window.setTimeout(() => setConfettiOn(false), 4500);
        }
        if (res.whatsNew) {
          setWhatsNew(res.whatsNew);
          const seenKey = `cbox_seen_${res.whatsNew.version}`;
          if (!localStorage.getItem(seenKey)) {
            setWhatsNewOpen(true);
            localStorage.setItem(seenKey, '1');
          }
        }
      })
      .catch(() => {});
    apiFetch<{ notifications: NotificationItem[] }>('/api/profile/me/notifications')
      .then((r) => setNotifications(r.notifications || []))
      .catch(() => {});
  }, [user?.id, activeNav]);

  useEffect(() => {
    if (activeNav === 'developer' && user?.role !== 'DEVELOPER') {
      setActiveNav('profile');
    }
  }, [activeNav, user?.role]);

  async function handleAuthenticated(loggedInUser: SafeUser) {
    setUser(loggedInUser);
    setActiveNav('profile');
    connectSocket();
    await refreshMe();
  }

  async function handleLogout() {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {}
    disconnectSocket();
    setUser(null);
    setChatBadgeCount(0);
    setActiveCall(null);
    setActiveNav('profile');
    notify('Signed out of Chatterbox.', 'info');
  }

  if (booting) {
    return (
      <div className="min-h-[100dvh] bg-cbox-bg flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <LoadingSkeleton variant="profile" />
        </div>
      </div>
    );
  }

  return (
    <>
      <ThemeAmbientCanvas themeKey={activeThemeKey} />
      {privacyBlur && (
        <div
          onClick={() => setPrivacyBlur(false)}
          className="fixed inset-0 z-[99999] bg-cbox-bg/75 backdrop-blur-2xl flex flex-col items-center justify-center gap-2 cursor-pointer"
        >
          <p className="text-lg font-extrabold text-cbox-text">🛡️ Chatterbox Privacy Curtain</p>
          <p className="text-xs text-cbox-muted">Tap anywhere to resume</p>
        </div>
      )}

      <Toast
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />

      <InstallAppModal
        open={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
        canNativeInstall={canInstall}
        isInstalled={isInstalled}
        onNativeInstall={async () => {
          const ok = await triggerInstall();
          if (ok) notify('Chatterbox installed on your device!', 'success');
        }}
      />

      {user && (
        <UserProfileModal
          username={deepLinkProfile}
          onClose={() => {
            setDeepLinkProfile(null);
            if (window.location.search.includes('u=')) {
              window.history.replaceState({}, '', window.location.pathname);
            }
          }}
          onNotify={notify}
        />
      )}

      {user && user.role !== 'DEVELOPER' && (
        <ReportBugModal
          open={bugModalOpen}
          onClose={() => setBugModalOpen(false)}
          onNotify={notify}
        />
      )}

      {user && (
        <NotificationsModal
          open={notifOpen}
          onClose={() => setNotifOpen(false)}
          notifications={notifications}
          onNavigate={setActiveNav}
          onMarkAllRead={async () => {
            await apiFetch('/api/profile/me/notifications/read-all', { method: 'POST' }).catch(() => {});
            setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
          }}
        />
      )}

      {confettiOn && (
        <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
          {Array.from({ length: 28 }).map((_, i) => (
            <span
              key={i}
              style={{
                left: `${(i * 3.7) % 100}%`,
                backgroundColor: ['#007aff', '#ec4899', '#10b981', '#f59e0b', '#8b5cf6'][i % 5],
                animation: `cbConfettiFall ${2.2 + (i % 4) * 0.5}s linear ${(i % 5) * 0.15}s forwards`,
              }}
              className="absolute -top-4 h-3 w-2 rounded-sm"
            />
          ))}
        </div>
      )}

      {user && (
        <CommandPaletteModal
          open={cmdOpen}
          onClose={() => setCmdOpen(false)}
          onNavigate={setActiveNav}
          isDeveloper={user.role === 'DEVELOPER'}
          onToggleTheme={async () => {
            const nextKey = activeThemeKey === 'midnight-glass' ? 'crystal-glass' : 'midnight-glass';
            localStorage.setItem('chatterbox_theme_key', nextKey);
            setUser((prev) => (prev ? { ...prev, themeKey: nextKey } : prev));
            await apiFetch('/api/profile/me', { method: 'PATCH', body: JSON.stringify({ themeKey: nextKey }) }).catch(() => {});
          }}
        />
      )}

      {user && (
        <WhatsNewModal open={whatsNewOpen} onClose={() => setWhatsNewOpen(false)} info={whatsNew} />
      )}

      {user && (
        <CallModal
          call={activeCall}
          currentUserName={user.primaryNickname}
          currentUsername={user.username}
          onClose={() => setActiveCall(null)}
        />
      )}

      {!user ? (
        <AuthScreen
          onAuthenticated={handleAuthenticated}
          isInstalledPwa={isInstalled}
          onOpenInstallModal={() => setInstallModalOpen(true)}
        />
      ) : (
        <div className="relative z-10">
          <AppShell
            active={activeNav}
            onNavigate={setActiveNav}
            user={user}
            pendingRequestCount={chatBadgeCount}
            isOnline={isOnline}
            isInstalledPwa={isInstalled}
            onOpenInstallModal={() => setInstallModalOpen(true)}
            onOpenBugReport={user.role !== 'DEVELOPER' ? () => setBugModalOpen(true) : undefined}
            unreadNotifications={notifications.filter((n) => !n.isRead).length}
            onOpenNotifications={() => setNotifOpen(true)}
            onOpenCommandPalette={() => setCmdOpen(true)}
            onToggleQuickTheme={async () => {
              const nextKey = activeThemeKey === 'midnight-glass' ? 'crystal-glass' : 'midnight-glass';
              localStorage.setItem('chatterbox_theme_key', nextKey);
              setUser((prev) => (prev ? { ...prev, themeKey: nextKey } : prev));
              await apiFetch('/api/profile/me', { method: 'PATCH', body: JSON.stringify({ themeKey: nextKey }) }).catch(() => {});
            }}
          >
            {updateReady && (
              <div className="mb-3 px-4 py-2.5 rounded-2xl border border-cbox-success/40 bg-cbox-success/15 text-xs font-bold text-cbox-text flex items-center justify-between gap-2">
                <span>🚀 New Chatterbox CB1.3 update ready!</span>
                <button type="button" onClick={() => window.location.reload()} className="px-3 py-1 rounded-xl bg-cbox-success text-slate-950 text-[11px] font-bold">
                  Refresh Now
                </button>
              </div>
            )}
            {maintenanceEndsAt && (
              <div className="mb-3 px-4 py-2 rounded-2xl border border-amber-400/40 bg-amber-500/15 text-xs font-bold text-cbox-text">
                🛠️ Scheduled Maintenance Notice · Ends: {new Date(maintenanceEndsAt).toLocaleString()}
              </div>
            )}
            {announcement && (
              <div className="mb-4 px-4 py-2.5 rounded-2xl border border-cbox-accent/40 bg-cbox-accent/15 text-xs font-semibold text-cbox-text flex items-center justify-between gap-2">
                <span>📢 {announcement}</span>
              </div>
            )}

            {activeNav === 'profile' && (
              <ProfileScreen
                user={user}
                stats={stats}
                onUserUpdated={setUser}
                onStatsChanged={refreshMe}
                onLogout={handleLogout}
                onNotify={notify}
              />
            )}

            <ScreenErrorBoundary>
            {activeNav === 'chat' && (
              <ChatScreen
                currentUser={user}
                isOnline={isOnline}
                onBadgeCountChange={setChatBadgeCount}
                onStartCall={(friend, kind) =>
                  setActiveCall({
                    peerUserId: friend.id,
                    peerName: friend.primaryNickname,
                    peerUsername: friend.username,
                    kind,
                    direction: 'outgoing',
                  })
                }
                onNotify={notify}
              />
            )}

            {activeNav === 'posts' && <PostsScreen onStatsChanged={refreshMe} onNotify={notify} />}

            {activeNav === 'communities' && <CommunitiesScreen currentUser={user} onNotify={notify} />}

            {activeNav === 'developer' && user.role === 'DEVELOPER' && <DeveloperSpaceScreen />}
            </ScreenErrorBoundary>
          </AppShell>
        </div>
      )}
    </>
  );
};

export default App;

import React from 'react';
import { WifiOff, Download, Bug, Bell, SunMoon } from 'lucide-react';
import type { NavSection, SafeUser } from '../../types';
import { Sidebar } from './Sidebar';
import { BottomNav } from './BottomNav';
import { CboxLogo } from '../ui/CboxLogo';

interface AppShellProps {
  active: NavSection;
  onNavigate: (section: NavSection) => void;
  user: SafeUser;
  pendingRequestCount: number;
  isOnline: boolean;
  isInstalledPwa: boolean;
  onOpenInstallModal: () => void;
  onOpenBugReport?: () => void;
  unreadNotifications?: number;
  onOpenNotifications?: () => void;
  onToggleQuickTheme?: () => void;
  onOpenCommandPalette?: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  active,
  onNavigate,
  user,
  pendingRequestCount,
  isOnline,
  isInstalledPwa,
  onOpenInstallModal,
  onOpenBugReport,
  unreadNotifications = 0,
  onOpenNotifications,
  onToggleQuickTheme,
  onOpenCommandPalette,
  children,
}) => {
  return (
    <div className="min-h-[100dvh] bg-transparent text-cbox-text flex flex-col">
      <Sidebar
        active={active}
        onNavigate={onNavigate}
        user={user}
        pendingRequestCount={pendingRequestCount}
        canInstallPwa={!isInstalledPwa}
        onInstallPwa={onOpenInstallModal}
        onOpenBugReport={onOpenBugReport}
        unreadNotifications={unreadNotifications}
        onOpenNotifications={onOpenNotifications}
        onOpenCommandPalette={onOpenCommandPalette}
      />

      <div className="md:pl-64 flex-1 flex flex-col min-w-0">
        {/* Compact Sticky Mobile Top Bar */}
        <header className="cb-mobile-topbar md:hidden sticky top-2.5 z-20 mx-3 mt-2 flex items-center justify-between gap-2 px-3.5 py-2 rounded-full cb-apple-glass-card shadow-[0_8px_28px_rgba(15,23,42,0.08)]">
          <div className="flex items-center gap-1.5"><CboxLogo size={26} /><span className="text-[11px] font-bold text-cbox-muted">CB1.1</span><span className="h-2 w-2 rounded-full bg-cbox-accent" /></div>
          <div className="flex items-center gap-1.5">
            {onToggleQuickTheme && (
              <button
                type="button"
                onClick={onToggleQuickTheme}
                title="Switch Crystal Light / Midnight Glass"
                className="h-8 w-8 rounded-full bg-cbox-surface/65 border border-cbox-border/60 text-cbox-text flex items-center justify-center hover:bg-cbox-surface/90 transition"
              >
                <SunMoon className="h-4 w-4" />
              </button>
            )}
            {onOpenNotifications && (
              <button
                type="button"
                onClick={onOpenNotifications}
                title="Notifications"
                className="relative h-8 w-8 rounded-full bg-cbox-surface/65 border border-cbox-border/60 text-cbox-text flex items-center justify-center hover:bg-cbox-surface/90 transition"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center">
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </span>
                )}
              </button>
            )}
            {user.role !== 'DEVELOPER' && onOpenBugReport && (
              <button
                type="button"
                onClick={onOpenBugReport}
                title="Report a Bug"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-400/35 text-xs font-semibold active:scale-95 transition"
              >
                <Bug className="h-3.5 w-3.5" />
                <span>Bug</span>
              </button>
            )}
            {!isInstalledPwa && (
              <button
                type="button"
                onClick={onOpenInstallModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-cbox-accent/15 text-cbox-accent border border-cbox-accent/30 text-xs font-bold active:scale-95 transition"
              >
                <Download className="h-3.5 w-3.5" />
                Install App
              </button>
            )}
          </div>
        </header>

        {!isOnline && (
          <div
            role="status"
            className="bg-cbox-warning/15 border-b border-cbox-warning/30 text-cbox-warning px-4 py-2 text-xs font-medium flex items-center justify-center gap-2"
          >
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>You are currently offline. Messages and posts require a connection to sync.</span>
          </div>
        )}

        <main className="cb-mobile-main flex-1 w-full max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 md:pb-8">
          {children}
        </main>
      </div>

      <div className="cb-mobile-bottomnav">
        <BottomNav
          active={active}
          onNavigate={onNavigate}
          user={user}
          pendingRequestCount={pendingRequestCount}
        />
      </div>
    </div>
  );
};

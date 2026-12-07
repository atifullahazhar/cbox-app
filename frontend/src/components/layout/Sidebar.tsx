import React from 'react';
import { User, MessageCircle, Images, Compass, Terminal, Download, Bug, Bell, Search } from 'lucide-react';
import type { NavSection, SafeUser } from '../../types';
import { CboxLogo } from '../ui/CboxLogo';
import { Avatar } from '../ui/Avatar';

interface SidebarProps {
  active: NavSection;
  onNavigate: (section: NavSection) => void;
  user: SafeUser;
  pendingRequestCount: number;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
  onOpenBugReport?: () => void;
  unreadNotifications?: number;
  onOpenNotifications?: () => void;
  onOpenCommandPalette?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  active,
  onNavigate,
  user,
  pendingRequestCount,
  canInstallPwa,
  onInstallPwa,
  onOpenBugReport,
  unreadNotifications = 0,
  onOpenNotifications,
  onOpenCommandPalette,
}) => {
  const isDeveloper = user.role === 'DEVELOPER';

  const items: Array<{ id: NavSection; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'profile', label: 'Profile', icon: <User className="h-5 w-5" /> },
    {
      id: 'chat',
      label: 'Chat',
      icon: <MessageCircle className="h-5 w-5" />,
      badge: pendingRequestCount > 0 ? pendingRequestCount : undefined,
    },
    { id: 'posts', label: 'Posts', icon: <Images className="h-5 w-5" /> },
    { id: 'communities', label: 'Communities', icon: <Compass className="h-5 w-5" /> },
  ];

  if (isDeveloper) {
    items.push({
      id: 'developer',
      label: 'Developer Control',
      icon: <Terminal className="h-5 w-5" />,
    });
  }

  return (
    <aside
      aria-label="Primary navigation"
      className="hidden md:flex md:flex-col md:fixed md:inset-y-0 md:left-0 md:w-64 border-r border-cbox-border/80 cb-apple-glass-card z-30"
    >
      <div className="px-5 py-5 border-b border-cbox-border flex items-center justify-between gap-2">
        <CboxLogo size={30} />
        {onOpenNotifications && (
          <button
            type="button"
            onClick={onOpenNotifications}
            title="Notifications"
            className="relative p-2 rounded-xl bg-cbox-elevated/70 hover:bg-cbox-elevated text-cbox-text transition"
          >
            <Bell className="h-4 w-4" />
            {unreadNotifications > 0 && (
              <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center">
                {unreadNotifications > 9 ? '9+' : unreadNotifications}
              </span>
            )}
          </button>
        )}
      </div>

      {onOpenCommandPalette && (
        <div className="px-3 pt-3">
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="w-full px-3 py-2 rounded-2xl bg-cbox-elevated/80 border border-cbox-border text-xs text-cbox-muted hover:border-cbox-accent flex items-center justify-between gap-2 transition"
          >
            <span className="flex items-center gap-1.5 truncate"><Search className="h-3.5 w-3.5" /> Search...</span>
            <span className="px-1.5 py-0.5 rounded-md bg-cbox-surface border border-cbox-border text-[9px] font-bold">Ctrl+K</span>
          </button>
        </div>
      )}
      <nav className="flex-1 px-3 py-3 space-y-1.5 overflow-y-auto">
        {items.map((item) => {
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl text-sm font-medium transition ${
                isActive
                  ? 'bg-cbox-accent/15 text-cbox-accent'
                  : 'text-cbox-muted hover:text-cbox-text hover:bg-cbox-elevated'
              }`}
            >
              <span className="flex items-center gap-3">
                {item.icon}
                <span>{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-cbox-accent text-slate-950">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-cbox-border space-y-2.5">
        {!isDeveloper && onOpenBugReport && (
          <button
            type="button"
            onClick={onOpenBugReport}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border border-amber-400/40 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition"
          >
            <Bug className="h-4 w-4" />
            Report a Bug
          </button>
        )}
        {canInstallPwa && (
          <button
            type="button"
            onClick={onInstallPwa}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border border-cbox-accent/40 text-cbox-accent hover:bg-cbox-accent/10 transition"
          >
            <Download className="h-4 w-4" />
            Install Chatterbox
          </button>
        )}

        <button
          type="button"
          onClick={() => onNavigate('profile')}
          className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-cbox-elevated transition text-left"
        >
          <Avatar src={user.avatarUrl} name={user.primaryNickname} size="sm" online />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-cbox-text truncate">{user.primaryNickname}</p>
            <p className="text-xs text-cbox-muted truncate">@{user.username}</p>
          </div>
        </button>
      </div>
    </aside>
  );
};

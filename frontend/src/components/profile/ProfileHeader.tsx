import React, { useEffect, useState } from 'react';
import {
  Camera,
  ExternalLink,
  HelpCircle,
  QrCode,
  Settings,
  Sparkles,
} from 'lucide-react';
import type { ProfileBadgeItem, ProfileStats, SafeUser } from '../../types';
import { Avatar } from '../ui/Avatar';
import {
  getAvatarFrameClass,
  ProfileBadgeShelf,
  ProfileEffectOverlay,
  ProfileMusicPill,
  RankBadges,
} from '../ui/RankBadge';

interface ProfileHeaderProps {
  user: SafeUser;
  stats: ProfileStats;
  badges?: ProfileBadgeItem[];
  onOpenSettings: () => void;
  onOpenFriendsList?: () => void;
  onOpenVisitors?: () => void;
  onOpenCustomize?: () => void;
  onOpenShareCard?: () => void;
  onOpenLeaderboard?: () => void;
  onOpenAnonQa?: () => void;
  onPickAvatar: () => void;
  onPickBanner: () => void;
}

const WAVE_BARS = [24, 38, 28, 52, 42, 76, 94, 68, 86, 100, 72, 48, 36, 56, 44, 30, 42, 26, 38, 24];

export const ProfileHeader: React.FC<ProfileHeaderProps> = ({
  user,
  stats,
  badges,
  onOpenSettings,
  onOpenFriendsList,
  onOpenVisitors,
  onOpenCustomize,
  onOpenShareCard,
  onOpenLeaderboard,
  onOpenAnonQa,
  onPickAvatar,
  onPickBanner,
}) => {
  const [bannerErr, setBannerErr] = useState(false);
  useEffect(() => {
    setBannerErr(false);
  }, [user.bannerUrl]);

  const frameCls = getAvatarFrameClass(user.avatarFrame);
  const xpVal = user.xp ?? 0;
  const lvl = user.level ?? 1;
  const nextXp = lvl * lvl * 25;
  const prevXp = (lvl - 1) * (lvl - 1) * 25;
  const xpPct = Math.min(100, Math.max(12, Math.round(((xpVal - prevXp) / Math.max(1, nextXp - prevXp)) * 100)));

  return (
    <section className="space-y-4">
      {/* Top Pastel Sky Banner (Apple Glass 2.0) */}
      <div className="relative">
        <div className="relative h-28 sm:h-40 w-full rounded-3xl overflow-hidden bg-gradient-to-r from-sky-200 via-blue-100 to-rose-100 shadow-sm border border-white/70">
          {user.bannerUrl && !bannerErr && (
            <img
              src={user.bannerUrl}
              alt="Profile banner"
              onError={() => setBannerErr(true)}
              className="h-full w-full object-cover"
            />
          )}
          <ProfileEffectOverlay effect={user.profileEffect} />
          <div className="absolute inset-0 bg-gradient-to-t from-white/25 via-transparent to-transparent pointer-events-none" />

          {/* Compact Translucent Top-Right Actions */}
          <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPickBanner}
              title="Change Banner"
              className="p-2 rounded-full bg-white/75 hover:bg-white text-slate-800 backdrop-blur-md shadow-sm transition"
            >
              <Camera className="h-3.5 w-3.5" />
            </button>
            {onOpenCustomize && (
              <button
                type="button"
                onClick={onOpenCustomize}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-cbox-accent hover:bg-cbox-accent-hover text-white text-[11px] font-bold shadow-sm transition"
              >
                <Sparkles className="h-3 w-3" />
                <span>Customize</span>
              </button>
            )}
            {onOpenShareCard && (
              <button
                type="button"
                onClick={onOpenShareCard}
                title="Share QR Card"
                className="p-2 rounded-full bg-white/75 hover:bg-white text-slate-800 backdrop-blur-md shadow-sm transition"
              >
                <QrCode className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onOpenSettings}
              title="Settings"
              className="p-2 rounded-full bg-white/75 hover:bg-white text-slate-800 backdrop-blur-md shadow-sm transition"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Exact Mockup Identity Row: Glowing Avatar on Left + Mood Pill + Name/Handle Beside Avatar */}
        <div className="relative z-10 -mt-12 px-3 flex items-end gap-3.5">
          <div className="relative shrink-0">
            <div
              className={`relative flex items-center justify-center rounded-full p-[3px] shadow-[0_0_24px_rgba(0,122,255,0.38)] ${
                frameCls || 'bg-gradient-to-tr from-sky-400 via-blue-500 to-indigo-500'
              }`}
            >
              <div className="flex items-center justify-center rounded-full bg-cbox-surface p-[2.5px]">
                <Avatar src={user.avatarUrl} name={user.primaryNickname} size="xl" />
              </div>
              <button
                type="button"
                onClick={onPickAvatar}
                title="Change profile photo"
                className="absolute bottom-1 right-1 h-7 w-7 rounded-full bg-cbox-accent text-white ring-2 ring-white flex items-center justify-center shadow-md hover:opacity-90 transition"
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="min-w-0 flex-1 pb-1 space-y-1">
            {(user.customStatusEmoji || user.customStatusText) && (
              <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full cb-bento-card text-[11px] font-semibold text-cbox-text max-w-full">
                {user.customStatusEmoji && <span>{user.customStatusEmoji}</span>}
                <span className="truncate">{user.customStatusText || 'vibing'}</span>
              </div>
            )}
            <div className="flex items-center gap-1.5 flex-wrap">
              <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight text-cbox-text truncate">
                {user.primaryNickname}
              </h1>
              <RankBadges userRole={user.role} isVerified={user.isVerified} />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-xs sm:text-sm text-cbox-muted">@{user.username}</p>
              {onOpenAnonQa && (
                <button
                  type="button"
                  onClick={onOpenAnonQa}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-pink-500/12 border border-pink-400/35 text-pink-500 text-[10px] font-bold hover:bg-pink-500/20 transition"
                >
                  <HelpCircle className="h-2.5 w-2.5" /> Q&amp;A
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Exact 2-Column Apple Bento-Grid (Side-by-Side on BOTH Mobile & Desktop!) */}
      <div className="grid grid-cols-2 gap-3">
        {/* Left Bento Card: Vertical Posts / Friends / Views Stack */}
        <div className="rounded-3xl cb-bento-card p-4 flex flex-col justify-between gap-2.5">
          <div>
            <p className="text-xl font-black text-cbox-text leading-none">{stats.postCount}</p>
            <p className="text-[11px] text-cbox-muted font-medium mt-0.5">Posts</p>
          </div>
          <button type="button" onClick={onOpenFriendsList} className="text-left group">
            <p className="text-xl font-black text-cbox-text leading-none group-hover:text-cbox-accent transition">
              {stats.friendCount}
            </p>
            <p className="text-[11px] text-cbox-accent font-semibold mt-0.5">Friends</p>
          </button>
          {user.showProfileViews !== false && (
            <button type="button" onClick={onOpenVisitors} className="text-left group">
              <p className="text-xl font-black text-cbox-text leading-none group-hover:text-cbox-accent transition">
                {stats.profileViewsCount ?? 0}
              </p>
              <p className="text-[11px] text-cbox-muted font-medium mt-0.5">Views</p>
            </button>
          )}
        </div>

        {/* Right Bento Column: XP Level Card (Top) + Music Waveform Card (Bottom) */}
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="rounded-3xl cb-bento-card p-3.5 text-left space-y-2.5 hover:border-cbox-accent/50 transition"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-xs sm:text-sm font-extrabold text-cbox-text truncate">
                <span className="text-cbox-accent">XP</span> Level {lvl}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-cbox-accent text-white text-[10px] font-black shrink-0">
                {lvl}
              </span>
            </div>
            <div className="h-2 rounded-full bg-cbox-elevated overflow-hidden">
              <div
                className="h-full rounded-full bg-cbox-accent transition-all duration-500"
                style={{ width: `${xpPct}%` }}
              />
            </div>
          </button>

          <div className="rounded-3xl cb-bento-card p-3 flex flex-col items-center justify-center gap-1.5 flex-1">
            {user.profileMusicUrl || user.profileMusicPreset ? (
              <>
                <div className="flex items-center justify-center gap-[2.5px] h-6 w-full px-1">
                  {WAVE_BARS.map((h, i) => (
                    <span
                      key={i}
                      style={{ height: `${h}%` }}
                      className={`w-[2.5px] rounded-full ${
                        i < 11 ? 'bg-cbox-accent' : 'bg-cbox-muted/35'
                      }`}
                    />
                  ))}
                </div>
                <ProfileMusicPill
                  title={user.profileMusicTitle}
                  artist={user.profileMusicArtist}
                  preset={user.profileMusicPreset}
                  audioUrl={user.profileMusicUrl}
                />
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenCustomize}
                className="w-full flex flex-col items-center gap-1.5 py-0.5 text-center group"
              >
                <div className="flex items-center justify-center gap-[2.5px] h-5 w-full px-1 opacity-75 group-hover:opacity-100 transition">
                  {WAVE_BARS.slice(0, 16).map((h, i) => (
                    <span
                      key={i}
                      style={{ height: `${h}%` }}
                      className={`w-[2.5px] rounded-full ${
                        i < 8 ? 'bg-cbox-accent' : 'bg-cbox-muted/35'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-[11px] font-semibold text-cbox-muted group-hover:text-cbox-accent transition truncate max-w-full">
                  🎵 Add Theme Song
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Bio, Badges, Interest Tags & Links */}
      {(user.bio || (badges && badges.length > 0) || (user.interestTags && user.interestTags.length > 0) || (user.bioLinks && user.bioLinks.length > 0)) && (
        <div className="px-1 space-y-2">
          {user.bio && (
            <p className="text-xs sm:text-sm text-cbox-text/90 leading-relaxed whitespace-pre-wrap">
              {user.bio}
            </p>
          )}
          <ProfileBadgeShelf badges={badges} />
          {user.interestTags && user.interestTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {user.interestTags.map((tag) => (
                <span
                  key={tag}
                  className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold cb-bento-card text-cbox-text/90"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
          {user.bioLinks && user.bioLinks.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {user.bioLinks.map((lnk, idx) => (
                <a
                  key={`${lnk.url}-${idx}`}
                  href={lnk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-cbox-accent/10 border border-cbox-accent/30 text-[11px] font-semibold text-cbox-accent"
                >
                  <ExternalLink className="h-3 w-3" />
                  {lnk.label}
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

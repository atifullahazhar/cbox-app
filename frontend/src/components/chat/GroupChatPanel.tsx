import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Users,
  Plus,
  BarChart3,
  Send,
  LogOut,
  ArrowLeft,
  Copy,
  MessageSquare,
  Smile,
  Paperclip,
  Palette,
  Bell,
  BellOff,
  MoreVertical,
  EyeOff,
  Reply,
  Check,
  X,
  ExternalLink,
} from 'lucide-react';
import type {
  FriendListItem,
  GroupMemberItem,
  GroupMessageItem,
  GroupPollItem,
  GroupSummary,
} from '../../types';
import { apiFetch } from '../../lib/api';
import { getSocket } from '../../lib/socket';
import { Modal } from '../ui/Modal';
import { Avatar } from '../ui/Avatar';
import { EmptyState } from '../ui/EmptyState';
import {
  CHAT_WALLPAPERS,
  EmojiStickerPicker,
  RankBadges,
  getWallpaperClass,
  isStickerMessage,
  isCustomStickerMessage,
} from '../ui/RankBadge';
import { UserProfileModal } from '../profile/UserProfileModal';

interface GroupChatPanelProps {
  currentUserId?: string;
  friends: FriendListItem[];
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

function extractYouTubeId(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i);
  return m ? m[1] : null;
}

export const GroupChatPanel: React.FC<GroupChatPanelProps> = ({ currentUserId, friends, onNotify }) => {
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [activeGroup, setActiveGroup] = useState<GroupSummary | null>(null);
  const [members, setMembers] = useState<GroupMemberItem[]>([]);
  const [messages, setMessages] = useState<GroupMessageItem[]>([]);
  const [polls, setPolls] = useState<GroupPollItem[]>([]);
  const [msgText, setMsgText] = useState('');
  const [sending, setSending] = useState(false);

  // Unified Pro Composer & Context Menu states
  const [plusOpen, setPlusOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [replyTo, setReplyTo] = useState<GroupMessageItem | null>(null);
  const [menuMsg, setMenuMsg] = useState<GroupMessageItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<string, boolean>>({});
  const [mutedGroups, setMutedGroups] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem('cbox_muted_groups') || '{}'); } catch { return {}; }
  });

  // Drawers & Modals
  const [infoOpen, setInfoOpen] = useState(false);
  const [wallpaperOpen, setWallpaperOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [profileUsername, setProfileUsername] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Create group modal
  const [createOpen, setCreateOpen] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [joinCode, setJoinCode] = useState('');

  // Create poll modal
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);

  function toggleMuteGroup(groupId: string, name: string) {
    setMutedGroups((prev) => {
      const next = { ...prev, [groupId]: !prev[groupId] };
      localStorage.setItem('cbox_muted_groups', JSON.stringify(next));
      onNotify(next[groupId] ? `Muted "${name}" 🔕` : `Unmuted "${name}" 🔔`, 'info');
      return next;
    });
  }

  async function loadGroups() {
    try {
      const res = await apiFetch<{ groups: GroupSummary[] }>('/api/groups');
      setGroups(Array.isArray(res.groups) ? res.groups : []);
    } catch {}
  }

  useEffect(() => {
    loadGroups();
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-chat-fullscreen', activeGroup ? 'true' : 'false');
    return () => document.documentElement.setAttribute('data-chat-fullscreen', 'false');
  }, [activeGroup]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeGroup?.id]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const onGroupMsg = (msg: GroupMessageItem) => {
      if (activeGroup && msg.groupId === activeGroup.id) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      }
      loadGroups();
    };

    const onPollUpdate = (poll: GroupPollItem) => {
      if (activeGroup && poll.groupId === activeGroup.id) {
        setPolls((prev) =>
          prev.some((p) => p.id === poll.id)
            ? prev.map((p) => (p.id === poll.id ? poll : p))
            : [poll, ...prev]
        );
      }
    };

    socket.on('group:message:new', onGroupMsg);
    socket.on('group:poll:update', onPollUpdate);
    return () => {
      socket.off('group:message:new', onGroupMsg);
      socket.off('group:poll:update', onPollUpdate);
    };
  }, [activeGroup?.id]);

  async function openGroup(g: GroupSummary) {
    setActiveGroup(g);
    setReplyTo(null);
    setInfoOpen(false);
    try {
      const res = await apiFetch<{
        group: GroupSummary;
        members: GroupMemberItem[];
        messages: GroupMessageItem[];
        polls: GroupPollItem[];
      }>(`/api/groups/${g.id}`);
      setActiveGroup({ ...g, wallpaper: res.group.wallpaper || 'default', myRole: res.group.myRole });
      setMembers(Array.isArray(res.members) ? res.members : []);
      setMessages(Array.isArray(res.messages) ? res.messages : []);
      setPolls(Array.isArray(res.polls) ? res.polls : []);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to open group.', 'error');
    }
  }

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ group: GroupSummary }>('/api/groups', {
        method: 'POST',
        body: JSON.stringify({ name: groupName, description: groupDesc, memberIds: selectedFriends }),
      });
      setGroups((prev) => [res.group, ...prev]);
      setCreateOpen(false);
      setGroupName('');
      setGroupDesc('');
      setSelectedFriends([]);
      onNotify(`Group "${res.group.name}" created!`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create group.', 'error');
    }
  }

  async function handleJoinByCode(e: React.FormEvent) {
    e.preventDefault();
    if (!joinCode.trim()) return;
    try {
      const res = await apiFetch<{ name: string }>(`/api/groups/join/${encodeURIComponent(joinCode.trim())}`, {
        method: 'POST',
      });
      setJoinCode('');
      await loadGroups();
      onNotify(`Joined group "${res.name}"!`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Invalid invite code.', 'error');
    }
  }

  async function sendGroupText(textToSend: string) {
    if (!activeGroup || !textToSend.trim() || sending) return;
    setSending(true);
    const finalContent = replyTo
      ? `↩ @${replyTo.sender.username}: ${replyTo.content.slice(0, 48)}\n${textToSend.trim()}`
      : textToSend.trim();
    try {
      const res = await apiFetch<{ message?: GroupMessageItem }>(`/api/groups/${activeGroup.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content: finalContent }),
      });
      if (res.message) {
        const sent = res.message;
        setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      }
      setMsgText('');
      setReplyTo(null);
      setPickerOpen(false);
      setPlusOpen(false);
      loadGroups();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send message.', 'error');
    } finally {
      setSending(false);
    }
  }

  async function handleGroupMediaUpload(file: File) {
    if (!activeGroup) return;
    setSending(true);
    setPlusOpen(false);
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (msgText.trim()) fd.append('caption', msgText.trim());
      const res = await apiFetch<{ message?: GroupMessageItem }>(`/api/groups/${activeGroup.id}/media`, {
        method: 'POST',
        body: fd,
      });
      if (res.message) {
        const sent = res.message;
        setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      }
      setMsgText('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Group media upload failed.', 'error');
    } finally {
      setSending(false);
    }
  }

  async function handleSetWallpaper(wpId: string) {
    if (!activeGroup) return;
    try {
      await apiFetch(`/api/groups/${activeGroup.id}/wallpaper`, {
        method: 'PATCH',
        body: JSON.stringify({ wallpaper: wpId }),
      });
      setActiveGroup((prev) => (prev ? { ...prev, wallpaper: wpId } : prev));
      setWallpaperOpen(false);
      onNotify('Group chat background updated!', 'success');
    } catch {}
  }

  async function handleChangeRole(userId: string, role: 'ADMIN' | 'VICE_ADMIN' | 'MEMBER') {
    if (!activeGroup) return;
    try {
      await apiFetch(`/api/groups/${activeGroup.id}/members/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      setMembers((prev) => prev.map((m) => (m.user.id === userId ? { ...m, role } : m)));
      onNotify(`Rank updated to ${role.replace('_', ' ')}!`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update rank.', 'error');
    }
  }

  async function handleCreatePoll(e: React.FormEvent) {
    e.preventDefault();
    if (!activeGroup) return;
    const cleanOpts = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (cleanOpts.length < 2) {
      onNotify('Add at least 2 poll options.', 'error');
      return;
    }
    try {
      const res = await apiFetch<{ poll?: GroupPollItem }>(`/api/groups/${activeGroup.id}/polls`, {
        method: 'POST',
        body: JSON.stringify({ question: pollQuestion, options: cleanOpts }),
      });
      if (res.poll) setPolls((prev) => [res.poll!, ...prev]);
      setPollOpen(false);
      setPollQuestion('');
      setPollOptions(['', '']);
      onNotify('Live Poll posted!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create poll.', 'error');
    }
  }

  async function handleVote(pollId: string, optionIndex: number) {
    if (!activeGroup) return;
    try {
      const res = await apiFetch<{ poll?: GroupPollItem }>(`/api/groups/${activeGroup.id}/polls/${pollId}/vote`, {
        method: 'POST',
        body: JSON.stringify({ optionIndex }),
      });
      if (res.poll) {
        const updated = res.poll;
        setPolls((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      }
    } catch {}
  }

  function renderRichText(text: string, msgId: string, isOwn: boolean) {
    const parts = text.split(/(\|\|[^|]+\|\||@[a-zA-Z0-9_.]{3,24})/g);
    return parts.map((part, i) => {
      if (part.startsWith('||') && part.endsWith('||') && part.length > 4) {
        const key = `${msgId}-${i}`;
        const rev = Boolean(revealedSpoilers[key]);
        return (
          <span
            key={key}
            onClick={(e) => {
              e.stopPropagation();
              setRevealedSpoilers((p) => ({ ...p, [key]: !p[key] }));
            }}
            className={rev ? 'cb-spoiler-revealed' : 'cb-spoiler-hidden'}
          >
            {part.slice(2, -2)}
          </span>
        );
      }
      if (part.startsWith('@')) {
        return (
          <span
            key={i}
            className={`px-1 py-0.5 rounded font-semibold ${
              isOwn ? 'bg-white/20 text-white' : 'bg-cbox-violet/15 text-cbox-violet'
            }`}
          >
            {part}
          </span>
        );
      }
      return <React.Fragment key={i}>{part}</React.Fragment>;
    });
  }

  // ===================== ACTIVE GROUP CHAT VIEW (100% UNIFIED WITH 1:1 DM & HUBS) =====================
  if (activeGroup) {
    const isMuted = Boolean(mutedGroups[activeGroup.id]);

    return (
      <section className="flex flex-col h-[100dvh] md:h-[calc(100dvh-10rem)] md:min-h-[500px] rounded-none md:rounded-3xl cb-bento-card overflow-hidden shadow-soft animate-fade-slide">
        {/* Clean 3-Button Apple Glass Header */}
        <header className="shrink-0 flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 pt-safe border-b border-cbox-border/60 bg-cbox-surface/80 backdrop-blur-xl">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setActiveGroup(null)}
              className="p-2 -ml-1 rounded-full hover:bg-cbox-elevated text-cbox-text transition"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setInfoOpen(true)}
              className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-90 transition"
            >
              <Avatar src={null} name={activeGroup.name} size="md" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h2 className="text-[15px] font-bold text-cbox-text truncate leading-tight">{activeGroup.name}</h2>
                  <RankBadges groupRank={activeGroup.myRole} />
                  {isMuted && <BellOff className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
                </div>
                <p className="text-[11px] text-cbox-muted truncate mt-0.5">
                  {members.length || activeGroup.memberCount} members · Tap for info
                </p>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setMembersOpen(true)}
              title="Members & Ranks"
              className="h-9 w-9 rounded-full bg-cbox-elevated/85 border border-cbox-border/80 text-cbox-accent flex items-center justify-center transition"
            >
              <Users className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => toggleMuteGroup(activeGroup.id, activeGroup.name)}
              title={isMuted ? 'Unmute Group' : 'Mute Group'}
              className={`h-9 w-9 rounded-full border flex items-center justify-center transition ${
                isMuted
                  ? 'bg-amber-500/15 border-amber-400/40 text-amber-500'
                  : 'bg-cbox-elevated/85 border-cbox-border/80 text-cbox-muted hover:text-cbox-text'
              }`}
            >
              {isMuted ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setInfoOpen(true)}
              title="Group Info & Settings"
              className="h-9 w-9 rounded-full bg-cbox-elevated/85 border border-cbox-border/80 text-cbox-text flex items-center justify-center transition"
            >
              <MoreVertical className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Unified Apple Glass Message Canvas */}
        <div className={`flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 py-3 ${getWallpaperClass(activeGroup.wallpaper)}`}>
          {polls.map((poll) => (
            <div key={poll.id} className="mb-3 p-4 rounded-3xl cb-bento-card space-y-2.5 shadow-sm">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-cbox-text flex items-center gap-1.5">
                  <BarChart3 className="h-4 w-4 text-cbox-accent" /> {poll.question}
                </span>
                <span className="text-[11px] font-semibold text-cbox-muted">{poll.totalVotes} vote(s)</span>
              </div>
              <div className="space-y-1.5">
                {poll.options.map((opt, idx) => {
                  const pct = poll.totalVotes > 0 ? Math.round((poll.counts[idx] / poll.totalVotes) * 100) : 0;
                  const chosen = poll.myVote === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleVote(poll.id, idx)}
                      className={`relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition ${
                        chosen ? 'border-cbox-accent font-bold bg-cbox-accent/10' : 'border-cbox-border bg-cbox-elevated/50'
                      }`}
                    >
                      <div className="absolute inset-y-0 left-0 bg-cbox-accent/20 transition-all duration-300" style={{ width: `${pct}%` }} />
                      <div className="relative flex justify-between text-cbox-text">
                        <span>{chosen ? '✓ ' : ''}{opt}</span>
                        <span className="font-bold">{pct}%</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {messages.length === 0 && polls.length === 0 && (
            <EmptyState
              icon={<MessageSquare className="h-6 w-6" />}
              title={`Welcome to ${activeGroup.name}`}
              description="Send messages, live polls, ||spoilers||, stickers, or photos!"
            />
          )}

          {messages.map((m, idx, arr) => {
            const isOwn = Boolean(currentUserId && m.sender.id === currentUserId);
            const prev = idx > 0 ? arr[idx - 1] : null;
            const next = idx < arr.length - 1 ? arr[idx + 1] : null;
            const sameAsPrev = Boolean(prev) && prev!.sender.id === m.sender.id && Math.abs(new Date(m.createdAt).getTime() - new Date(prev!.createdAt).getTime()) < 180000;
            const sameAsNext = Boolean(next) && next!.sender.id === m.sender.id && Math.abs(new Date(next!.createdAt).getTime() - new Date(m.createdAt).getTime()) < 180000;
            const timeStr = new Date(m.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
            const sticker = isStickerMessage(m.content);
            const customSticker = isCustomStickerMessage(m.content);
            const urlMatch = !sticker && !customSticker && m.content ? m.content.match(/https?:\/\/[^\s]+/i) : null;
            const ytId = urlMatch ? extractYouTubeId(urlMatch[0]) : null;

            const radius = isOwn
              ? `${!sameAsPrev ? 'rounded-t-[22px]' : 'rounded-tl-[22px] rounded-tr-[7px]'} ${!sameAsNext ? 'rounded-bl-[22px] rounded-br-[5px]' : 'rounded-bl-[22px] rounded-br-[7px]'}`
              : `${!sameAsPrev ? 'rounded-t-[22px]' : 'rounded-tr-[22px] rounded-tl-[7px]'} ${!sameAsNext ? 'rounded-br-[22px] rounded-bl-[5px]' : 'rounded-br-[22px] rounded-bl-[7px]'}`;

            return (
              <div key={m.id} className={`cb-msg-in flex flex-col ${isOwn ? 'items-end' : 'items-start'} ${!sameAsPrev ? 'mt-3' : 'mt-[3px]'}`}>
                {!isOwn && !sameAsPrev && (
                  <button
                    type="button"
                    onClick={() => setProfileUsername(m.sender.username)}
                    className="flex items-center gap-1.5 mb-1 ml-1 text-[11px] font-bold text-cbox-text hover:underline"
                  >
                    <span>{m.sender.primaryNickname}</span>
                    <RankBadges userRole={m.sender.role} groupRank={m.senderRole} isVerified={m.sender.isVerified} />
                  </button>
                )}

                <div
                  onClick={() => setMenuMsg(m)}
                  className={`max-w-[85%] sm:max-w-[72%] ${radius} px-3.5 py-2 text-[14px] leading-[1.38] tracking-[-0.01em] antialiased break-words cursor-pointer ${
                    isOwn ? 'cb-cobalt-bubble' : 'cb-incoming-bubble text-cbox-text'
                  }`}
                >
                  {m.mediaUrl && m.mediaKind === 'IMAGE' && (
                    <a href={m.mediaUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="block mb-1.5">
                      <img src={m.mediaUrl} alt="Group photo" loading="lazy" className="rounded-2xl max-h-60 object-cover" />
                    </a>
                  )}
                  {m.mediaUrl && m.mediaKind === 'VIDEO' && (
                    <video src={m.mediaUrl} controls className="mb-1.5 rounded-2xl max-h-60 w-full" />
                  )}
                  {m.mediaUrl && m.mediaKind === 'AUDIO' && (
                    <audio src={m.mediaUrl} controls className="mb-1.5 max-w-full" />
                  )}

                  {customSticker ? (
                    <div className="flex flex-col items-end">
                      <img src={customSticker.url} alt={customSticker.label} loading="lazy" className="h-28 w-28 object-contain rounded-2xl cb-pop-in" />
                      <span className="text-[10px] opacity-75 mt-1">{timeStr}</span>
                    </div>
                  ) : sticker ? (
                    <div className="flex items-end gap-2">
                      <span className="text-2xl">{sticker.emoji}</span>
                      <span className="text-sm font-bold">{sticker.label}</span>
                      <span className="text-[10px] opacity-75 ml-auto pl-2">{timeStr}</span>
                    </div>
                  ) : m.content ? (
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-end gap-x-1">
                        <p className="whitespace-pre-wrap">{renderRichText(m.content, m.id, isOwn)}</p>
                        <span className={`text-[10px] ml-auto pl-2.5 pt-0.5 select-none ${isOwn ? 'text-white/75' : 'text-cbox-muted/85'}`}>
                          {timeStr}
                        </span>
                      </div>
                      {urlMatch && (
                        <a
                          href={urlMatch[0]}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className={`block overflow-hidden rounded-2xl border ${isOwn ? 'bg-white/15 border-white/25 text-white' : 'bg-cbox-elevated/80 border-cbox-border text-cbox-text'}`}
                        >
                          {ytId && <img src={`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`} alt="YouTube" className="w-full max-h-32 object-cover" />}
                          <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                            <span className="truncate">{urlMatch[0]}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </div>
                        </a>
                      )}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {/* Unified Spacious + Pill Composer */}
        <div className="px-2.5 pb-2.5 pt-1.5 pb-safe shrink-0 bg-transparent">
          {pickerOpen && (
            <div className="mb-2 rounded-3xl cb-bento-card p-2.5 shadow-lg animate-fade-slide">
              <EmojiStickerPicker
                onPickEmoji={(em) => setMsgText((p) => p + em)}
                onPickSticker={(st) => sendGroupText(st)}
              />
            </div>
          )}

          {plusOpen && (
            <div className="mb-2 p-2.5 rounded-3xl cb-bento-card grid grid-cols-3 gap-1.5 shadow-lg animate-fade-slide">
              <button type="button" onClick={() => fileInputRef.current?.click()} className="flex flex-col items-center gap-1 p-2 rounded-2xl hover:bg-cbox-elevated/80">
                <span className="h-8 w-8 rounded-full bg-sky-500/15 text-sky-500 flex items-center justify-center"><Paperclip className="h-4 w-4" /></span>
                <span className="text-[10px] font-semibold text-cbox-text">Media</span>
              </button>
              <button type="button" onClick={() => { setPollOpen(true); setPlusOpen(false); }} className="flex flex-col items-center gap-1 p-2 rounded-2xl hover:bg-cbox-elevated/80">
                <span className="h-8 w-8 rounded-full bg-violet-500/15 text-violet-500 flex items-center justify-center"><BarChart3 className="h-4 w-4" /></span>
                <span className="text-[10px] font-semibold text-cbox-text">Poll</span>
              </button>
              <button type="button" onClick={() => { setMsgText((p) => (p ? `${p} ||secret||` : '||spoiler||')); setPlusOpen(false); }} className="flex flex-col items-center gap-1 p-2 rounded-2xl hover:bg-cbox-elevated/80">
                <span className="h-8 w-8 rounded-full bg-rose-500/15 text-rose-500 flex items-center justify-center"><EyeOff className="h-4 w-4" /></span>
                <span className="text-[10px] font-semibold text-cbox-text">Spoiler</span>
              </button>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,audio/webm,audio/mpeg"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleGroupMediaUpload(f);
              e.target.value = '';
            }}
          />

          <div className="rounded-[28px] cb-bento-card shadow-md overflow-hidden">
            {replyTo && (
              <div className="flex items-center justify-between px-4 py-1.5 bg-cbox-elevated/70 border-b border-cbox-border/60 text-xs">
                <span className="truncate text-cbox-muted">
                  <strong className="text-cbox-accent">Replying to @{replyTo.sender.username}:</strong> {replyTo.content}
                </span>
                <button type="button" onClick={() => setReplyTo(null)} className="text-cbox-muted"><X className="h-3.5 w-3.5" /></button>
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendGroupText(msgText);
              }}
              className="flex items-center gap-2 p-2"
            >
              <button
                type="button"
                onClick={() => { setPlusOpen((v) => !v); setPickerOpen(false); }}
                className={`h-9 w-9 shrink-0 rounded-full flex items-center justify-center transition ${
                  plusOpen ? 'bg-cbox-accent text-white rotate-45' : 'bg-cbox-elevated/90 border border-cbox-border/80 text-cbox-text'
                }`}
              >
                <Plus className="h-4 w-4" />
              </button>
              <div className="flex-1 flex items-center gap-1 rounded-full bg-cbox-elevated/75 border border-cbox-border/80 px-3 py-1">
                <input
                  type="text"
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder="Message group… (@mention)"
                  className="flex-1 bg-transparent py-1 text-sm text-cbox-text placeholder:text-cbox-muted focus:outline-none"
                />
                <button type="button" onClick={() => { setPickerOpen((v) => !v); setPlusOpen(false); }} className="p-1 text-cbox-muted hover:text-cbox-accent">
                  <Smile className="h-4 w-4" />
                </button>
              </div>
              <button type="submit" disabled={sending || !msgText.trim()} className="h-9 w-9 shrink-0 rounded-full cb-cobalt-bubble flex items-center justify-center disabled:opacity-40">
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>

        {/* Compact VisionOS Portal Tap Menu */}
        {menuMsg && typeof document !== 'undefined' && createPortal(
          <div onClick={() => setMenuMsg(null)} className="fixed inset-0 z-[9999] bg-slate-950/25 backdrop-blur-[4px] flex items-center justify-center p-4">
            <div onClick={(e) => e.stopPropagation()} className="w-[210px] rounded-2xl cb-apple-glass-card shadow-2xl overflow-hidden divide-y divide-cbox-border/45 text-xs font-semibold text-cbox-text cb-pop-in">
              <button type="button" onClick={() => { setReplyTo(menuMsg); setMenuMsg(null); }} className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-cbox-surface/65">
                <span>Reply</span>
                <span className="h-6 w-6 rounded-full bg-sky-500/15 text-sky-500 flex items-center justify-center"><Reply className="h-3 w-3" /></span>
              </button>
              {menuMsg.content && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(menuMsg.content).catch(() => {});
                    setCopiedId(menuMsg.id);
                    window.setTimeout(() => { setCopiedId(null); setMenuMsg(null); }, 400);
                  }}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-cbox-surface/65"
                >
                  <span>{copiedId === menuMsg.id ? 'Copied!' : 'Copy'}</span>
                  <span className="h-6 w-6 rounded-full bg-slate-500/15 text-cbox-muted flex items-center justify-center">
                    {copiedId === menuMsg.id ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  </span>
                </button>
              )}
            </div>
          </div>,
          document.body
        )}

        {/* Group Info Drawer Modal */}
        <Modal open={infoOpen} onClose={() => setInfoOpen(false)} title={`${activeGroup.name} · Info & Settings`} maxWidthClass="max-w-md">
          <div className="space-y-3.5">
            <p className="text-xs text-cbox-muted">{activeGroup.description || 'Chatterbox Group Chat'}</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(activeGroup.inviteCode);
                  onNotify(`Invite code copied: ${activeGroup.inviteCode}`, 'success');
                }}
                className="flex items-center gap-2 p-2.5 rounded-2xl bg-cbox-elevated/70 border border-cbox-border text-xs font-semibold text-cbox-text"
              >
                <Copy className="h-4 w-4 text-cbox-accent" /> Copy Invite
              </button>
              <button
                type="button"
                onClick={() => { setInfoOpen(false); setWallpaperOpen(true); }}
                className="flex items-center gap-2 p-2.5 rounded-2xl bg-cbox-elevated/70 border border-cbox-border text-xs font-semibold text-cbox-text"
              >
                <Palette className="h-4 w-4 text-cbox-violet" /> Wallpaper
              </button>
              <button
                type="button"
                onClick={() => { setInfoOpen(false); setPollOpen(true); }}
                className="flex items-center gap-2 p-2.5 rounded-2xl bg-cbox-elevated/70 border border-cbox-border text-xs font-semibold text-cbox-text"
              >
                <BarChart3 className="h-4 w-4 text-sky-500" /> New Poll
              </button>
              <button
                type="button"
                onClick={() => toggleMuteGroup(activeGroup.id, activeGroup.name)}
                className="flex items-center gap-2 p-2.5 rounded-2xl bg-cbox-elevated/70 border border-cbox-border text-xs font-semibold text-cbox-text"
              >
                {isMuted ? <Bell className="h-4 w-4 text-emerald-500" /> : <BellOff className="h-4 w-4 text-amber-500" />}
                {isMuted ? 'Unmute' : 'Mute'}
              </button>
            </div>
            <button
              type="button"
              onClick={async () => {
                await apiFetch(`/api/groups/${activeGroup.id}/leave`, { method: 'DELETE' });
                setActiveGroup(null);
                setInfoOpen(false);
                await loadGroups();
                onNotify('Left group.', 'info');
              }}
              className="w-full py-2.5 rounded-2xl bg-cbox-danger/10 border border-cbox-danger/30 text-xs font-bold text-cbox-danger flex items-center justify-center gap-1.5"
            >
              <LogOut className="h-4 w-4" /> Leave Group
            </button>
          </div>
        </Modal>

        {/* Members Modal */}
        <Modal open={membersOpen} onClose={() => setMembersOpen(false)} title={`Members (${members.length})`} maxWidthClass="max-w-md">
          <div className="divide-y divide-cbox-border/60 max-h-80 overflow-y-auto">
            {members.map((m) => (
              <div key={m.user.id} className="py-2.5 flex items-center justify-between gap-2">
                <button type="button" onClick={() => setProfileUsername(m.user.username)} className="flex items-center gap-2.5 min-w-0 text-left flex-1">
                  <Avatar src={m.user.avatarUrl} name={m.user.primaryNickname} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-cbox-text truncate">{m.user.primaryNickname}</span>
                      <RankBadges userRole={m.user.role} groupRank={m.role} isVerified={m.user.isVerified} />
                    </div>
                    <p className="text-[11px] text-cbox-muted">@{m.user.username}</p>
                  </div>
                </button>
                {activeGroup.myRole === 'OWNER' && m.role !== 'OWNER' && (
                  <select
                    value={m.role}
                    onChange={(e) => handleChangeRole(m.user.id, e.target.value as 'ADMIN' | 'VICE_ADMIN' | 'MEMBER')}
                    className="rounded-lg bg-cbox-elevated border border-cbox-border px-2 py-1 text-[11px] text-cbox-text"
                  >
                    <option value="ADMIN">Admin</option>
                    <option value="VICE_ADMIN">Vice Admin</option>
                    <option value="MEMBER">Member</option>
                  </select>
                )}
              </div>
            ))}
          </div>
        </Modal>

        {/* Wallpaper Modal */}
        <Modal open={wallpaperOpen} onClose={() => setWallpaperOpen(false)} title="Group Chat Background">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {CHAT_WALLPAPERS.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => handleSetWallpaper(w.id)}
                className={`p-2 rounded-xl border text-center space-y-1.5 ${
                  activeGroup.wallpaper === w.id ? 'border-cbox-accent ring-1 ring-cbox-accent' : 'border-cbox-border'
                }`}
              >
                <div className="h-10 rounded-lg" style={{ background: w.preview }} />
                <p className="text-[11px] font-semibold text-cbox-text">{w.name}</p>
              </button>
            ))}
          </div>
        </Modal>

        {/* Create Poll Modal */}
        <Modal open={pollOpen} onClose={() => setPollOpen(false)} title="Create Live Poll" maxWidthClass="max-w-sm">
          <form onSubmit={handleCreatePoll} className="space-y-3">
            <input type="text" required value={pollQuestion} onChange={(e) => setPollQuestion(e.target.value)} placeholder="Ask a question..." className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text" />
            <div className="space-y-2">
              {pollOptions.map((opt, idx) => (
                <input
                  key={idx}
                  type="text"
                  required={idx < 2}
                  value={opt}
                  onChange={(e) => { const n = [...pollOptions]; n[idx] = e.target.value; setPollOptions(n); }}
                  placeholder={`Option ${idx + 1}`}
                  className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text"
                />
              ))}
            </div>
            {pollOptions.length < 4 && (
              <button type="button" onClick={() => setPollOptions((p) => [...p, ''])} className="text-xs font-semibold text-cbox-accent">
                + Add option
              </button>
            )}
            <button type="submit" className="w-full py-2.5 rounded-full cb-cobalt-bubble text-xs font-bold">Post Poll</button>
          </form>
        </Modal>

        <UserProfileModal username={profileUsername} onClose={() => setProfileUsername(null)} onNotify={onNotify} />
      </section>
    );
  }

  // ===================== GROUPS DIRECTORY =====================
  return (
    <div className="space-y-4 animate-fade-slide">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <form onSubmit={handleJoinByCode} className="flex flex-1 min-w-[200px] gap-2">
          <input
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
            placeholder="Join group by invite code…"
            className="flex-1 rounded-full cb-bento-card px-4 py-2 text-xs text-cbox-text focus:outline-none"
          />
          <button type="submit" disabled={!joinCode.trim()} className="px-4 py-2 rounded-full cb-cobalt-bubble text-xs font-bold disabled:opacity-40">
            Join
          </button>
        </form>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full cb-cobalt-bubble text-xs font-bold shadow-sm"
        >
          <Plus className="h-4 w-4" /> New Group
        </button>
      </div>

      {groups.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No groups yet"
          description="Create a group chat with your friends or join one via invite code."
        />
      ) : (
        <div className="grid sm:grid-cols-2 gap-3">
          {groups.map((g) => {
            const isMuted = Boolean(mutedGroups[g.id]);
            return (
              <div key={g.id} className="rounded-3xl cb-bento-card p-4 flex items-center justify-between gap-3 hover:-translate-y-0.5">
                <button type="button" onClick={() => openGroup(g)} className="flex items-center gap-3 min-w-0 flex-1 text-left">
                  <Avatar src={null} name={g.name} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="text-sm font-extrabold text-cbox-text truncate">{g.name}</h3>
                      <RankBadges groupRank={g.myRole} />
                      {isMuted && <BellOff className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
                    </div>
                    <p className="text-xs text-cbox-muted truncate mt-0.5">{g.description || `${g.memberCount} members`}</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => toggleMuteGroup(g.id, g.name)}
                  title={isMuted ? 'Unmute Group' : 'Mute Group'}
                  className={`h-8 w-8 rounded-full border flex items-center justify-center shrink-0 transition ${
                    isMuted ? 'bg-amber-500/15 border-amber-400/40 text-amber-500' : 'bg-cbox-surface/70 border-cbox-border text-cbox-muted hover:text-cbox-text'
                  }`}
                >
                  {isMuted ? <BellOff className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
                </button>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Group Chat" maxWidthClass="max-w-md">
        <form onSubmit={handleCreateGroup} className="space-y-3">
          <input type="text" required maxLength={48} value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="Group name" className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-sm text-cbox-text" />
          <input type="text" maxLength={140} value={groupDesc} onChange={(e) => setGroupDesc(e.target.value)} placeholder="Description (optional)" className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text" />
          {friends.length > 0 && (
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              <p className="text-[11px] font-bold uppercase text-cbox-muted">Add Friends</p>
              {friends.map((f) => {
                const picked = selectedFriends.includes(f.friend.id);
                return (
                  <label key={f.friend.id} className="flex items-center gap-2 text-xs text-cbox-text py-1">
                    <input
                      type="checkbox"
                      checked={picked}
                      onChange={() => setSelectedFriends((prev) => (picked ? prev.filter((id) => id !== f.friend.id) : [...prev, f.friend.id]))}
                    />
                    <span>{f.friend.primaryNickname} (@{f.friend.username})</span>
                  </label>
                );
              })}
            </div>
          )}
          <button type="submit" className="w-full py-2.5 rounded-full cb-cobalt-bubble text-xs font-bold">Create Group</button>
        </form>
      </Modal>
    </div>
  );
};

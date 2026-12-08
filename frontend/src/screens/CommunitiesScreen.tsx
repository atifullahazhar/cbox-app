import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Compass,
  Plus,
  Hash,
  Volume2,
  Mic,
  MicOff,
  PhoneOff,
  Users,
  Copy,
  Send,
  Paperclip,
  Smile,
  ArrowLeft,
  LogOut,
  Trash2,
  Globe,
  Lock,
  MonitorUp,
  Hand,
  Youtube,
  Bell,
  BellOff,
  ChevronDown,
  ChevronUp,
  Sparkles,
  BarChart2,
  EyeOff,
  Clock,
  Info,
  List,
  X,
  Pin,
  Reply,
  Check,
  ExternalLink,
  Volume1,
} from 'lucide-react';
import type {
  CommunityChannel,
  CommunityMember,
  CommunityMessage,
  CommunitySummary,
  SafeUser,
} from '../types';
import { apiFetch } from '../lib/api';
import { getSocket } from '../lib/socket';
import { Modal } from '../components/ui/Modal';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton';
import {
  EmojiStickerPicker,
  RankBadges,
  isStickerMessage,
  isCustomStickerMessage,
} from '../components/ui/RankBadge';
import { UserProfileModal } from '../components/profile/UserProfileModal';

interface CommunitiesScreenProps {
  currentUser: SafeUser;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

interface VcParticipant {
  userId: string;
  username: string;
  nickname: string;
  muted: boolean;
  speaking?: boolean;
  screenSharing?: boolean;
  handRaised?: boolean;
}

const SOUNDBOARD_ITEMS = [
  { id: 'clap', emoji: '👏', label: 'Clap', freqs: [520, 680, 540] },
  { id: 'party', emoji: '🎉', label: 'Party', freqs: [523, 659, 784, 1046] },
  { id: 'fire', emoji: '🔥', label: 'Hype', freqs: [440, 554, 659] },
  { id: 'lol', emoji: '😂', label: 'Lol', freqs: [660, 520, 740] },
  { id: 'zap', emoji: '⚡', label: 'Zap', freqs: [980, 420] },
  { id: 'ding', emoji: '🔔', label: 'Ding', freqs: [880, 1320] },
];

function playSynthSfx(freqs: number[]) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.08, ctx.currentTime + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.07 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.07);
      osc.stop(ctx.currentTime + idx * 0.07 + 0.18);
    });
  } catch {}
}

function parsePoll(content: string): { question: string; options: string[] } | null {
  const m = content.match(/^\[POLL:(.+)\]$/s);
  if (!m) return null;
  const parts = m[1].split('|').map((s) => s.trim()).filter(Boolean);
  if (parts.length < 3) return null;
  return { question: parts[0], options: parts.slice(1, 5) };
}

function extractYouTubeId(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i);
  return m ? m[1] : null;
}

export const CommunitiesScreen: React.FC<CommunitiesScreenProps> = ({ currentUser, onNotify }) => {
  const [mine, setMine] = useState<CommunitySummary[]>([]);
  const [discover, setDiscover] = useState<CommunitySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [joinCode, setJoinCode] = useState('');

  // Mute & Delete community states
  const [mutedHubs, setMutedHubs] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem('cbox_muted_hubs') || '{}'); } catch { return {}; }
  });
  const [deleteTarget, setDeleteTarget] = useState<CommunitySummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Create Community Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPublic, setNewPublic] = useState(true);

  // Active Community State
  const [activeComm, setActiveComm] = useState<CommunitySummary | null>(null);
  const [channels, setChannels] = useState<CommunityChannel[]>([]);
  const [members, setMembers] = useState<CommunityMember[]>([]);
  const [activeChannel, setActiveChannel] = useState<CommunityChannel | null>(null);
  const [messages, setMessages] = useState<CommunityMessage[]>([]);
  const [msgText, setMsgText] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<CommunityMessage | null>(null);
  const [pinnedMsg, setPinnedMsg] = useState<CommunityMessage | null>(null);

  // Pro Composer Drawers
  const [plusOpen, setPlusOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQ, setPollQ] = useState('');
  const [pollOpts, setPollOpts] = useState(['', '']);
  const [localVotes, setLocalVotes] = useState<Record<string, number>>({});
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<string, boolean>>({});
  const [menuMsg, setMenuMsg] = useState<CommunityMessage | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Mobile Drawers & Info Modals
  const [mobileChannelsOpen, setMobileChannelsOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [hubInfoOpen, setHubInfoOpen] = useState(false);
  const [profileUsername, setProfileUsername] = useState<string | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summaryData, setSummaryData] = useState<{ bullets: string[]; keywords: string[]; messageCount: number } | null>(null);

  // Countdown Card state
  const [countdownTitle, setCountdownTitle] = useState('');
  const [countdownTarget, setCountdownTarget] = useState<string | null>(null);
  const [countdownEditOpen, setCountdownEditOpen] = useState(false);
  const [cdTitleInput, setCdTitleInput] = useState('');
  const [cdDateInput, setCdDateInput] = useState('');
  const [nowTick, setNowTick] = useState(Date.now());

  // Channel Slow-Mode & Read-Only (client-enforced per channel)
  const [slowModeSec, setSlowModeSec] = useState<number>(0);
  const [lastSentAt, setLastSentAt] = useState<number>(0);

  // Create Channel Modal (Owner / Admin)
  const [addChannelOpen, setAddChannelOpen] = useState(false);
  const [chanName, setChanName] = useState('');
  const [chanType, setChanType] = useState<'TEXT' | 'VOICE'>('TEXT');

  // Compact Voice Lounge (VC) State
  const [activeVc, setActiveVc] = useState<CommunityChannel | null>(null);
  const [vcExpanded, setVcExpanded] = useState(false);
  const [vcMuted, setVcMuted] = useState(false);
  const [vcParticipants, setVcParticipants] = useState<VcParticipant[]>([]);
  const [vcScreenSharing, setVcScreenSharing] = useState(false);
  const [vcHandRaised, setVcHandRaised] = useState(false);
  const [soundboardOpen, setSoundboardOpen] = useState(false);
  const [watchPartyOpen, setWatchPartyOpen] = useState(false);
  const [watchPartyInput, setWatchPartyInput] = useState('');
  const [watchPartyEmbed, setWatchPartyEmbed] = useState<string | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Enable full-screen mobile mode when inside a community hub
  useEffect(() => {
    document.documentElement.setAttribute('data-chat-fullscreen', activeComm ? 'true' : 'false');
    return () => document.documentElement.setAttribute('data-chat-fullscreen', 'false');
  }, [activeComm]);

  // Live 1s countdown ticker
  useEffect(() => {
    if (!countdownTarget) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [countdownTarget]);

  function toggleMuteHub(commId: string, commName: string) {
    setMutedHubs((prev) => {
      const next = { ...prev, [commId]: !prev[commId] };
      localStorage.setItem('cbox_muted_hubs', JSON.stringify(next));
      onNotify(next[commId] ? `Muted "${commName}" 🔕` : `Unmuted "${commName}" 🔔`, 'info');
      return next;
    });
  }

  async function confirmDeleteCommunity() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/communities/${deleteTarget.id}`, { method: 'DELETE' });
      if (activeComm?.id === deleteTarget.id) {
        leaveVoiceChannel();
        setActiveComm(null);
      }
      setMine((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      setDiscover((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      onNotify(`Community "${deleteTarget.name}" permanently deleted.`, 'success');
      setDeleteTarget(null);
      setHubInfoOpen(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete community.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  async function loadCommunities() {
    setLoading(true);
    try {
      const res = await apiFetch<{ joined?: CommunitySummary[]; mine?: CommunitySummary[]; discover?: CommunitySummary[] }>('/api/communities');
      setMine(Array.isArray(res.joined) ? res.joined : Array.isArray(res.mine) ? res.mine : []);
      setDiscover(Array.isArray(res.discover) ? res.discover : []);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load communities.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCommunities();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeChannel?.id]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const onChanMsg = (msg: CommunityMessage) => {
      if (activeChannel && msg.channelId === activeChannel.id) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      }
    };

    const onVcParticipants = (data: { channelId: string; participants: VcParticipant[] }) => {
      if (activeVc && data.channelId === activeVc.id) {
        setVcParticipants(data.participants);
      }
    };

    socket.on('community:message:new', onChanMsg);
    socket.on('vc:participants', onVcParticipants);
    return () => {
      socket.off('community:message:new', onChanMsg);
      socket.off('vc:participants', onVcParticipants);
    };
  }, [activeChannel?.id, activeVc?.id]);

  async function openCommunity(c: CommunitySummary) {
    setActiveComm(c);
    setActiveChannel(null);
    setMessages([]);
    setReplyTo(null);
    setPinnedMsg(null);
    setMobileChannelsOpen(false);
    try {
      const res = await apiFetch<{
        community: CommunitySummary & { countdownTitle?: string; countdownTarget?: string | null };
        channels: CommunityChannel[];
        members: CommunityMember[];
      }>(`/api/communities/${c.id}`);
      setActiveComm({ ...c, myRole: res.community.myRole });
      setCountdownTitle(res.community.countdownTitle || '');
      setCountdownTarget(res.community.countdownTarget || null);
      setChannels(Array.isArray(res.channels) ? res.channels : []);
      setMembers(Array.isArray(res.members) ? res.members : []);
      const firstText = (Array.isArray(res.channels) ? res.channels : []).find((ch) => ch.type === 'TEXT') || null;
      setActiveChannel(firstText);
      if (firstText) loadChannelMessages(c.id, firstText.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to open community.', 'error');
      setActiveComm(null);
    }
  }

  async function loadChannelMessages(commId: string, channelId: string) {
    try {
      const res = await apiFetch<{ messages: CommunityMessage[] }>(
        `/api/communities/${commId}/channels/${channelId}/messages`
      );
      setMessages(Array.isArray(res.messages) ? res.messages : []);
    } catch {}
  }

  async function handleCreateCommunity(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ community: CommunitySummary }>('/api/communities', {
        method: 'POST',
        body: JSON.stringify({ name: newName, description: newDesc, isPublic: newPublic }),
      });
      setMine((prev) => [res.community, ...prev]);
      setCreateOpen(false);
      setNewName('');
      setNewDesc('');
      onNotify(`Community "${res.community.name}" created!`, 'success');
      openCommunity(res.community);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not create community.', 'error');
    }
  }

  async function handleJoinByCode(e: React.FormEvent) {
    e.preventDefault();
    if (!joinCode.trim()) return;
    try {
      const res = await apiFetch<{ name: string }>(`/api/communities/join/${encodeURIComponent(joinCode.trim())}`, {
        method: 'POST',
      });
      setJoinCode('');
      onNotify(`Joined "${res.name}"!`, 'success');
      await loadCommunities();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Invalid invite code.', 'error');
    }
  }

  async function handleJoinPublic(c: CommunitySummary) {
    try {
      await apiFetch(`/api/communities/${c.id}/join`, { method: 'POST' });
      onNotify(`Joined "${c.name}"!`, 'success');
      await loadCommunities();
      openCommunity({ ...c, myRole: 'MEMBER' });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not join.', 'error');
    }
  }

  async function sendChannelText(textToSend: string) {
    if (!activeComm || !activeChannel || !textToSend.trim() || sending) return;
    if (slowModeSec > 0 && activeComm.myRole === 'MEMBER') {
      const elapsed = (Date.now() - lastSentAt) / 1000;
      if (elapsed < slowModeSec) {
        onNotify(`Slow-mode active: wait ${Math.ceil(slowModeSec - elapsed)}s.`, 'info');
        return;
      }
    }
    setSending(true);
    const finalContent = replyTo
      ? `↩ @${replyTo.sender.username}: ${replyTo.content.slice(0, 48)}\n${textToSend.trim()}`
      : textToSend.trim();
    try {
      const res = await apiFetch<{ message: CommunityMessage }>(
        `/api/communities/${activeComm.id}/channels/${activeChannel.id}/messages`,
        { method: 'POST', body: JSON.stringify({ content: finalContent }) }
      );
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      setMsgText('');
      setReplyTo(null);
      setPickerOpen(false);
      setPlusOpen(false);
      setLastSentAt(Date.now());
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Message failed.', 'error');
    } finally {
      setSending(false);
    }
  }

  function handleSendPoll(e: React.FormEvent) {
    e.preventDefault();
    const q = pollQ.trim().replace(/\|/g, '/');
    const opts = pollOpts.map((o) => o.trim().replace(/\|/g, '/')).filter(Boolean);
    if (!q || opts.length < 2) return;
    sendChannelText(`[POLL:${q}|${opts.join('|')}]`);
    setPollQ('');
    setPollOpts(['', '']);
    setPollOpen(false);
  }

  async function handleUploadChannelMedia(file: File) {
    if (!activeComm || !activeChannel) return;
    setSending(true);
    setPlusOpen(false);
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (msgText.trim()) fd.append('caption', msgText.trim());
      const res = await apiFetch<{ message: CommunityMessage }>(
        `/api/communities/${activeComm.id}/channels/${activeChannel.id}/messages`,
        { method: 'POST', body: fd }
      );
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      setMsgText('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Media upload failed.', 'error');
    } finally {
      setSending(false);
    }
  }

  async function handleCreateChannel(e: React.FormEvent) {
    e.preventDefault();
    if (!activeComm) return;
    try {
      const res = await apiFetch<{ channel: CommunityChannel }>(`/api/communities/${activeComm.id}/channels`, {
        method: 'POST',
        body: JSON.stringify({ name: chanName, type: chanType }),
      });
      setChannels((prev) => [...prev, res.channel]);
      setAddChannelOpen(false);
      setChanName('');
      onNotify(`Channel #${res.channel.name} created!`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create channel.', 'error');
    }
  }

  async function handleSaveCountdown(e: React.FormEvent) {
    e.preventDefault();
    if (!activeComm) return;
    try {
      const r = await apiFetch<{ countdownTitle: string; countdownTarget: string | null }>(
        `/api/communities/${activeComm.id}/countdown`,
        {
          method: 'PATCH',
          body: JSON.stringify({ title: cdTitleInput, target: cdDateInput ? new Date(cdDateInput).toISOString() : '' }),
        }
      );
      setCountdownTitle(r.countdownTitle);
      setCountdownTarget(r.countdownTarget);
      setCountdownEditOpen(false);
      onNotify('Live Event Countdown updated!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update countdown.', 'error');
    }
  }

  async function handleChangeMemberRole(userId: string, role: 'ADMIN' | 'VICE_ADMIN' | 'MEMBER') {
    if (!activeComm) return;
    try {
      await apiFetch(`/api/communities/${activeComm.id}/members/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      setMembers((prev) => prev.map((m) => (m.user.id === userId ? { ...m, role } : m)));
      onNotify(`Role updated to ${role.replace('_', ' ')}!`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Role update failed.', 'error');
    }
  }

  async function joinVoiceChannel(vc: CommunityChannel) {
    const socket = getSocket();
    if (!socket || !activeComm) return;
    if (activeVc) leaveVoiceChannel();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      localStreamRef.current = stream;
    } catch {
      onNotify('Microphone unavailable — joining VC in listen-only mode.', 'info');
    }
    setActiveVc(vc);
    setVcMuted(false);
    setVcExpanded(false);
    socket.emit('vc:join', { channelId: vc.id, communityId: activeComm.id });
    onNotify(`Connected to ${vc.name} 🔊`, 'success');
  }

  function leaveVoiceChannel() {
    const socket = getSocket();
    if (socket && activeVc) socket.emit('vc:leave', { channelId: activeVc.id });
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    setActiveVc(null);
    setVcParticipants([]);
    setVcScreenSharing(false);
    setVcHandRaised(false);
    setWatchPartyOpen(false);
    setSoundboardOpen(false);
  }

  function toggleVcMute() {
    const next = !vcMuted;
    setVcMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    const socket = getSocket();
    if (socket && activeVc) socket.emit('vc:mute', { channelId: activeVc.id, muted: next });
  }

  function renderCountdownDisplay() {
    if (!countdownTarget) return null;
    const diff = Math.max(0, new Date(countdownTarget).getTime() - nowTick);
    const hrs = Math.floor(diff / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    const secs = Math.floor((diff % 60000) / 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(hrs)} : ${pad(mins)} : ${pad(secs)}`;
  }

  function renderRichContent(text: string, msgId: string) {
    const parts = text.split(/(\|\|[^|]+\|\|)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('||') && part.endsWith('||') && part.length > 4) {
        const key = `${msgId}-${idx}`;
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
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  }

  // ===================== ACTIVE COMMUNITY HUB VIEW =====================
  if (activeComm) {
    const textChannels = channels.filter((c) => c.type === 'TEXT');
    const voiceChannels = channels.filter((c) => c.type === 'VOICE');
    const canManageChannels = activeComm.myRole === 'OWNER' || activeComm.myRole === 'ADMIN';
    const canDelete = activeComm.myRole === 'OWNER' || currentUser.role === 'DEVELOPER';
    const isMuted = Boolean(mutedHubs[activeComm.id]);
    const isAnnouncementLocked = activeChannel?.name.toLowerCase().includes('announce') && !canManageChannels;
    const cdClock = renderCountdownDisplay();

    const ownerMembers = members.filter((m) => m.role === 'OWNER');
    const adminMembers = members.filter((m) => m.role === 'ADMIN' || m.role === 'VICE_ADMIN');
    const regularMembers = members.filter((m) => m.role === 'MEMBER');

    const channelsSidebarContent = (
      <div className="space-y-3">
        {/* Hero Community Banner Card */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-cbox-accent via-sky-500 to-cbox-violet p-3.5 text-white shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold truncate">{activeComm.name}</h2>
              <p className="text-[10px] text-white/80 truncate">{members.length} members · {activeComm.inviteCode}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(activeComm.inviteCode);
                onNotify(`Invite code copied: ${activeComm.inviteCode}`, 'success');
              }}
              className="p-1.5 rounded-full bg-white/20 hover:bg-white/30 transition"
              title="Copy Invite Code"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Live Event Countdown Card */}
        {(cdClock || canManageChannels) && (
          <div className="rounded-2xl cb-cobalt-bubble p-3 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/85 flex items-center gap-1">
                <Clock className="h-3 w-3" /> {countdownTitle || 'Live Event Countdown'}
              </span>
              {canManageChannels && (
                <button
                  type="button"
                  onClick={() => {
                    setCdTitleInput(countdownTitle || 'Gaming Stream');
                    setCdDateInput('');
                    setCountdownEditOpen(true);
                  }}
                  className="text-[10px] font-bold underline text-white/90"
                >
                  {cdClock ? 'Edit' : '+ Set'}
                </button>
              )}
            </div>
            <p className="text-lg font-black tracking-wider tabular-nums">
              {cdClock || 'No event set'}
            </p>
          </div>
        )}

        {/* Categorized Text Channels */}
        <div className="space-y-1">
          <div className="flex items-center justify-between px-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-cbox-muted">Text Channels</span>
            {canManageChannels && (
              <button
                type="button"
                onClick={() => { setChanType('TEXT'); setAddChannelOpen(true); }}
                className="text-cbox-accent hover:opacity-80"
                title="Add Text Channel"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {textChannels.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => {
                setActiveChannel(ch);
                loadChannelMessages(activeComm.id, ch.id);
                setMobileChannelsOpen(false);
              }}
              className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold transition ${
                activeChannel?.id === ch.id
                  ? 'bg-cbox-accent/15 text-cbox-accent'
                  : 'text-cbox-muted hover:text-cbox-text hover:bg-cbox-elevated/70'
              }`}
            >
              <Hash className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{ch.name}</span>
            </button>
          ))}
        </div>

        {/* Voice Lounges */}
        <div className="space-y-1 pt-2 border-t border-cbox-border/60">
          <div className="flex items-center justify-between px-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-cbox-muted">Voice Lounges</span>
            {canManageChannels && (
              <button
                type="button"
                onClick={() => { setChanType('VOICE'); setAddChannelOpen(true); }}
                className="text-emerald-500 hover:opacity-80"
                title="Add Voice Lounge"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {voiceChannels.map((vc) => {
            const isJoined = activeVc?.id === vc.id;
            return (
              <button
                key={vc.id}
                type="button"
                onClick={() => {
                  if (!isJoined) joinVoiceChannel(vc);
                  setMobileChannelsOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold transition ${
                  isJoined
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                    : 'text-cbox-muted hover:text-cbox-text hover:bg-cbox-elevated/70'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <Volume2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{vc.name}</span>
                </span>
                {isJoined && (
                  <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[9px] font-black">
                    {Math.max(1, vcParticipants.length)} live
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );

    const membersSidebarContent = (
      <div className="space-y-3">
        {[
          { title: `OWNER (${ownerMembers.length})`, list: ownerMembers },
          { title: `ADMINS (${adminMembers.length})`, list: adminMembers },
          { title: `MEMBERS (${regularMembers.length})`, list: regularMembers },
        ]
          .filter((g) => g.list.length > 0)
          .map((grp) => (
            <div key={grp.title} className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-cbox-muted px-1">{grp.title}</p>
              {grp.list.map((m) => (
                <div key={m.user.id} className="flex items-center justify-between gap-2 px-1.5 py-1 rounded-xl hover:bg-cbox-elevated/60 transition">
                  <button
                    type="button"
                    onClick={() => setProfileUsername(m.user.username)}
                    className="flex items-center gap-2 min-w-0 text-left flex-1"
                  >
                    <Avatar src={m.user.avatarUrl} name={m.user.primaryNickname} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-cbox-text truncate">{m.user.primaryNickname}</p>
                      <RankBadges userRole={m.user.role} groupRank={m.role} isVerified={m.user.isVerified} />
                    </div>
                  </button>
                  {activeComm.myRole === 'OWNER' && m.role !== 'OWNER' && (
                    <select
                      aria-label="Member role"
                      value={m.role}
                      onChange={(e) => handleChangeMemberRole(m.user.id, e.target.value as 'ADMIN' | 'VICE_ADMIN' | 'MEMBER')}
                      className="rounded-lg bg-cbox-surface border border-cbox-border px-1.5 py-0.5 text-[10px] font-semibold text-cbox-text"
                    >
                      <option value="ADMIN">Admin</option>
                      <option value="VICE_ADMIN">Vice</option>
                      <option value="MEMBER">Member</option>
                    </select>
                  )}
                </div>
              ))}
            </div>
          ))}
      </div>
    );

    return (
      <div className="flex flex-col h-[100dvh] md:h-[calc(100dvh-4.5rem)] md:grid md:grid-cols-[235px_1fr_210px] md:gap-3 animate-fade-slide">
        {/* Desktop Left Channels Sidebar */}
        <aside className="hidden md:block rounded-3xl cb-bento-card p-3 overflow-y-auto no-scrollbar">
          <button
            type="button"
            onClick={() => { leaveVoiceChannel(); setActiveComm(null); }}
            className="mb-3 inline-flex items-center gap-1.5 text-xs font-bold text-cbox-muted hover:text-cbox-text"
          >
            <ArrowLeft className="h-4 w-4" /> All Hubs
          </button>
          {channelsSidebarContent}
        </aside>

        {/* Center Main Hub Panel (Header + Compact VC Stage + Pro Chat + Composer) */}
        <section className="flex-1 flex flex-col min-w-0 h-full rounded-none md:rounded-3xl cb-bento-card overflow-hidden">
          {/* Sleek Hub Header */}
          <header className="flex items-center justify-between gap-2 px-3 py-2.5 pt-safe border-b border-cbox-border/60 bg-cbox-surface/80 backdrop-blur-xl shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => { leaveVoiceChannel(); setActiveComm(null); }}
                className="md:hidden p-1.5 -ml-1 rounded-full hover:bg-cbox-elevated text-cbox-text"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm font-extrabold text-cbox-text truncate">{activeComm.name}</h2>
                  {isMuted && <BellOff className="h-3.5 w-3.5 text-cbox-muted shrink-0" />}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-cbox-accent font-semibold">
                  <Hash className="h-3 w-3" />
                  <span className="truncate">{activeChannel?.name || 'general'}</span>
                  {slowModeSec > 0 && <span className="text-[10px] text-cbox-muted">· {slowModeSec}s slow</span>}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setMobileChannelsOpen(true)}
                title="Channels"
                className="md:hidden h-8 w-8 rounded-full bg-cbox-elevated/85 border border-cbox-border/80 text-cbox-text flex items-center justify-center"
              >
                <List className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setMembersOpen(true)}
                title="Members"
                className="md:hidden h-8 w-8 rounded-full bg-cbox-elevated/85 border border-cbox-border/80 text-cbox-text flex items-center justify-center"
              >
                <Users className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => toggleMuteHub(activeComm.id, activeComm.name)}
                title={isMuted ? 'Unmute Hub' : 'Mute Hub'}
                className={`h-8 w-8 rounded-full border flex items-center justify-center transition ${
                  isMuted
                    ? 'bg-amber-500/15 border-amber-400/40 text-amber-500'
                    : 'bg-cbox-elevated/85 border-cbox-border/80 text-cbox-muted hover:text-cbox-text'
                }`}
              >
                {isMuted ? <BellOff className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setHubInfoOpen(true)}
                title="Hub Settings & Info"
                className="h-8 w-8 rounded-full bg-cbox-elevated/85 border border-cbox-border/80 text-cbox-text flex items-center justify-center"
              >
                <Info className="h-4 w-4" />
              </button>
            </div>
          </header>

          {/* Compact Single-Row Horizontal Voice Lounge Stage (leaves ~70% space for chats!) */}
          {activeVc && (
            <div className="mx-2.5 mt-2 rounded-3xl cb-bento-card p-2.5 space-y-2 shrink-0 shadow-sm">
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-cbox-text">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>{activeVc.name}</span>
                  <span className="text-[11px] font-bold text-rose-500">· {Math.max(1, vcParticipants.length)} live</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => { setWatchPartyOpen((v) => !v); setVcExpanded(true); }}
                    className="px-2.5 py-1 rounded-full bg-cbox-surface/80 border border-cbox-border/70 text-[10px] font-bold text-cbox-text flex items-center gap-1"
                  >
                    <Youtube className="h-3 w-3 text-rose-500" /> Watch Party
                  </button>
                  <button
                    type="button"
                    onClick={() => setVcExpanded((v) => !v)}
                    className="h-6 w-6 rounded-full bg-cbox-elevated/80 flex items-center justify-center text-cbox-muted hover:text-cbox-text"
                    title={vcExpanded ? 'Compact VC' : 'Expand VC'}
                  >
                    {vcExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              {/* Single Horizontal Row of Glowing Speaker Avatars + Mini Waveforms */}
              <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar px-1 py-0.5">
                {(vcParticipants.length > 0
                  ? vcParticipants
                  : [{ userId: currentUser.id, username: currentUser.username, nickname: currentUser.primaryNickname, muted: vcMuted, speaking: !vcMuted, handRaised: vcHandRaised, screenSharing: vcScreenSharing }]
                ).map((p) => (
                  <div key={p.userId} className="flex items-center gap-1.5 shrink-0">
                    <div className="relative">
                      <div className={`p-0.5 rounded-full ${!p.muted ? 'ring-2 ring-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.55)]' : 'ring-1 ring-cbox-border'}`}>
                        <Avatar src={null} name={p.nickname} size="sm" />
                      </div>
                      {p.handRaised && <span className="absolute -top-1 -right-1 text-[10px]">✋</span>}
                      {p.screenSharing && <span className="absolute -bottom-1 -right-1 text-[10px]">🖥️</span>}
                    </div>
                    {!p.muted && (
                      <div className="flex items-center gap-[2px] h-4 text-cbox-accent">
                        <span className="cb-eq-bar" style={{ animationDelay: '0ms' }} />
                        <span className="cb-eq-bar" style={{ animationDelay: '180ms' }} />
                        <span className="cb-eq-bar" style={{ animationDelay: '90ms' }} />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Expandable Watch Party / Soundboard Drawer */}
              {vcExpanded && watchPartyOpen && (
                <div className="space-y-2 pt-1">
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={watchPartyInput}
                      onChange={(e) => setWatchPartyInput(e.target.value)}
                      placeholder="Paste YouTube URL for synced Watch Party..."
                      className="flex-1 rounded-full bg-cbox-elevated/80 border border-cbox-border px-3 py-1.5 text-xs text-cbox-text"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const id = extractYouTubeId(watchPartyInput);
                        if (!id) { onNotify('Enter a valid YouTube link.', 'error'); return; }
                        setWatchPartyEmbed(`https://www.youtube.com/embed/${id}?autoplay=1`);
                        onNotify('Watch Party started! 🎬', 'success');
                      }}
                      className="px-3 py-1.5 rounded-full cb-cobalt-bubble text-xs font-bold"
                    >
                      Play
                    </button>
                  </div>
                  {watchPartyEmbed && (
                    <iframe
                      src={watchPartyEmbed}
                      title="Watch Party"
                      allow="autoplay; encrypted-media"
                      allowFullScreen
                      className="w-full h-40 rounded-2xl border border-cbox-border"
                    />
                  )}
                </div>
              )}

              {soundboardOpen && (
                <div className="flex items-center justify-between gap-1 px-1 pt-0.5">
                  {SOUNDBOARD_ITEMS.map((sfx) => (
                    <button
                      key={sfx.id}
                      type="button"
                      onClick={() => {
                        playSynthSfx(sfx.freqs);
                        onNotify(`${sfx.emoji} ${sfx.label} played in VC!`, 'info');
                      }}
                      className="flex-1 py-1 rounded-xl bg-cbox-surface/80 border border-cbox-border/70 text-sm hover:scale-105 transition"
                      title={sfx.label}
                    >
                      {sfx.emoji}
                    </button>
                  ))}
                </div>
              )}

              {/* Slim Floating Glass VC Control Dock */}
              <div className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-full bg-cbox-surface/75 border border-cbox-border/70">
                <button
                  type="button"
                  onClick={toggleVcMute}
                  className={`flex-1 py-1.5 rounded-full text-[11px] font-bold flex items-center justify-center gap-1 transition ${
                    vcMuted ? 'bg-rose-500/15 text-rose-500' : 'text-cbox-text hover:bg-cbox-elevated/80'
                  }`}
                >
                  {vcMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                  <span className="hidden sm:inline">{vcMuted ? 'Muted' : 'Mic'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !vcScreenSharing;
                    setVcScreenSharing(next);
                    getSocket()?.emit('vc:screen-share', { channelId: activeVc.id, screenSharing: next });
                    onNotify(next ? 'Screen share active 🖥️' : 'Screen share stopped.', 'info');
                  }}
                  className={`flex-1 py-1.5 rounded-full text-[11px] font-bold flex items-center justify-center gap-1 transition ${
                    vcScreenSharing ? 'bg-cbox-accent/15 text-cbox-accent' : 'text-cbox-text hover:bg-cbox-elevated/80'
                  }`}
                >
                  <MonitorUp className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Screen</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !vcHandRaised;
                    setVcHandRaised(next);
                    getSocket()?.emit('vc:raise-hand', { channelId: activeVc.id, handRaised: next });
                  }}
                  className={`flex-1 py-1.5 rounded-full text-[11px] font-bold flex items-center justify-center gap-1 transition ${
                    vcHandRaised ? 'bg-amber-400/20 text-amber-500' : 'text-cbox-text hover:bg-cbox-elevated/80'
                  }`}
                >
                  <Hand className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Hand</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSoundboardOpen((v) => !v)}
                  className={`flex-1 py-1.5 rounded-full text-[11px] font-bold flex items-center justify-center gap-1 transition ${
                    soundboardOpen ? 'bg-cbox-violet/15 text-cbox-violet' : 'text-cbox-text hover:bg-cbox-elevated/80'
                  }`}
                >
                  <Volume1 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">SFX</span>
                </button>
                <button
                  type="button"
                  onClick={leaveVoiceChannel}
                  className="px-3 py-1.5 rounded-full bg-rose-500 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm"
                >
                  <PhoneOff className="h-3.5 w-3.5" /> Leave
                </button>
              </div>
            </div>
          )}

          {/* Pinned Message Pill */}
          {pinnedMsg && (
            <div className="mx-3 mt-2 px-3 py-1.5 rounded-2xl cb-bento-card flex items-center justify-between gap-2 text-xs shrink-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <Pin className="h-3.5 w-3.5 text-cbox-accent shrink-0" />
                <span className="font-bold text-cbox-accent shrink-0">Pinned:</span>
                <span className="truncate text-cbox-text">{pinnedMsg.content || '[Media]'}</span>
              </div>
              <button type="button" onClick={() => setPinnedMsg(null)} className="text-cbox-muted hover:text-cbox-text">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Pro Flagship Channel Chat Stream */}
          <div className="flex-1 overflow-y-auto px-3 sm:px-4 py-3 cb-chat-glass-canvas">
            {messages.length === 0 ? (
              <EmptyState
                icon={<Hash className="h-6 w-6" />}
                title={`Welcome to #${activeChannel?.name || 'general'}`}
                description="Send messages, live polls, ||spoilers||, stickers, or join a Voice Lounge!"
              />
            ) : (
              messages.map((m, idx, arr) => {
                const isOwn = m.sender.id === currentUser.id;
                const prev = idx > 0 ? arr[idx - 1] : null;
                const next = idx < arr.length - 1 ? arr[idx + 1] : null;
                const sameAsPrev = Boolean(prev) && prev!.sender.id === m.sender.id && Math.abs(new Date(m.createdAt).getTime() - new Date(prev!.createdAt).getTime()) < 180000;
                const sameAsNext = Boolean(next) && next!.sender.id === m.sender.id && Math.abs(new Date(next!.createdAt).getTime() - new Date(m.createdAt).getTime()) < 180000;
                const timeStr = new Date(m.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
                const poll = m.content ? parsePoll(m.content) : null;
                const cst = m.content ? isCustomStickerMessage(m.content) : null;
                const st = m.content ? isStickerMessage(m.content) : null;
                const urlMatch = !poll && !cst && !st && m.content ? m.content.match(/https?:\/\/[^\s]+/i) : null;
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
                        <RankBadges userRole={m.sender.role} isVerified={m.sender.isVerified} />
                      </button>
                    )}

                    <div
                      onClick={() => setMenuMsg(m)}
                      className={`max-w-[85%] sm:max-w-[72%] ${radius} px-3.5 py-2 text-[14px] leading-[1.38] tracking-[-0.01em] antialiased break-words cursor-pointer ${
                        isOwn ? 'cb-cobalt-bubble' : 'cb-incoming-bubble text-cbox-text'
                      }`}
                    >
                      {m.mediaUrl && (
                        <a href={m.mediaUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="block mb-1.5">
                          <img src={m.mediaUrl} alt="Shared" loading="lazy" className="rounded-2xl max-h-60 w-auto object-cover" />
                        </a>
                      )}

                      {poll ? (
                        <div className="min-w-[225px] space-y-2 py-0.5">
                          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider opacity-85">
                            <BarChart2 className="h-3.5 w-3.5" /> Live Poll
                          </div>
                          <p className="font-semibold text-[14px]">{poll.question}</p>
                          <div className="space-y-1.5">
                            {poll.options.map((opt, i) => {
                              const picked = localVotes[m.id] === i;
                              const pct = localVotes[m.id] !== undefined ? (picked ? 100 : 0) : 0;
                              return (
                                <button
                                  key={i}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setLocalVotes((prev) => ({ ...prev, [m.id]: i }));
                                  }}
                                  className={`relative w-full overflow-hidden rounded-xl px-3 py-1.5 text-left text-xs font-semibold border transition ${
                                    isOwn
                                      ? picked ? 'border-white bg-white/25' : 'border-white/25 bg-white/10'
                                      : picked ? 'border-cbox-accent bg-cbox-accent/15' : 'border-cbox-border bg-cbox-elevated/60'
                                  }`}
                                >
                                  <div style={{ width: `${pct}%` }} className={`absolute inset-y-0 left-0 transition-all ${isOwn ? 'bg-white/20' : 'bg-cbox-accent/15'}`} />
                                  <div className="relative flex items-center justify-between">
                                    <span>{picked ? '✓ ' : ''}{opt}</span>
                                    <span className="text-[10px] opacity-80">{pct}%</span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                          <div className="flex justify-end text-[10px] opacity-75">{timeStr}</div>
                        </div>
                      ) : cst ? (
                        <div className="flex flex-col items-end">
                          <img src={cst.url} alt={cst.label} className="h-28 w-28 object-contain rounded-2xl cb-pop-in" />
                          <span className="text-[10px] opacity-75 mt-1">{timeStr}</span>
                        </div>
                      ) : st ? (
                        <div className="flex items-end gap-2">
                          <span className="text-2xl">{st.emoji}</span>
                          <span className="text-sm font-bold">{st.label}</span>
                          <span className="text-[10px] opacity-75 ml-auto pl-2">{timeStr}</span>
                        </div>
                      ) : m.content ? (
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-end gap-x-1">
                            <p className="whitespace-pre-wrap">{renderRichContent(m.content, m.id)}</p>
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
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Spacious + Pill Composer */}
          <div className="px-2.5 pb-2.5 pt-1.5 pb-safe shrink-0 bg-transparent">
            {pickerOpen && (
              <div className="mb-2 rounded-3xl cb-bento-card p-2.5 shadow-lg animate-fade-slide">
                <EmojiStickerPicker
                  onPickEmoji={(em) => setMsgText((p) => p + em)}
                  onPickSticker={(st) => sendChannelText(st)}
                />
              </div>
            )}

            {pollOpen && (
              <form onSubmit={handleSendPoll} className="mb-2 p-3 rounded-3xl cb-bento-card space-y-2 shadow-lg animate-fade-slide">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-cbox-accent flex items-center gap-1"><BarChart2 className="h-3.5 w-3.5" /> Channel Live Poll</span>
                  <button type="button" onClick={() => setPollOpen(false)} className="text-cbox-muted"><X className="h-3.5 w-3.5" /></button>
                </div>
                <input type="text" required value={pollQ} onChange={(e) => setPollQ(e.target.value)} placeholder="Ask the community..." className="w-full rounded-xl bg-cbox-elevated/80 border border-cbox-border px-3 py-1.5 text-xs text-cbox-text" />
                <div className="grid grid-cols-2 gap-1.5">
                  {pollOpts.map((opt, idx) => (
                    <input key={idx} type="text" required={idx < 2} value={opt} onChange={(e) => { const n = [...pollOpts]; n[idx] = e.target.value; setPollOpts(n); }} placeholder={`Option ${idx + 1}`} className="rounded-xl bg-cbox-elevated/80 border border-cbox-border px-2.5 py-1.5 text-xs text-cbox-text" />
                  ))}
                </div>
                <div className="flex items-center justify-between">
                  {pollOpts.length < 4 ? <button type="button" onClick={() => setPollOpts((p) => [...p, ''])} className="text-[11px] font-semibold text-cbox-accent">+ Add option</button> : <span />}
                  <button type="submit" className="px-3.5 py-1.5 rounded-full cb-cobalt-bubble text-xs font-bold">Send Poll</button>
                </div>
              </form>
            )}

            {plusOpen && (
              <div className="mb-2 p-2.5 rounded-3xl cb-bento-card grid grid-cols-3 gap-1.5 shadow-lg animate-fade-slide">
                <button type="button" onClick={() => fileInputRef.current?.click()} className="flex flex-col items-center gap-1 p-2 rounded-2xl hover:bg-cbox-elevated/80">
                  <span className="h-8 w-8 rounded-full bg-sky-500/15 text-sky-500 flex items-center justify-center"><Paperclip className="h-4 w-4" /></span>
                  <span className="text-[10px] font-semibold text-cbox-text">Media</span>
                </button>
                <button type="button" onClick={() => { setPollOpen((v) => !v); setPlusOpen(false); }} className="flex flex-col items-center gap-1 p-2 rounded-2xl hover:bg-cbox-elevated/80">
                  <span className="h-8 w-8 rounded-full bg-violet-500/15 text-violet-500 flex items-center justify-center"><BarChart2 className="h-4 w-4" /></span>
                  <span className="text-[10px] font-semibold text-cbox-text">Poll</span>
                </button>
                <button type="button" onClick={() => { setMsgText((p) => (p ? `${p} ||secret||` : '||spoiler||')); setPlusOpen(false); }} className="flex flex-col items-center gap-1 p-2 rounded-2xl hover:bg-cbox-elevated/80">
                  <span className="h-8 w-8 rounded-full bg-rose-500/15 text-rose-500 flex items-center justify-center"><EyeOff className="h-4 w-4" /></span>
                  <span className="text-[10px] font-semibold text-cbox-text">Spoiler</span>
                </button>
              </div>
            )}

            <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUploadChannelMedia(f); e.target.value = ''; }} />

            <div className="rounded-[28px] cb-bento-card shadow-md overflow-hidden">
              {replyTo && (
                <div className="flex items-center justify-between px-4 py-1.5 bg-cbox-elevated/70 border-b border-cbox-border/60 text-xs">
                  <span className="truncate text-cbox-muted"><strong className="text-cbox-accent">Replying to @{replyTo.sender.username}:</strong> {replyTo.content}</span>
                  <button type="button" onClick={() => setReplyTo(null)} className="text-cbox-muted"><X className="h-3.5 w-3.5" /></button>
                </div>
              )}
              {isAnnouncementLocked ? (
                <div className="px-4 py-3 text-center text-xs font-semibold text-cbox-muted">
                  🔒 Announcement channel — only Owners & Admins can post here.
                </div>
              ) : (
                <form
                  onSubmit={(e) => { e.preventDefault(); sendChannelText(msgText); }}
                  className="flex items-center gap-2 p-2"
                >
                  <button
                    type="button"
                    onClick={() => { setPlusOpen((v) => !v); setPickerOpen(false); }}
                    className={`h-9 w-9 shrink-0 rounded-full flex items-center justify-center transition ${plusOpen ? 'bg-cbox-accent text-white rotate-45' : 'bg-cbox-elevated/90 border border-cbox-border/80 text-cbox-text'}`}
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <div className="flex-1 flex items-center gap-1 rounded-full bg-cbox-elevated/75 border border-cbox-border/80 px-3 py-1">
                    <input
                      type="text"
                      value={msgText}
                      onChange={(e) => setMsgText(e.target.value)}
                      placeholder={`Message #${activeChannel?.name || 'general'}…`}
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
              )}
            </div>
          </div>
        </section>

        {/* Desktop Right Members Sidebar */}
        <aside className="hidden md:block rounded-3xl cb-bento-card p-3 overflow-y-auto no-scrollbar">
          {membersSidebarContent}
        </aside>

        {/* Compact VisionOS Portal Tap Menu for Channel Messages */}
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
              <button type="button" onClick={() => { setPinnedMsg(menuMsg); setMenuMsg(null); onNotify('Message pinned! 📌', 'info'); }} className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-cbox-surface/65">
                <span>Pin to Top</span>
                <span className="h-6 w-6 rounded-full bg-indigo-500/15 text-indigo-500 flex items-center justify-center"><Pin className="h-3 w-3" /></span>
              </button>
            </div>
          </div>,
          document.body
        )}

        {/* Mobile Channels Drawer Modal */}
        <Modal open={mobileChannelsOpen} onClose={() => setMobileChannelsOpen(false)} title={`${activeComm.name} Channels`} maxWidthClass="max-w-sm">
          {channelsSidebarContent}
        </Modal>

        {/* Mobile Members Drawer Modal */}
        <Modal open={membersOpen} onClose={() => setMembersOpen(false)} title={`Members (${members.length})`} maxWidthClass="max-w-sm">
          {membersSidebarContent}
        </Modal>

        {/* Hub Settings & Info Drawer (Mute, Delete, Leave, Slow-Mode, AI Catch Up) */}
        <Modal open={hubInfoOpen} onClose={() => setHubInfoOpen(false)} title={`${activeComm.name} · Info & Controls`} maxWidthClass="max-w-md">
          <div className="space-y-3.5">
            <p className="text-xs text-cbox-muted">{activeComm.description || 'Chatterbox Community Hub'}</p>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={async () => {
                  if (!activeChannel) return;
                  setHubInfoOpen(false);
                  setSummaryData(null);
                  setSummaryOpen(true);
                  try {
                    const r = await apiFetch<{ bullets: string[]; keywords: string[]; messageCount: number }>(
                      `/api/communities/${activeComm.id}/channels/${activeChannel.id}/summary`
                    );
                    setSummaryData(r);
                  } catch {
                    setSummaryData({ bullets: ['Could not summarize channel right now.'], keywords: [], messageCount: 0 });
                  }
                }}
                className="flex items-center gap-2 p-2.5 rounded-2xl bg-cbox-accent/10 border border-cbox-accent/30 text-xs font-bold text-cbox-accent"
              >
                <Sparkles className="h-4 w-4" /> AI Catch Up
              </button>

              <button
                type="button"
                onClick={() => toggleMuteHub(activeComm.id, activeComm.name)}
                className="flex items-center gap-2 p-2.5 rounded-2xl bg-cbox-elevated/70 border border-cbox-border text-xs font-semibold text-cbox-text"
              >
                {isMuted ? <Bell className="h-4 w-4 text-emerald-500" /> : <BellOff className="h-4 w-4 text-amber-500" />}
                {isMuted ? 'Unmute Hub' : 'Mute Hub'}
              </button>
            </div>

            {canManageChannels && (
              <div className="flex items-center justify-between p-3 rounded-2xl bg-cbox-elevated/60 border border-cbox-border text-xs">
                <span className="font-semibold text-cbox-text flex items-center gap-1.5"><Clock className="h-4 w-4 text-cbox-violet" /> Channel Slow-Mode</span>
                <select
                  value={slowModeSec}
                  onChange={(e) => { setSlowModeSec(Number(e.target.value)); onNotify('Slow-mode updated!', 'info'); }}
                  className="rounded-lg bg-cbox-surface border border-cbox-border px-2 py-1 text-xs font-semibold text-cbox-text"
                >
                  <option value={0}>Off</option>
                  <option value={5}>5s</option>
                  <option value={15}>15s</option>
                  <option value={60}>60s</option>
                </select>
              </div>
            )}

            <div className="pt-2 border-t border-cbox-border/60 space-y-2">
              {activeComm.myRole !== 'OWNER' && (
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/communities/${activeComm.id}/leave`, { method: 'DELETE' });
                    leaveVoiceChannel();
                    setActiveComm(null);
                    setHubInfoOpen(false);
                    loadCommunities();
                    onNotify('Left community.', 'info');
                  }}
                  className="w-full py-2.5 rounded-2xl bg-cbox-elevated/80 border border-cbox-border text-xs font-bold text-cbox-text flex items-center justify-center gap-1.5"
                >
                  <LogOut className="h-4 w-4" /> Leave Community
                </button>
              )}

              {canDelete && (
                <button
                  type="button"
                  onClick={() => setDeleteTarget(activeComm)}
                  className="w-full py-2.5 rounded-2xl bg-cbox-danger/10 border border-cbox-danger/30 text-xs font-bold text-cbox-danger flex items-center justify-center gap-1.5 hover:bg-cbox-danger/15 transition"
                >
                  <Trash2 className="h-4 w-4" /> Delete Community Permanently
                </button>
              )}
            </div>
          </div>
        </Modal>

        {/* Python AI Catch Up Modal */}
        <Modal open={summaryOpen} onClose={() => setSummaryOpen(false)} title={`✨ AI Catch Up · #${activeChannel?.name || 'general'}`} maxWidthClass="max-w-md">
          {!summaryData ? (
            <LoadingSkeleton rows={2} />
          ) : (
            <div className="space-y-3">
              <p className="text-[11px] font-semibold text-cbox-muted">Top highlights from {summaryData.messageCount} messages:</p>
              <ul className="space-y-2">
                {summaryData.bullets.map((b, i) => (
                  <li key={i} className="p-2.5 rounded-2xl bg-cbox-elevated/70 border border-cbox-border/70 text-xs text-cbox-text">{b}</li>
                ))}
              </ul>
              {summaryData.keywords.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {summaryData.keywords.map((kw) => (
                    <span key={kw} className="px-2.5 py-0.5 rounded-full bg-cbox-accent/15 text-cbox-accent text-[11px] font-bold">#{kw}</span>
                  ))}
                </div>
              )}
            </div>
          )}
        </Modal>

        {/* Set Countdown Modal */}
        <Modal open={countdownEditOpen} onClose={() => setCountdownEditOpen(false)} title="Set Live Event Countdown" maxWidthClass="max-w-sm">
          <form onSubmit={handleSaveCountdown} className="space-y-3">
            <input type="text" maxLength={80} value={cdTitleInput} onChange={(e) => setCdTitleInput(e.target.value)} placeholder="Event title (e.g. Gaming Night)" className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text" />
            <input type="datetime-local" value={cdDateInput} onChange={(e) => setCdDateInput(e.target.value)} className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text" />
            <button type="submit" className="w-full py-2.5 rounded-full cb-cobalt-bubble text-xs font-bold">Save Countdown</button>
          </form>
        </Modal>

        {/* Add Channel Modal */}
        <Modal open={addChannelOpen} onClose={() => setAddChannelOpen(false)} title="Create Channel" maxWidthClass="max-w-sm">
          <form onSubmit={handleCreateChannel} className="space-y-3">
            <input type="text" required maxLength={32} value={chanName} onChange={(e) => setChanName(e.target.value)} placeholder="e.g. announcements or gaming-vc" className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-sm text-cbox-text" />
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setChanType('TEXT')} className={`py-2 rounded-xl text-xs font-bold border ${chanType === 'TEXT' ? 'bg-cbox-accent text-white border-cbox-accent' : 'border-cbox-border text-cbox-muted'}`}># Text</button>
              <button type="button" onClick={() => setChanType('VOICE')} className={`py-2 rounded-xl text-xs font-bold border ${chanType === 'VOICE' ? 'bg-emerald-500 text-white border-emerald-500' : 'border-cbox-border text-cbox-muted'}`}>🔊 Voice</button>
            </div>
            <button type="submit" className="w-full py-2.5 rounded-full cb-cobalt-bubble text-xs font-bold">Create Channel</button>
          </form>
        </Modal>

        {/* Delete Community Confirmation Modal */}
        <Modal open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} title={`Delete "${deleteTarget?.name}"?`} maxWidthClass="max-w-sm">
          <div className="space-y-4">
            <p className="text-xs text-cbox-muted">This will permanently delete this community, all its channels, and messages. This action cannot be undone.</p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} className="px-4 py-2 rounded-full border border-cbox-border text-xs font-semibold">Cancel</button>
              <button type="button" disabled={deleting} onClick={confirmDeleteCommunity} className="px-4 py-2 rounded-full bg-cbox-danger text-white text-xs font-bold">
                {deleting ? 'Deleting…' : 'Delete Forever'}
              </button>
            </div>
          </div>
        </Modal>

        <UserProfileModal username={profileUsername} onClose={() => setProfileUsername(null)} onNotify={onNotify} />
      </div>
    );
  }

  // ===================== COMMUNITIES HUB DIRECTORY =====================
  return (
    <div className="space-y-5 animate-fade-slide">
      <div className="rounded-3xl cb-bento-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-cbox-text flex items-center gap-2">
            <Compass className="h-5 w-5 text-cbox-accent" /> Communities
          </h1>
          <p className="text-xs text-cbox-muted mt-0.5">
            Apple Glass Discord-style hubs with Text channels, compact Voice Lounges, Watch Party & live polls.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full cb-cobalt-bubble text-xs font-bold shadow-sm"
        >
          <Plus className="h-4 w-4" /> Create Community
        </button>
      </div>

      <form onSubmit={handleJoinByCode} className="flex gap-2">
        <input
          type="text"
          value={joinCode}
          onChange={(e) => setJoinCode(e.target.value)}
          placeholder="Join private or public community via invite code…"
          className="flex-1 rounded-full cb-bento-card px-4 py-2.5 text-xs text-cbox-text focus:outline-none"
        />
        <button type="submit" disabled={!joinCode.trim()} className="px-4 py-2.5 rounded-full cb-cobalt-bubble text-xs font-bold disabled:opacity-40">
          Join
        </button>
      </form>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : (
        <>
          <div className="space-y-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-cbox-muted px-1">Your Communities ({mine.length})</h2>
            {mine.length === 0 ? (
              <EmptyState
                icon={<Compass className="h-6 w-6" />}
                title="No communities joined yet"
                description="Create your own community hub or join a public one below!"
              />
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {mine.map((c) => {
                  const isMuted = Boolean(mutedHubs[c.id]);
                  const canDel = c.myRole === 'OWNER' || currentUser.role === 'DEVELOPER';
                  return (
                    <div key={c.id} className="rounded-3xl cb-bento-card p-4 flex items-center justify-between gap-3 hover:-translate-y-0.5">
                      <button type="button" onClick={() => openCommunity(c)} className="min-w-0 flex-1 text-left">
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-sm font-extrabold text-cbox-text truncate">{c.name}</h3>
                          {c.isPublic ? <Globe className="h-3.5 w-3.5 text-cbox-accent shrink-0" /> : <Lock className="h-3.5 w-3.5 text-cbox-muted shrink-0" />}
                          {isMuted && <BellOff className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
                        </div>
                        <p className="text-xs text-cbox-muted truncate mt-0.5">{c.description || `${c.memberCount} members`}</p>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleMuteHub(c.id, c.name)}
                          title={isMuted ? 'Unmute Community' : 'Mute Community'}
                          className={`h-8 w-8 rounded-full border flex items-center justify-center transition ${
                            isMuted ? 'bg-amber-500/15 border-amber-400/40 text-amber-500' : 'bg-cbox-surface/70 border-cbox-border text-cbox-muted hover:text-cbox-text'
                          }`}
                        >
                          {isMuted ? <BellOff className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
                        </button>
                        {canDel && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(c)}
                            title="Delete Community"
                            className="h-8 w-8 rounded-full bg-cbox-danger/10 border border-cbox-danger/25 text-cbox-danger flex items-center justify-center hover:bg-cbox-danger/20 transition"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {discover.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-cbox-muted px-1">Discover Public Communities</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                {discover.map((c) => (
                  <div key={c.id} className="rounded-3xl cb-bento-card p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-cbox-text truncate">{c.name}</h3>
                      <p className="text-xs text-cbox-muted truncate">{c.description || `${c.memberCount} members`}</p>
                    </div>
                    <button type="button" onClick={() => handleJoinPublic(c)} className="px-3.5 py-1.5 rounded-full cb-cobalt-bubble text-xs font-bold shrink-0">
                      Join
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Community Hub" maxWidthClass="max-w-md">
        <form onSubmit={handleCreateCommunity} className="space-y-3">
          <input type="text" required maxLength={48} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Community name (e.g. Creators Hub)" className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-sm text-cbox-text" />
          <textarea rows={2} maxLength={200} value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="Short description..." className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text" />
          <label className="flex items-center gap-2 text-xs font-semibold text-cbox-text">
            <input type="checkbox" checked={newPublic} onChange={(e) => setNewPublic(e.target.checked)} />
            Public community (listed in Discover)
          </label>
          <button type="submit" className="w-full py-2.5 rounded-full cb-cobalt-bubble text-xs font-bold">Create Hub</button>
        </form>
      </Modal>

      <Modal open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} title={`Delete "${deleteTarget?.name}"?`} maxWidthClass="max-w-sm">
        <div className="space-y-4">
          <p className="text-xs text-cbox-muted">This will permanently delete this community, all its channels, and messages.</p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDeleteTarget(null)} className="px-4 py-2 rounded-full border border-cbox-border text-xs font-semibold">Cancel</button>
            <button type="button" disabled={deleting} onClick={confirmDeleteCommunity} className="px-4 py-2 rounded-full bg-cbox-danger text-white text-xs font-bold">
              {deleting ? 'Deleting…' : 'Delete Forever'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

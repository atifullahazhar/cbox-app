import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  UserPlus,
  MessageCircle,
  Inbox,
  Send,
  ArrowLeft,
  Ban,
  Lock,
  Timer,
  EyeOff,
  Phone,
  Video,
  Star,
  Clock,
  ChevronDown,
  Trash2,
  Download,
  Images,
  Pin,
  X,
  MoreVertical,
  Palette,
  User,
  Sparkles,
  BarChart2,
  Bookmark,
  PhoneCall,
  Plus,
} from 'lucide-react';
import type {
  ChatMessage,
  ChatRequestItem,
  FriendListItem,
  FriendRequestItem,
  LookupResult,
  SafeUser,
  ScheduledMessageItem,
} from '../types';
import { apiFetch, apiUploadWithProgress } from '../lib/api';
import { getSocket } from '../lib/socket';
import { Tabs } from '../components/ui/Tabs';
import { FriendRow } from '../components/chat/FriendRow';
import { RequestCard } from '../components/chat/RequestCard';
import { ChatBubble } from '../components/chat/ChatBubble';
import { MessageComposer } from '../components/chat/MessageComposer';
import { GroupChatPanel } from '../components/chat/GroupChatPanel';
import { CHAT_WALLPAPERS, RankBadges, getWallpaperClass } from '../components/ui/RankBadge';
import { UserProfileModal } from '../components/profile/UserProfileModal';
import { ReportModal } from '../components/ui/ReportModal';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton';
import { Modal } from '../components/ui/Modal';

interface ChatScreenProps {
  currentUser: SafeUser;
  isOnline: boolean;
  onBadgeCountChange: (count: number) => void;
  onStartCall: (friend: SafeUser, kind: 'audio' | 'video') => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

type ChatTab = 'general' | 'groups' | 'sent' | 'received';

export const ChatScreen: React.FC<ChatScreenProps> = ({
  currentUser,
  isOnline,
  onBadgeCountChange,
  onStartCall,
  onNotify,
}) => {
  const [tab, setTab] = useState<ChatTab>('general');
  const [filterText, setFilterText] = useState('');
  const [loading, setLoading] = useState(true);

  const [friends, setFriends] = useState<FriendListItem[]>([]);
  const [sentRequests, setSentRequests] = useState<FriendRequestItem[]>([]);
  const [receivedRequests, setReceivedRequests] = useState<FriendRequestItem[]>([]);

  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const [lookupInput, setLookupInput] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupResult, setLookupResult] = useState<LookupResult | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const [activeFriend, setActiveFriend] = useState<FriendListItem | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [disappearSeconds, setDisappearSeconds] = useState(0);
  const [chatWallpaper, setChatWallpaper] = useState('default');
  const [wallpaperOpen, setWallpaperOpen] = useState(false);
  const [incomingChatReqs, setIncomingChatReqs] = useState<ChatRequestItem[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [friendTyping, setFriendTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const [blockTarget, setBlockTarget] = useState<SafeUser | null>(null);
  const [reportUser, setReportUser] = useState<SafeUser | null>(null);
  const [blocking, setBlocking] = useState(false);
  const [profileUsername, setProfileUsername] = useState<string | null>(null);
  const [publicProfiles, setPublicProfiles] = useState<Array<{ user: SafeUser; relationship: string }>>([]);
  const [publicSearch, setPublicSearch] = useState('');
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatSearch, setInChatSearch] = useState('');
  const [starredModalOpen, setStarredModalOpen] = useState(false);
  const [starredMsgs, setStarredMsgs] = useState<ChatMessage[]>([]);
  const [forwardMsg, setForwardMsg] = useState<ChatMessage | null>(null);
  const [viewOncePopup, setViewOncePopup] = useState<{ url: string; kind: string } | null>(null);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduledList, setScheduledList] = useState<ScheduledMessageItem[]>([]);
  const [schedText, setSchedText] = useState('');
  const [schedTime, setSchedTime] = useState('');
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [chatInfoOpen, setChatInfoOpen] = useState(false);
  // CB1.1 24h Floating Notes, Saved Messages Cloud, Call History & Per-Chat Bubble Accent
  const [chatNotes, setChatNotes] = useState<Array<{ userId: string; username: string; nickname: string; avatarUrl: string | null; noteText: string }>>([]);
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [myNoteInput, setMyNoteInput] = useState('');
  const [savedCloudOpen, setSavedCloudOpen] = useState(false);
  const [savedCloudNotes, setSavedCloudNotes] = useState<Array<{ id: string; text: string; createdAt: string }>>(() => {
    try { return JSON.parse(localStorage.getItem('cbox_saved_cloud') || '[]'); } catch { return []; }
  });
  const [savedCloudInput, setSavedCloudInput] = useState('');
  const [callLogOpen, setCallLogOpen] = useState(false);
  const [callLogs, setCallLogs] = useState<Array<{ id: string; username: string; nickname: string; kind: 'audio' | 'video'; time: string }>>(() => {
    try { return JSON.parse(localStorage.getItem('cbox_call_logs') || '[]'); } catch { return []; }
  });
  const [chatAccents, setChatAccents] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem('cbox_chat_accents') || '{}'); } catch { return {}; }
  });

  function logAndStartCall(friend: SafeUser, kind: 'audio' | 'video') {
    const entry = { id: `${Date.now()}`, username: friend.username, nickname: friend.primaryNickname, kind, time: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) };
    setCallLogs((prev) => {
      const next = [entry, ...prev].slice(0, 30);
      localStorage.setItem('cbox_call_logs', JSON.stringify(next));
      return next;
    });
    onStartCall(friend, kind);
  }

  const [summaryModalOpen, setSummaryModalOpen] = useState(false);
  const [summaryData, setSummaryData] = useState<{ bullets: string[]; keywords: string[]; messageCount: number } | null>(null);
  const [wrappedModalOpen, setWrappedModalOpen] = useState(false);
  const [wrappedData, setWrappedData] = useState<{ totalMessages: number; vibeScore: number; vibeLabel: string; peakHour: string; topEmojis: string[]; avgLength: number } | null>(null);
  const [unreadDividerCount, setUnreadDividerCount] = useState(0);
  const [scrolledUnread, setScrolledUnread] = useState(0);
  const [chatFolder, setChatFolder] = useState<'all' | 'unread' | 'streaks'>('all');
  const [pinnedMessageId, setPinnedMessageId] = useState<string | null>(null);
  const [mediaGalleryOpen, setMediaGalleryOpen] = useState(false);
  const [galleryData, setGalleryData] = useState<{ media: Array<{ id: string; url: string; kind: string; caption: string }>; links: Array<{ id: string; url: string }> }>({ media: [], links: [] });
  const [customNicknames, setCustomNicknames] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem('cbox_custom_nicknames') || '{}'); } catch { return {}; }
  });

  function syncTotalBadge(friendList: FriendListItem[], reqList: FriendRequestItem[]) {
    const unread = friendList.reduce((acc, f) => acc + (f.unreadCount || 0), 0);
    onBadgeCountChange(unread + reqList.length);
  }

  async function refreshHub() {
    setLoading(true);
    try {
      const [gRes, sRes, rRes, pubRes] = await Promise.all([
        apiFetch<{ friends: FriendListItem[] }>('/api/friends/general'),
        apiFetch<{ requests: FriendRequestItem[] }>('/api/friends/requests/sent'),
        apiFetch<{ requests: FriendRequestItem[] }>('/api/friends/requests/received'),
        apiFetch<{ users: Array<{ user: SafeUser; relationship: string }> }>('/api/friends/discover-public').catch(() => ({ users: [] })),
      ]);
      setFriends(gRes.friends);
      try { localStorage.setItem('cbox_friends_cache', JSON.stringify(gRes.friends.slice(0, 30))); } catch {}
      apiFetch<{ notes: typeof chatNotes }>('/api/profile/me/notes').then((nr) => setChatNotes(nr.notes || [])).catch(() => {});
      setSentRequests(sRes.requests);
      setReceivedRequests(rRes.requests);
      setPublicProfiles(pubRes.users || []);
      syncTotalBadge(gRes.friends, rRes.requests);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load chat hub.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refreshHub();
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-chat-fullscreen', activeFriend ? 'true' : 'false');
    return () => document.documentElement.setAttribute('data-chat-fullscreen', 'false');
  }, [activeFriend]);

  useEffect(() => {
    syncTotalBadge(friends, receivedRequests);
  }, [friends, receivedRequests]);

  function markConversationRead(convId: string) {
    apiFetch(`/api/chat/conversations/${convId}/read`, { method: 'POST' }).catch(() => {});
    setFriends((prev) => prev.map((f) => (f.conversationId === convId ? { ...f, unreadCount: 0 } : f)));
  }

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const onMessageNew = (msg: ChatMessage) => {
      const isActive = msg.conversationId === activeConversationId;
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        if (msg.clientTempId && prev.some((m) => m.id === msg.clientTempId)) {
          return prev.map((m) => (m.id === msg.clientTempId ? msg : m));
        }
        if (isActive) return [...prev, msg];
        return prev;
      });
      if (isActive && msg.senderId !== currentUser.id) {
        markConversationRead(msg.conversationId);
        setFriendTyping(false);
        if (showScrollBtn) setScrolledUnread((c) => c + 1);
      }
      setFriends((prev) =>
        prev.map((item) =>
          item.conversationId === msg.conversationId
            ? {
                ...item,
                unreadCount: !isActive && msg.senderId !== currentUser.id ? (item.unreadCount || 0) + 1 : item.unreadCount,
                lastMessage: {
                  id: msg.id,
                  senderId: msg.senderId,
                  content: msg.mediaKind === 'IMAGE' ? msg.content || '📷 Photo' : msg.mediaKind === 'AUDIO' ? '🎤 Voice note' : msg.content,
                  createdAt: msg.createdAt,
                },
              }
            : item
        )
      );
    };

    const onMessageUpdated = (msg: ChatMessage) => setMessages((prev) => prev.map((m) => (m.id === msg.id ? msg : m)));
    const onMessageRead = ({ conversationId }: { conversationId: string }) => {
      if (conversationId === activeConversationId) {
        setMessages((prev) => prev.map((m) => (m.senderId === currentUser.id ? { ...m, deliveryState: 'READ' } : m)));
      }
    };
    const onDisappear = (data: { conversationId: string; disappearAfterSeconds: number }) => {
      if (data.conversationId === activeConversationId) setDisappearSeconds(data.disappearAfterSeconds);
    };
    const onTyping = (data: { conversationId: string; userId: string; isTyping: boolean }) => {
      if (data.conversationId === activeConversationId && data.userId !== currentUser.id) setFriendTyping(data.isTyping);
    };
    const onPresence = ({ userId, online }: { userId: string; online: boolean }) => {
      setFriends((prev) => prev.map((f) => (f.friend.id === userId ? { ...f, online } : f)));
      setActiveFriend((prev) => (prev && prev.friend.id === userId ? { ...prev, online } : prev));
    };
    const onRequestReceived = (req: FriendRequestItem) => {
      setReceivedRequests((prev) => (prev.some((r) => r.id === req.id) ? prev : [req, ...prev]));
      onNotify(`New friend request from @${req.user.username}`, 'info');
    };
    const onRefresh = () => refreshHub();

    socket.on('message:new', onMessageNew);
    socket.on('message:updated', onMessageUpdated);
    socket.on('message:read', onMessageRead);
    socket.on('conversation:disappear', onDisappear);
    socket.on('chat:typing', onTyping);
    socket.on('presence:update', onPresence);
    socket.on('friend:request:received', onRequestReceived);
    socket.on('friend:request:accepted', onRefresh);
    socket.on('friend:request:updated', onRefresh);
    socket.on('friend:request:canceled', onRefresh);

    return () => {
      socket.off('message:new', onMessageNew);
      socket.off('message:updated', onMessageUpdated);
      socket.off('message:read', onMessageRead);
      socket.off('conversation:disappear', onDisappear);
      socket.off('chat:typing', onTyping);
      socket.off('presence:update', onPresence);
      socket.off('friend:request:received', onRequestReceived);
      socket.off('friend:request:accepted', onRefresh);
      socket.off('friend:request:updated', onRefresh);
      socket.off('friend:request:canceled', onRefresh);
    };
  }, [activeConversationId, currentUser.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, friendTyping]);

  const vaultCount = useMemo(() => friends.filter((f) => f.hiddenInVault).length, [friends]);

  const filteredFriends = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return friends.filter((f) => {
      if (Boolean(f.hiddenInVault) !== vaultUnlocked) return false;
      if (!q) return true;
      return f.friend.username.toLowerCase().includes(q) || f.friend.primaryNickname.toLowerCase().includes(q);
    });
  }, [friends, filterText, vaultUnlocked]);

  async function handleUnlockVault(e: React.FormEvent) {
    e.preventDefault();
    setPinError(null);
    try {
      await apiFetch('/api/auth/secret-pin/verify', { method: 'POST', body: JSON.stringify({ pin: pinInput }) });
      setVaultUnlocked(true);
      setPinModalOpen(false);
      setPinInput('');
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Incorrect PIN.');
    }
  }

  async function openConversation(item: FriendListItem) {
    setActiveFriend(item);
    setChatInfoOpen(false);
    setUnreadDividerCount(item.unreadCount || 0);
    setScrolledUnread(0);
    setDisappearSeconds(item.disappearAfterSeconds || 0);
    setFriendTyping(false);
    setReplyTo(null);
    setLoadingMessages(true);
    setMessages([]);
    try {
      let convId = item.conversationId;
      if (!convId) {
        const created = await apiFetch<{ conversation: { id: string } }>(
          `/api/chat/conversations/with/${item.friend.id}`,
          { method: 'POST' }
        );
        convId = created.conversation.id;
        setFriends((prev) => prev.map((f) => (f.friend.id === item.friend.id ? { ...f, conversationId: convId } : f)));
      }
      setActiveConversationId(convId);
      const res = await apiFetch<{ conversation: { disappearAfterSeconds: number }; messages: ChatMessage[] }>(
        `/api/chat/conversations/${convId}/messages`
      );
      setMessages(res.messages);
      setDisappearSeconds(res.conversation.disappearAfterSeconds || 0);
      markConversationRead(convId);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to open conversation.', 'error');
      setActiveFriend(null);
      setActiveConversationId(null);
    } finally {
      setLoadingMessages(false);
    }
  }

  async function handleToggleVaultForActive() {
    if (!activeConversationId || !activeFriend) return;
    const nextHidden = !activeFriend.hiddenInVault;
    try {
      await apiFetch(`/api/chat/conversations/${activeConversationId}/vault`, {
        method: 'PATCH',
        body: JSON.stringify({ hidden: nextHidden }),
      });
      setFriends((prev) =>
        prev.map((f) => (f.conversationId === activeConversationId ? { ...f, hiddenInVault: nextHidden } : f))
      );
      setActiveFriend((prev) => (prev ? { ...prev, hiddenInVault: nextHidden } : prev));
      onNotify(nextHidden ? 'Chat moved to Secret Vault.' : 'Chat restored to General.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update vault.', 'error');
    }
  }

  async function handleSetDisappear(seconds: number) {
    if (!activeConversationId) return;
    try {
      await apiFetch(`/api/chat/conversations/${activeConversationId}/disappear`, {
        method: 'PATCH',
        body: JSON.stringify({ seconds }),
      });
      setDisappearSeconds(seconds);
      onNotify(seconds === 0 ? 'Disappearing timer off.' : 'Disappearing timer updated.', 'info');
    } catch {}
  }

  function handleTypingChange(isTyping: boolean) {
    const socket = getSocket();
    if (socket && activeConversationId) socket.emit('chat:typing', { conversationId: activeConversationId, isTyping });
  }

  async function sendMessage(content: string, retryTempId?: string) {
    if (!activeConversationId) return;
    const tempId = retryTempId || `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const replyRef = replyTo;
    setReplyTo(null);
    const optimistic: ChatMessage = {
      id: tempId,
      conversationId: activeConversationId,
      senderId: currentUser.id,
      clientTempId: tempId,
      content,
      replyTo: replyRef ? { id: replyRef.id, senderId: replyRef.senderId, content: replyRef.content } : null,
      deliveryState: 'SENDING',
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) =>
      retryTempId ? prev.map((m) => (m.id === retryTempId ? optimistic : m)) : [...prev, optimistic]
    );
    if (!isOnline) {
      setMessages((prev) => prev.map((m) => (m.id === tempId ? { ...m, deliveryState: 'FAILED' } : m)));
      return;
    }
    try {
      const res = await apiFetch<{ message: ChatMessage }>(
        `/api/chat/conversations/${activeConversationId}/messages`,
        { method: 'POST', body: JSON.stringify({ content, clientTempId: tempId, replyToId: replyRef?.id }) }
      );
      setMessages((prev) => prev.map((m) => (m.id === tempId ? res.message : m)));
      if (/^@ai\s+/i.test(content)) {
        const q = content.replace(/^@ai\s+/i, '').trim();
        apiFetch<{ reply: string }>('/api/chat/ai/ask', { method: 'POST', body: JSON.stringify({ prompt: q }) })
          .then((aiRes) => {
            if (aiRes.reply) onNotify(`🤖 ChatterAI: ${aiRes.reply}`, 'info');
          })
          .catch(() => {});
      }
    } catch {
      setMessages((prev) => prev.map((m) => (m.id === tempId ? { ...m, deliveryState: 'FAILED' } : m)));
    }
  }

  async function handleSendMedia(file: File, caption: string, isViewOnce = false) {
    if (!activeConversationId) return;
    const fd = new FormData();
    fd.append('file', file);
    if (caption) fd.append('caption', caption);
    if (isViewOnce) fd.append('isViewOnce', 'true');
    if (replyTo) fd.append('replyToId', replyTo.id);
    setReplyTo(null);
    try {
      const res = await apiUploadWithProgress<{ message: ChatMessage }>(
        `/api/chat/conversations/${activeConversationId}/media`,
        fd
      );
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Media upload failed.', 'error');
    }
  }

  async function handleReact(messageId: string, emoji: string) {
    try {
      const res = await apiFetch<{ message: ChatMessage }>(`/api/chat/messages/${messageId}/reactions`, {
        method: 'POST',
        body: JSON.stringify({ emoji }),
      });
      setMessages((prev) => prev.map((m) => (m.id === messageId ? res.message : m)));
    } catch {}
  }

  async function handleEditMessage(messageId: string, content: string) {
    try {
      const res = await apiFetch<{ message: ChatMessage }>(`/api/chat/messages/${messageId}`, {
        method: 'PATCH',
        body: JSON.stringify({ content }),
      });
      setMessages((prev) => prev.map((m) => (m.id === messageId ? res.message : m)));
    } catch {}
  }

  async function handleDeleteMessage(messageId: string) {
    try {
      const res = await apiFetch<{ message: ChatMessage }>(`/api/chat/messages/${messageId}`, { method: 'DELETE' });
      setMessages((prev) => prev.map((m) => (m.id === messageId ? res.message : m)));
    } catch {}
  }

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    if (!lookupInput.trim()) return;
    setLookupBusy(true);
    setLookupError(null);
    setLookupResult(null);
    try {
      const res = await apiFetch<LookupResult>(`/api/friends/lookup?username=${encodeURIComponent(lookupInput.trim())}`);
      setLookupResult(res);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'User lookup failed.');
    } finally {
      setLookupBusy(false);
    }
  }

  async function handleSendRequest(username: string) {
    setActionBusyId('send');
    try {
      const res = await apiFetch<{ request: FriendRequestItem }>('/api/friends/requests', {
        method: 'POST',
        body: JSON.stringify({ username }),
      });
      setSentRequests((prev) => [res.request, ...prev]);
      setLookupResult(null);
      setLookupInput('');
      onNotify(`Friend request sent to @${username}.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not send request.', 'error');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleAccept(requestId: string) {
    setActionBusyId(requestId);
    try {
      await apiFetch(`/api/friends/requests/${requestId}/accept`, { method: 'POST' });
      onNotify('Friend request accepted.', 'success');
      await refreshHub();
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleDeny(requestId: string) {
    setActionBusyId(requestId);
    try {
      await apiFetch(`/api/friends/requests/${requestId}/deny`, { method: 'POST' });
      setReceivedRequests((prev) => prev.filter((r) => r.id !== requestId));
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleCancelSent(requestId: string) {
    setActionBusyId(requestId);
    try {
      await apiFetch(`/api/friends/requests/${requestId}`, { method: 'DELETE' });
      setSentRequests((prev) => prev.filter((r) => r.id !== requestId));
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleConfirmBlock() {
    if (!blockTarget) return;
    setBlocking(true);
    try {
      await apiFetch('/api/friends/blocks', { method: 'POST', body: JSON.stringify({ userId: blockTarget.id }) });
      if (activeFriend?.friend.id === blockTarget.id) {
        setActiveFriend(null);
        setActiveConversationId(null);
        setMessages([]);
      }
      setBlockTarget(null);
      onNotify(`Blocked @${blockTarget.username}.`, 'success');
      await refreshHub();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to block user.', 'error');
    } finally {
      setBlocking(false);
    }
  }

  if (tab === 'groups') {
    return (
      <div className="space-y-4 animate-fade-slide">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-cbox-text">Groups & Communities</h1>
            <p className="text-xs text-cbox-muted">Group chats, invite links, @mentions & live polls.</p>
          </div>
        </div>
        <Tabs
          active={tab}
          onChange={setTab}
          options={[
            { id: 'general', label: 'General', badge: filteredFriends.length },
            { id: 'groups', label: 'Groups' },
            { id: 'sent', label: 'Sent', badge: sentRequests.length },
            { id: 'received', label: 'Received', badge: receivedRequests.length },
          ]}
        />
        <GroupChatPanel currentUserId={currentUser.id} friends={friends} onNotify={onNotify} />
      </div>
    );
  }

  const conversationPanel = activeFriend ? (
    <section data-chat-accent={chatAccents[activeFriend.friend.id] || "cobalt"} className="flex flex-col h-[100dvh] md:h-[calc(100dvh-4.5rem)] rounded-none md:rounded-3xl border-0 md:border border-cbox-border/80 cb-bento-card overflow-hidden shadow-soft animate-fade-slide">
      {/* Sleek 3-Button Apple Glass Chat Header */}
      <header className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 pt-safe border-b border-cbox-border/60 bg-cbox-surface/80 backdrop-blur-xl shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              setActiveFriend(null);
              setActiveConversationId(null);
              setChatInfoOpen(false);
            }}
            aria-label="Back to chats"
            className="lg:hidden p-2 -ml-1 rounded-full hover:bg-cbox-elevated text-cbox-text transition"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setChatInfoOpen(true)}
            className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-90 transition"
          >
            <Avatar
              src={activeFriend.friend.avatarUrl}
              name={customNicknames[activeFriend.friend.id] || activeFriend.friend.primaryNickname}
              size="md"
              online={activeFriend.online}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="text-[15px] font-bold text-cbox-text truncate leading-tight">
                  {customNicknames[activeFriend.friend.id] || activeFriend.friend.primaryNickname}
                </h2>
                <RankBadges userRole={activeFriend.friend.role} isVerified={activeFriend.friend.isVerified} />
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-cbox-muted truncate mt-0.5">
                {friendTyping ? (
                  <span className="text-cbox-accent font-semibold">typing…</span>
                ) : activeFriend.online ? (
                  <span className="inline-flex items-center gap-1 text-emerald-500 font-semibold">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Online
                  </span>
                ) : (
                  <span>@{activeFriend.friend.username}</span>
                )}
                {activeFriend.friend.customStatusText && !friendTyping && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-cbox-elevated/90 border border-cbox-border/60 text-[10px] font-medium text-cbox-text truncate max-w-[130px]">
                    {activeFriend.friend.customStatusEmoji || '✨'} {activeFriend.friend.customStatusText}
                  </span>
                )}
              </div>
            </div>
          </button>
        </div>

        {/* Clean 3-Button Action Cluster */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => logAndStartCall(activeFriend.friend, 'audio')}
            title="Voice Call"
            className="h-9 w-9 rounded-full bg-cbox-elevated/85 border border-cbox-border/80 text-cbox-accent hover:bg-cbox-accent/15 flex items-center justify-center transition"
          >
            <Phone className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => logAndStartCall(activeFriend.friend, 'video')}
            title="Video Call"
            className="h-9 w-9 rounded-full bg-cbox-elevated/85 border border-cbox-border/80 text-cbox-violet hover:bg-cbox-violet/15 flex items-center justify-center transition"
          >
            <Video className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setChatInfoOpen(true)}
            title="Chat Info & Settings"
            aria-label="Chat Info & Settings"
            className="h-9 w-9 rounded-full bg-cbox-elevated/85 border border-cbox-border/80 text-cbox-text hover:bg-cbox-elevated flex items-center justify-center transition"
          >
            <MoreVertical className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Optional In-Chat Search Strip */}
      {inChatSearchOpen && (
        <div className="px-3 py-2 border-b border-cbox-border/60 bg-cbox-surface/85 backdrop-blur-md flex items-center gap-2 shrink-0">
          <Search className="h-3.5 w-3.5 text-cbox-muted shrink-0" />
          <input
            type="text"
            value={inChatSearch}
            onChange={(e) => setInChatSearch(e.target.value)}
            placeholder="Search messages in this chat…"
            autoFocus
            className="flex-1 bg-transparent text-xs text-cbox-text focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              setInChatSearch('');
              setInChatSearchOpen(false);
            }}
            className="p-1 rounded-full text-cbox-muted hover:text-cbox-text"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Floating Frosted Pinned Message Pill */}
      {pinnedMessageId && (() => {
        const pm = messages.find((x) => x.id === pinnedMessageId);
        if (!pm) return null;
        return (
          <div className="mx-3 mt-2 px-3.5 py-2 rounded-2xl cb-bento-card flex items-center justify-between gap-2 text-xs shadow-sm shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Pin className="h-3.5 w-3.5 text-cbox-accent shrink-0" />
              <span className="font-bold text-cbox-accent shrink-0">Pinned:</span>
              <span className="text-cbox-text truncate">{pm.content || (pm.mediaKind ? `[${pm.mediaKind}]` : 'Pinned message')}</span>
            </div>
            <button
              type="button"
              onClick={async () => {
                setPinnedMessageId(null);
                if (activeConversationId) {
                  await apiFetch(`/api/chat/conversations/${activeConversationId}/pin`, { method: 'PATCH', body: JSON.stringify({ messageId: null }) }).catch(() => {});
                }
              }}
              className="p-1 rounded-full text-cbox-muted hover:text-cbox-text"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })()}

      {/* Message Canvas with Subtle Glass Mesh / Custom Wallpaper */}
      <div
        onScroll={(e) => {
          const el = e.currentTarget;
          const farUp = el.scrollHeight - el.scrollTop - el.clientHeight > 180;
          setShowScrollBtn(farUp);
          if (!farUp) setScrolledUnread(0);
        }}
        className={`relative flex-1 overflow-y-auto px-3 sm:px-4 py-3 ${getWallpaperClass(chatWallpaper)}`}
      >
        {loadingMessages ? (
          <LoadingSkeleton rows={4} />
        ) : messages.length === 0 ? (
          <EmptyState
            icon={<MessageCircle className="h-6 w-6" />}
            title={`Start chatting with ${customNicknames[activeFriend.friend.id] || activeFriend.friend.primaryNickname}`}
            description="Send messages, voice notes, live polls, ||spoilers||, or tap the call icons above."
          />
        ) : (
          (() => {
            const visibleMsgs = inChatSearch.trim()
              ? messages.filter((m) => m.content.toLowerCase().includes(inChatSearch.trim().toLowerCase()))
              : messages;
            const unreadStartIdx =
              unreadDividerCount > 0 && visibleMsgs.length >= unreadDividerCount
                ? visibleMsgs.length - unreadDividerCount
                : -1;

            return visibleMsgs.map((m, idx, arr) => {
              const currTime = new Date(m.createdAt).getTime();
              const dayStr = new Date(m.createdAt).toDateString();
              const prev = idx > 0 ? arr[idx - 1] : null;
              const next = idx < arr.length - 1 ? arr[idx + 1] : null;
              const prevDayStr = prev ? new Date(prev.createdAt).toDateString() : null;
              const nextDayStr = next ? new Date(next.createdAt).toDateString() : null;

              const sameAsPrev =
                Boolean(prev) &&
                prev!.senderId === m.senderId &&
                !prev!.deletedAt &&
                !m.deletedAt &&
                dayStr === prevDayStr &&
                Math.abs(currTime - new Date(prev!.createdAt).getTime()) < 180000;

              const sameAsNext =
                Boolean(next) &&
                next!.senderId === m.senderId &&
                !next!.deletedAt &&
                !m.deletedAt &&
                dayStr === nextDayStr &&
                Math.abs(new Date(next!.createdAt).getTime() - currTime) < 180000;

              const todayStr = new Date().toDateString();
              const yestStr = new Date(Date.now() - 86400000).toDateString();
              const dayLabel =
                dayStr === todayStr
                  ? 'Today'
                  : dayStr === yestStr
                    ? 'Yesterday'
                    : new Date(m.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

              return (
                <React.Fragment key={m.id}>
                  {dayStr !== prevDayStr && (
                    <div className="flex justify-center my-3">
                      <span className="px-3 py-0.5 rounded-full cb-bento-card text-[10px] font-bold text-cbox-muted shadow-sm">
                        {dayLabel}
                      </span>
                    </div>
                  )}
                  {idx === unreadStartIdx && (
                    <div className="flex items-center gap-2 my-3">
                      <div className="flex-1 h-px bg-cbox-accent/35" />
                      <span className="px-3 py-0.5 rounded-full bg-cbox-accent/15 border border-cbox-accent/30 text-[10px] font-bold text-cbox-accent">
                        {unreadDividerCount} Unread {unreadDividerCount === 1 ? 'Message' : 'Messages'}
                      </span>
                      <div className="flex-1 h-px bg-cbox-accent/35" />
                    </div>
                  )}
                  <ChatBubble
                    message={m}
                    isOwn={m.senderId === currentUser.id}
                    currentUserId={currentUser.id}
                    friendName={customNicknames[activeFriend.friend.id] || activeFriend.friend.primaryNickname}
                    isFirstInGroup={!sameAsPrev}
                    isLastInGroup={!sameAsNext}
                    onRetry={m.deliveryState === 'FAILED' ? () => sendMessage(m.content, m.id) : undefined}
                    onReply={() => setReplyTo(m)}
                    onReact={(emoji) => handleReact(m.id, emoji)}
                    onEdit={m.senderId === currentUser.id ? (txt) => handleEditMessage(m.id, txt) : undefined}
                    onDelete={m.senderId === currentUser.id ? () => handleDeleteMessage(m.id) : undefined}
                    onStar={async () => {
                      try {
                        const r = await apiFetch<{ isStarred: boolean }>(`/api/chat/messages/${m.id}/star`, { method: 'POST' });
                        setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, isStarred: r.isStarred } : x)));
                        onNotify(r.isStarred ? 'Message starred ⭐' : 'Removed from starred', 'info');
                      } catch {}
                    }}
                    onForward={() => setForwardMsg(m)}
                    onPin={async () => {
                      if (!activeConversationId) return;
                      const nextId = pinnedMessageId === m.id ? null : m.id;
                      setPinnedMessageId(nextId);
                      await apiFetch(`/api/chat/conversations/${activeConversationId}/pin`, { method: 'PATCH', body: JSON.stringify({ messageId: nextId }) }).catch(() => {});
                      onNotify(nextId ? 'Message pinned to top! 📌' : 'Message unpinned.', 'info');
                    }}
                    onOpenViewOnce={async () => {
                      try {
                        const r = await apiFetch<{ mediaUrl: string | null; mediaKind: string }>(`/api/chat/messages/${m.id}/view-once`, { method: 'POST' });
                        if (r.mediaUrl) {
                          setViewOncePopup({ url: r.mediaUrl, kind: r.mediaKind || 'IMAGE' });
                        }
                        if (m.senderId !== currentUser.id) {
                          setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, viewedAt: new Date().toISOString(), mediaUrl: null } : x)));
                        }
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'View-once media already expired.', 'error');
                      }
                    }}
                  />
                </React.Fragment>
              );
            });
          })()
        )}
        <div ref={messagesEndRef} />
        {showScrollBtn && (
          <button
            type="button"
            onClick={() => {
              messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
              setScrolledUnread(0);
            }}
            className="sticky bottom-3 left-full -translate-x-2 z-20 inline-flex items-center gap-1.5 px-3 h-9 rounded-full cb-bento-card text-cbox-accent shadow-lg hover:scale-105 transition font-bold text-xs"
            title="Jump to latest"
          >
            {scrolledUnread > 0 && (
              <span className="px-1.5 py-0.5 rounded-full cb-cobalt-bubble text-[10px] leading-none">
                {scrolledUnread}
              </span>
            )}
            <ChevronDown className="h-4 w-4" />
          </button>
        )}
      </div>

      <MessageComposer
        offline={!isOnline}
        replyTo={replyTo}
        replyAuthorName={replyTo ? (replyTo.senderId === currentUser.id ? 'yourself' : customNicknames[activeFriend.friend.id] || activeFriend.friend.primaryNickname) : undefined}
        onCancelReply={() => setReplyTo(null)}
        onTypingChange={handleTypingChange}
        onSend={(txt) => sendMessage(txt)}
        onSendMedia={handleSendMedia}
        onOpenSchedule={async () => {
          if (!activeConversationId) return;
          setScheduleModalOpen(true);
          try {
            const r = await apiFetch<{ scheduled: ScheduledMessageItem[] }>(`/api/chat/conversations/${activeConversationId}/scheduled`);
            setScheduledList(r.scheduled || []);
          } catch {}
        }}
      />
    </section>
  ) : (
    <div className="hidden lg:flex h-[calc(100dvh-4.5rem)] rounded-2xl border border-cbox-border bg-cbox-surface/60 backdrop-blur-md items-center justify-center p-8">
      <EmptyState
        icon={<MessageCircle className="h-6 w-6" />}
        title="Select a friend to chat or call"
        description="Pick an accepted friend from the General list for 1:1 messaging, voice notes, or video calls."
      />
    </div>
  );

  return (
    <div className="lg:grid lg:grid-cols-[340px_1fr] lg:gap-5 items-start animate-fade-slide">
      <div className={`space-y-4 ${activeFriend ? 'hidden lg:block' : 'block'}`}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-cbox-text">Chat</h1>
            <p className="text-xs text-cbox-muted">{vaultUnlocked ? 'Secret Vault (Unlocked)' : 'Friends, groups & requests'}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (vaultUnlocked) setVaultUnlocked(false);
              else {
                setPinError(null);
                setPinInput('');
                setPinModalOpen(true);
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
              vaultUnlocked ? 'border-cbox-violet bg-cbox-violet text-white' : 'border-cbox-violet/40 bg-cbox-violet/10 text-cbox-violet'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            {vaultUnlocked ? 'Lock' : `Vault${vaultCount > 0 ? ` (${vaultCount})` : ''}`}
          </button>
        </div>

        {/* CB1.1 24h Floating Notes Strip + Quick Saved Cloud & Call Log */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
          <button
            type="button"
            onClick={() => setNoteModalOpen(true)}
            className="flex flex-col items-center gap-1 shrink-0 group"
          >
            <div className="relative">
              <div className="px-2 py-0.5 mb-1 rounded-full cb-bento-card text-[10px] font-semibold text-cbox-accent max-w-[76px] truncate">
                {chatNotes.find((n) => n.userId === currentUser.id)?.noteText || '+ Note'}
              </div>
              <div className="mx-auto w-fit relative">
                <Avatar src={currentUser.avatarUrl} name={currentUser.primaryNickname} size="md" />
                <span className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-cbox-accent text-white flex items-center justify-center ring-2 ring-cbox-surface">
                  <Plus className="h-2.5 w-2.5" />
                </span>
              </div>
            </div>
            <span className="text-[10px] font-semibold text-cbox-muted">Your Note</span>
          </button>

          <button
            type="button"
            onClick={() => setSavedCloudOpen(true)}
            className="flex flex-col items-center gap-1 shrink-0"
          >
            <div className="px-2 py-0.5 mb-1 rounded-full bg-sky-500/15 text-sky-500 text-[10px] font-bold">Cloud</div>
            <div className="h-11 w-11 rounded-full cb-cobalt-bubble flex items-center justify-center shadow-sm">
              <Bookmark className="h-5 w-5" />
            </div>
            <span className="text-[10px] font-semibold text-cbox-muted">Saved</span>
          </button>

          <button
            type="button"
            onClick={() => setCallLogOpen(true)}
            className="flex flex-col items-center gap-1 shrink-0"
          >
            <div className="px-2 py-0.5 mb-1 rounded-full bg-emerald-500/15 text-emerald-500 text-[10px] font-bold">{callLogs.length}</div>
            <div className="h-11 w-11 rounded-full bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 flex items-center justify-center">
              <PhoneCall className="h-5 w-5" />
            </div>
            <span className="text-[10px] font-semibold text-cbox-muted">Calls</span>
          </button>

          {chatNotes.filter((n) => n.userId !== currentUser.id).map((n) => (
            <button
              key={n.userId}
              type="button"
              onClick={() => setProfileUsername(n.username)}
              className="flex flex-col items-center gap-1 shrink-0"
            >
              <div className="px-2 py-0.5 mb-1 rounded-full cb-bento-card text-[10px] font-semibold text-cbox-text max-w-[90px] truncate shadow-sm">
                {n.noteText}
              </div>
              <Avatar src={n.avatarUrl} name={n.nickname} size="md" />
              <span className="text-[10px] font-semibold text-cbox-muted max-w-[64px] truncate">{n.nickname}</span>
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="h-4 w-4 text-cbox-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter friends…"
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-cbox-surface border border-cbox-border text-base sm:text-sm text-cbox-text"
          />
        </div>

        <Tabs
          active={tab}
          onChange={setTab}
          options={[
            { id: 'general', label: vaultUnlocked ? 'Vault' : 'General', badge: filteredFriends.length },
            { id: 'groups', label: 'Groups' },
            { id: 'sent', label: 'Sent', badge: sentRequests.length },
            { id: 'received', label: 'Received', badge: receivedRequests.length },
          ]}
        />

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : tab === 'general' ? (
          filteredFriends.length === 0 ? (
            <EmptyState
              icon={vaultUnlocked ? <Lock className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
              title={vaultUnlocked ? 'No hidden chats in Vault' : 'No friends yet'}
              description={vaultUnlocked ? 'Tap the eye-off icon inside any chat to hide it here.' : 'Open Sent to find a friend by exact username.'}
            />
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5">
                {(['all', 'unread', 'streaks'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setChatFolder(f)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                      chatFolder === f
                        ? 'bg-cbox-accent text-white border-cbox-accent'
                        : 'bg-cbox-surface border-cbox-border text-cbox-muted hover:text-cbox-text'
                    }`}
                  >
                    {f === 'all' ? 'All Chats' : f === 'unread' ? 'Unread' : '🔥 Streaks'}
                  </button>
                ))}
              </div>
              {filteredFriends
                .filter((item) =>
                  chatFolder === 'unread' ? item.unreadCount > 0 : chatFolder === 'streaks' ? (item.streakCount ?? 0) > 0 : true
                )
                .map((item) => (
                <FriendRow
                  key={item.friend.id}
                  item={item}
                  selected={activeFriend?.friend.id === item.friend.id}
                  onSelect={() => openConversation(item)}
                  onViewProfile={() => setProfileUsername(item.friend.username)}
                  onBlock={() => setBlockTarget(item.friend)}
                  onReportSoon={() => setReportUser(item.friend)}
                />
              ))}
            </div>
          )
        ) : tab === 'sent' ? (
          <div className="space-y-4">
            <form onSubmit={handleLookup} className="p-4 rounded-2xl border border-cbox-border bg-cbox-surface space-y-3">
              <label className="block text-xs font-semibold uppercase tracking-wider text-cbox-muted">Add friend by exact username</label>
              <div className="flex gap-2">
                <input type="text" autoCapitalize="none" value={lookupInput} onChange={(e) => setLookupInput(e.target.value)} placeholder="e.g. alex_rivera" className="flex-1 min-w-0 rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-base sm:text-sm text-cbox-text" />
                <button type="submit" disabled={lookupBusy || !lookupInput.trim()} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cbox-accent text-slate-950 font-semibold text-sm disabled:opacity-50">
                  <Search className="h-4 w-4" /> Find
                </button>
              </div>
              {lookupError && <p className="text-xs text-cbox-danger">{lookupError}</p>}
              {lookupResult && (
                <div className="p-3 rounded-xl bg-cbox-elevated border border-cbox-border flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar src={lookupResult.user.avatarUrl} name={lookupResult.user.primaryNickname} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-cbox-text truncate">{lookupResult.user.primaryNickname}</p>
                      <p className="text-xs text-cbox-muted">@{lookupResult.user.username}</p>
                    </div>
                  </div>
                  {lookupResult.relationship === 'NONE' ? (
                    <button type="button" disabled={actionBusyId === 'send'} onClick={() => handleSendRequest(lookupResult.user.username)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-cbox-accent text-slate-950 text-xs font-semibold">
                      <UserPlus className="h-3.5 w-3.5" /> Send
                    </button>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full text-[11px] bg-cbox-surface border border-cbox-border text-cbox-muted">{lookupResult.relationship}</span>
                  )}
                </div>
              )}
            </form>
            {sentRequests.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-cbox-muted px-1">Pending Sent Requests ({sentRequests.length})</p>
                <div className="space-y-2.5">
                  {sentRequests.map((req) => (
                    <RequestCard key={req.id} request={req} direction="sent" busy={actionBusyId === req.id} onCancel={() => handleCancelSent(req.id)} />
                  ))}
                </div>
              </div>
            )}

            <div className="p-4 rounded-2xl border border-cbox-border bg-cbox-surface space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-cbox-text">Public Profiles</h3>
                  <p className="text-[11px] text-cbox-muted">Only public accounts appear here · Private accounts stay hidden</p>
                </div>
                <span className="text-[11px] font-semibold text-cbox-accent">{publicProfiles.length}</span>
              </div>

              {publicProfiles.length > 4 && (
                <input
                  type="text"
                  value={publicSearch}
                  onChange={(e) => setPublicSearch(e.target.value)}
                  placeholder="Filter public profiles..."
                  className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-1.5 text-xs text-cbox-text"
                />
              )}

              {publicProfiles.length === 0 ? (
                <p className="text-xs text-cbox-muted text-center py-4">No other public profiles available yet.</p>
              ) : (
                <div className="divide-y divide-cbox-border max-h-80 overflow-y-auto">
                  {publicProfiles
                    .filter((item) => {
                      const q = publicSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        item.user.username.toLowerCase().includes(q) ||
                        item.user.primaryNickname.toLowerCase().includes(q)
                      );
                    })
                    .map((item) => (
                      <div key={item.user.id} className="py-2.5 flex items-center justify-between gap-2.5">
                        <button
                          type="button"
                          onClick={() => setProfileUsername(item.user.username)}
                          className="flex items-center gap-2.5 min-w-0 text-left flex-1 hover:opacity-90"
                        >
                          <Avatar src={item.user.avatarUrl} name={item.user.primaryNickname} size="sm" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-bold text-cbox-text truncate">{item.user.primaryNickname}</span>
                              <RankBadges userRole={item.user.role} isVerified={item.user.isVerified} />
                            </div>
                            <p className="text-[11px] text-cbox-muted truncate">
                              @{item.user.username}
                              {item.user.customStatusText ? ` · ${item.user.customStatusEmoji || ''} ${item.user.customStatusText}` : ''}
                            </p>
                          </div>
                        </button>
                        {item.relationship === 'NONE' ? (
                          <button
                            type="button"
                            disabled={actionBusyId === 'send'}
                            onClick={async () => {
                              await handleSendRequest(item.user.username);
                              setPublicProfiles((prev) =>
                                prev.map((p) => (p.user.id === item.user.id ? { ...p, relationship: 'PENDING_SENT' } : p))
                              );
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-cbox-accent text-slate-950 text-[11px] font-bold shrink-0"
                          >
                            <UserPlus className="h-3 w-3" /> Add
                          </button>
                        ) : item.relationship === 'FRIENDS' ? (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-cbox-success/15 text-cbox-success shrink-0">Friends</span>
                        ) : item.relationship === 'PENDING_SENT' ? (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-cbox-elevated text-cbox-muted border border-cbox-border shrink-0">Sent</span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-cbox-violet/15 text-cbox-violet shrink-0">Pending</span>
                        )}
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        ) : receivedRequests.length === 0 ? (
          <EmptyState icon={<Inbox className="h-6 w-6" />} title="No incoming requests" description="Incoming friend requests appear here." />
        ) : (
          <div className="space-y-2.5">
            {receivedRequests.map((req) => (
              <RequestCard key={req.id} request={req} direction="received" busy={actionBusyId === req.id} onAccept={() => handleAccept(req.id)} onDeny={() => handleDeny(req.id)} />
            ))}
          </div>
        )}
      </div>

      <div className={activeFriend ? 'block' : 'hidden lg:block'}>{conversationPanel}</div>

      {incomingChatReqs.length > 0 && (
        <div className="fixed bottom-20 right-4 z-30 max-w-xs w-full rounded-2xl border border-cbox-violet/40 bg-cbox-surface shadow-2xl p-3 space-y-2">
          <p className="text-xs font-bold text-cbox-violet">Incoming Chat Requests ({incomingChatReqs.length})</p>
          {incomingChatReqs.map((cr) => (
            <div key={cr.id} className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-semibold text-cbox-text">@{cr.user.username}</span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/chat/requests/${cr.id}/accept`, { method: 'POST' });
                    setIncomingChatReqs((p) => p.filter((x) => x.id !== cr.id));
                    onNotify(`Chat accepted with @${cr.user.username}!`, 'success');
                    refreshHub();
                  }}
                  className="px-2 py-1 rounded-lg bg-cbox-success text-slate-950 font-bold"
                >
                  Accept
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/chat/requests/${cr.id}/deny`, { method: 'POST' });
                    setIncomingChatReqs((p) => p.filter((x) => x.id !== cr.id));
                    onNotify('Chat request denied (24h cooldown active).', 'info');
                  }}
                  className="px-2 py-1 rounded-lg bg-cbox-danger/15 text-cbox-danger font-bold"
                >
                  Deny
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={chatInfoOpen && Boolean(activeFriend)} onClose={() => setChatInfoOpen(false)} title="Chat Info & Settings" maxWidthClass="max-w-md">
        {activeFriend && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 p-3 rounded-2xl bg-cbox-elevated/60 border border-cbox-border/70">
              <Avatar src={activeFriend.friend.avatarUrl} name={activeFriend.friend.primaryNickname} size="lg" online={activeFriend.online} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <p className="text-sm font-bold text-cbox-text truncate">{customNicknames[activeFriend.friend.id] || activeFriend.friend.primaryNickname}</p>
                  <RankBadges userRole={activeFriend.friend.role} isVerified={activeFriend.friend.isVerified} />
                </div>
                <p className="text-xs text-cbox-muted">@{activeFriend.friend.username}</p>
                {activeFriend.friend.customStatusText && (
                  <p className="text-[11px] text-cbox-accent mt-0.5 truncate">
                    {activeFriend.friend.customStatusEmoji || '✨'} {activeFriend.friend.customStatusText}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setChatInfoOpen(false);
                  setProfileUsername(activeFriend.friend.username);
                }}
                className="px-3 py-1.5 rounded-full bg-cbox-accent/15 text-cbox-accent text-xs font-bold flex items-center gap-1 shrink-0"
              >
                <User className="h-3.5 w-3.5" /> Profile
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-cbox-muted">Chat Bubble Accent</label>
              <div className="flex items-center gap-2">
                {[
                  { id: 'cobalt', cls: 'bg-[#007aff]' },
                  { id: 'rose', cls: 'bg-rose-500' },
                  { id: 'emerald', cls: 'bg-emerald-500' },
                  { id: 'violet', cls: 'bg-violet-600' },
                  { id: 'amber', cls: 'bg-amber-500' },
                ].map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      const next = { ...chatAccents, [activeFriend.friend.id]: c.id };
                      setChatAccents(next);
                      localStorage.setItem('cbox_chat_accents', JSON.stringify(next));
                      onNotify(`Chat bubble accent set to ${c.id}!`, 'success');
                    }}
                    className={`h-7 w-7 rounded-full ${c.cls} transition ${(chatAccents[activeFriend.friend.id] || 'cobalt') === c.id ? 'ring-2 ring-offset-2 ring-cbox-text scale-110' : 'opacity-75 hover:opacity-100'}`}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-cbox-muted">Custom Nickname</label>
              <input
                type="text"
                maxLength={32}
                value={customNicknames[activeFriend.friend.id] || ''}
                onChange={(e) => {
                  const next = { ...customNicknames, [activeFriend.friend.id]: e.target.value };
                  setCustomNicknames(next);
                  localStorage.setItem('cbox_custom_nicknames', JSON.stringify(next));
                }}
                placeholder={`Default: ${activeFriend.friend.primaryNickname}`}
                className="w-full rounded-xl bg-cbox-elevated/80 border border-cbox-border px-3 py-2 text-xs text-cbox-text"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={async () => {
                  setChatInfoOpen(false);
                  if (!activeConversationId) return;
                  setSummaryData(null);
                  setSummaryModalOpen(true);
                  try {
                    const r = await apiFetch<{ bullets: string[]; keywords: string[]; messageCount: number }>(`/api/chat/conversations/${activeConversationId}/summary`);
                    setSummaryData(r);
                  } catch {
                    setSummaryData({ bullets: ['Could not summarize right now.'], keywords: [], messageCount: 0 });
                  }
                }}
                className="flex items-center gap-2 p-2.5 rounded-2xl bg-cbox-accent/10 border border-cbox-accent/30 text-xs font-bold text-cbox-accent hover:bg-cbox-accent/15 transition"
              >
                <Sparkles className="h-4 w-4" /> AI Catch Up
              </button>
              <button
                type="button"
                onClick={async () => {
                  setChatInfoOpen(false);
                  if (!activeConversationId) return;
                  setWrappedData(null);
                  setWrappedModalOpen(true);
                  try {
                    const r = await apiFetch<{ totalMessages: number; vibeScore: number; vibeLabel: string; peakHour: string; topEmojis: string[]; avgLength: number }>(`/api/chat/conversations/${activeConversationId}/wrapped`);
                    setWrappedData(r);
                  } catch {}
                }}
                className="flex items-center gap-2 p-2.5 rounded-2xl bg-cbox-violet/10 border border-cbox-violet/30 text-xs font-bold text-cbox-violet hover:bg-cbox-violet/15 transition"
              >
                <BarChart2 className="h-4 w-4" /> Chat Wrapped
              </button>
              <button
                type="button"
                onClick={() => {
                  setChatInfoOpen(false);
                  setInChatSearchOpen(true);
                  setInChatSearch('');
                }}
                className="flex items-center gap-2 p-2.5 rounded-2xl bg-cbox-elevated/60 border border-cbox-border/80 text-xs font-semibold text-cbox-text hover:border-cbox-accent transition"
              >
                <Search className="h-4 w-4 text-cbox-accent" /> Search Chat
              </button>
              <button
                type="button"
                onClick={async () => {
                  setChatInfoOpen(false);
                  if (!activeConversationId) return;
                  setMediaGalleryOpen(true);
                  try {
                    const r = await apiFetch<{ media: Array<{ id: string; url: string; kind: string; caption: string }>; links: Array<{ id: string; url: string }> }>(`/api/chat/conversations/${activeConversationId}/media-gallery`);
                    setGalleryData(r);
                  } catch {}
                }}
                className="flex items-center gap-2 p-2.5 rounded-2xl bg-cbox-elevated/60 border border-cbox-border/80 text-xs font-semibold text-cbox-text hover:border-cbox-accent transition"
              >
                <Images className="h-4 w-4 text-sky-500" /> Media & Links
              </button>
              <button
                type="button"
                onClick={async () => {
                  setChatInfoOpen(false);
                  setStarredModalOpen(true);
                  try {
                    const r = await apiFetch<{ messages: ChatMessage[] }>('/api/chat/starred');
                    setStarredMsgs(r.messages || []);
                  } catch {}
                }}
                className="flex items-center gap-2 p-2.5 rounded-2xl bg-cbox-elevated/60 border border-cbox-border/80 text-xs font-semibold text-cbox-text hover:border-cbox-accent transition"
              >
                <Star className="h-4 w-4 text-amber-400" /> Starred
              </button>
              <button
                type="button"
                onClick={() => {
                  setChatInfoOpen(false);
                  setWallpaperOpen(true);
                }}
                className="flex items-center gap-2 p-2.5 rounded-2xl bg-cbox-elevated/60 border border-cbox-border/80 text-xs font-semibold text-cbox-text hover:border-cbox-accent transition"
              >
                <Palette className="h-4 w-4 text-violet-500" /> Wallpaper
              </button>
              <button
                type="button"
                onClick={() => {
                  const lines = messages.map((m) => `[${new Date(m.createdAt).toLocaleString()}] ${m.senderId === currentUser.id ? 'You' : activeFriend.friend.primaryNickname}: ${m.content || (m.mediaKind || '')}`);
                  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
                  const a = document.createElement('a');
                  a.href = URL.createObjectURL(blob);
                  a.download = `chatterbox-${activeFriend.friend.username}-chat.txt`;
                  a.click();
                  onNotify('Chat exported as .txt!', 'success');
                }}
                className="flex items-center gap-2 p-2.5 rounded-2xl bg-cbox-elevated/60 border border-cbox-border/80 text-xs font-semibold text-cbox-text hover:border-cbox-accent transition"
              >
                <Download className="h-4 w-4 text-emerald-500" /> Export .txt
              </button>
              <button
                type="button"
                onClick={() => {
                  handleToggleVaultForActive();
                  setChatInfoOpen(false);
                }}
                className="flex items-center gap-2 p-2.5 rounded-2xl bg-cbox-elevated/60 border border-cbox-border/80 text-xs font-semibold text-cbox-text hover:border-cbox-violet transition"
              >
                <EyeOff className="h-4 w-4 text-cbox-violet" /> {activeFriend.hiddenInVault ? 'Unhide Vault' : 'Hide in Vault'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-cbox-elevated/60 border border-cbox-border/80 text-xs">
              <span className="flex items-center gap-2 font-semibold text-cbox-text">
                <Timer className="h-4 w-4 text-cbox-violet" /> Disappearing Messages
              </span>
              <select
                aria-label="Disappearing messages timer"
                value={disappearSeconds}
                onChange={(e) => handleSetDisappear(Number(e.target.value))}
                className="rounded-lg bg-cbox-surface border border-cbox-border px-2.5 py-1 text-xs font-semibold text-cbox-text"
              >
                <option value={0}>Off</option>
                <option value={300}>5 minutes</option>
                <option value={3600}>1 hour</option>
                <option value={86400}>24 hours</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                setChatInfoOpen(false);
                setBlockTarget(activeFriend.friend);
              }}
              className="w-full py-2.5 rounded-2xl bg-cbox-danger/10 border border-cbox-danger/30 text-cbox-danger text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-cbox-danger/15 transition"
            >
              <Ban className="h-4 w-4" /> Block @{activeFriend.friend.username}
            </button>
          </div>
        )}
      </Modal>

      <Modal open={summaryModalOpen} onClose={() => setSummaryModalOpen(false)} title="✨ Python AI Catch Up" maxWidthClass="max-w-md">
        {!summaryData ? (
          <LoadingSkeleton rows={2} />
        ) : (
          <div className="space-y-3">
            <p className="text-[11px] font-semibold text-cbox-muted">Quick recap from the latest {summaryData.messageCount} messages:</p>
            <ul className="space-y-2">
              {summaryData.bullets.map((b, i) => (
                <li key={i} className="p-2.5 rounded-2xl bg-cbox-elevated/70 border border-cbox-border/70 text-xs text-cbox-text leading-relaxed">
                  {b}
                </li>
              ))}
            </ul>
            {summaryData.keywords.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {summaryData.keywords.map((kw) => (
                  <span key={kw} className="px-2.5 py-0.5 rounded-full bg-cbox-accent/15 text-cbox-accent text-[11px] font-bold">
                    #{kw}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal open={wrappedModalOpen} onClose={() => setWrappedModalOpen(false)} title="📊 Chatterbox Wrapped" maxWidthClass="max-w-sm">
        {!wrappedData ? (
          <LoadingSkeleton rows={2} />
        ) : (
          <div className="space-y-3.5 text-center">
            <div className="p-4 rounded-3xl cb-cobalt-bubble space-y-1">
              <p className="text-[11px] uppercase tracking-wider opacity-85 font-bold">Chat Vibe Score</p>
              <p className="text-3xl font-black">{wrappedData.vibeScore}%</p>
              <p className="text-xs font-semibold opacity-95">{wrappedData.vibeLabel}</p>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2.5 rounded-2xl bg-cbox-elevated/70 border border-cbox-border/70">
                <span className="text-[10px] text-cbox-muted block">Messages</span>
                <strong className="text-sm font-extrabold text-cbox-text">{wrappedData.totalMessages}</strong>
              </div>
              <div className="p-2.5 rounded-2xl bg-cbox-elevated/70 border border-cbox-border/70">
                <span className="text-[10px] text-cbox-muted block">Peak Hour</span>
                <strong className="text-sm font-extrabold text-cbox-text">{wrappedData.peakHour}</strong>
              </div>
              <div className="p-2.5 rounded-2xl bg-cbox-elevated/70 border border-cbox-border/70">
                <span className="text-[10px] text-cbox-muted block">Avg Chars</span>
                <strong className="text-sm font-extrabold text-cbox-text">{wrappedData.avgLength}</strong>
              </div>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              {wrappedData.topEmojis.map((em, i) => (
                <span key={i} className="h-9 w-9 rounded-full bg-cbox-elevated/80 border border-cbox-border/70 flex items-center justify-center text-lg">
                  {em}
                </span>
              ))}
            </div>
          </div>
        )}
      </Modal>

      <Modal open={noteModalOpen} onClose={() => setNoteModalOpen(false)} title="💭 Share a 24h Note" maxWidthClass="max-w-sm">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await apiFetch('/api/profile/me/note', { method: 'PATCH', body: JSON.stringify({ note: myNoteInput }) });
              const nr = await apiFetch<{ notes: typeof chatNotes }>('/api/profile/me/notes').catch(() => ({ notes: [] }));
              setChatNotes(nr.notes || []);
              setNoteModalOpen(false);
              onNotify(myNoteInput.trim() ? '24h Note shared! 💭' : 'Note cleared.', 'success');
            } catch {}
          }}
          className="space-y-3"
        >
          <input
            type="text"
            maxLength={60}
            value={myNoteInput}
            onChange={(e) => setMyNoteInput(e.target.value)}
            placeholder="Share a quick thought (e.g. ☕ chai time)..."
            className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-sm text-cbox-text"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  const r = await apiFetch<{ result: string }>('/api/chat/ai/bio', { method: 'POST', body: JSON.stringify({ kind: 'note', vibe: myNoteInput || 'chill' }) });
                  if (r.result) setMyNoteInput(r.result.slice(0, 60));
                } catch {}
              }}
              className="px-3.5 py-2.5 rounded-full border border-cbox-border text-xs font-bold text-cbox-accent"
            >
              ✨ AI Idea
            </button>
            <button type="submit" className="flex-1 py-2.5 rounded-full cb-cobalt-bubble text-xs font-bold">
              Share Note (24h)
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={savedCloudOpen} onClose={() => setSavedCloudOpen(false)} title="🔖 Saved Messages (Cloud Scratchpad)" maxWidthClass="max-w-md">
        <div className="space-y-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!savedCloudInput.trim()) return;
              const next = [{ id: `${Date.now()}`, text: savedCloudInput.trim(), createdAt: new Date().toLocaleString() }, ...savedCloudNotes];
              setSavedCloudNotes(next);
              localStorage.setItem('cbox_saved_cloud', JSON.stringify(next));
              setSavedCloudInput('');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={savedCloudInput}
              onChange={(e) => setSavedCloudInput(e.target.value)}
              placeholder="Save a link, note, or reminder..."
              className="flex-1 rounded-full bg-cbox-elevated border border-cbox-border px-3.5 py-2 text-xs text-cbox-text"
            />
            <button type="submit" className="px-4 py-2 rounded-full cb-cobalt-bubble text-xs font-bold">Save</button>
          </form>
          {savedCloudNotes.length === 0 ? (
            <p className="text-xs text-cbox-muted text-center py-4">Your private cloud scratchpad is empty.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {savedCloudNotes.map((n) => (
                <div key={n.id} className="p-2.5 rounded-2xl bg-cbox-elevated/70 border border-cbox-border flex items-start justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="text-cbox-text whitespace-pre-wrap break-words">{n.text}</p>
                    <p className="text-[10px] text-cbox-muted mt-0.5">{n.createdAt}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = savedCloudNotes.filter((x) => x.id !== n.id);
                      setSavedCloudNotes(next);
                      localStorage.setItem('cbox_saved_cloud', JSON.stringify(next));
                    }}
                    className="text-cbox-danger p-1"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      <Modal open={callLogOpen} onClose={() => setCallLogOpen(false)} title="📞 Call History" maxWidthClass="max-w-sm">
        {callLogs.length === 0 ? (
          <p className="text-xs text-cbox-muted text-center py-6">No recent calls yet.</p>
        ) : (
          <div className="divide-y divide-cbox-border/60 max-h-72 overflow-y-auto">
            {callLogs.map((c) => (
              <div key={c.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-bold text-cbox-text">{c.nickname}</p>
                  <p className="text-[11px] text-cbox-muted">{c.kind === 'video' ? '📹 Video Call' : '📞 Voice Call'} · {c.time}</p>
                </div>
                <span className="text-[10px] font-semibold text-cbox-accent">@{c.username}</span>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <Modal open={wallpaperOpen} onClose={() => setWallpaperOpen(false)} title="1:1 Chat Background">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {CHAT_WALLPAPERS.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={async () => {
                setChatWallpaper(w.id);
                setWallpaperOpen(false);
                if (activeConversationId) {
                  await apiFetch(`/api/chat/conversations/${activeConversationId}/wallpaper`, {
                    method: 'PATCH',
                    body: JSON.stringify({ wallpaper: w.id }),
                  }).catch(() => {});
                }
                onNotify('Chat background updated!', 'success');
              }}
              className={`p-2 rounded-xl border text-center space-y-1.5 ${
                chatWallpaper === w.id ? 'border-cbox-accent ring-1 ring-cbox-accent' : 'border-cbox-border'
              }`}
            >
              <div className="h-10 rounded-lg" style={{ background: w.preview }} />
              <p className="text-[11px] font-semibold text-cbox-text">{w.name}</p>
            </button>
          ))}
        </div>
      </Modal>

      <Modal open={starredModalOpen} onClose={() => setStarredModalOpen(false)} title={`Starred Messages (${starredMsgs.length})`} maxWidthClass="max-w-md">
        {starredMsgs.length === 0 ? (
          <p className="text-xs text-cbox-muted py-6 text-center">No starred messages yet. Tap the ⭐ icon on any message to save it here!</p>
        ) : (
          <div className="space-y-2.5 max-h-80 overflow-y-auto">
            {starredMsgs.map((m) => (
              <div key={m.id} className="p-3 rounded-xl border border-cbox-border bg-cbox-elevated/50 space-y-1">
                <p className="text-xs text-cbox-text whitespace-pre-wrap">{m.content || (m.mediaKind ? `[${m.mediaKind}]` : '')}</p>
                <p className="text-[10px] text-cbox-muted">{new Date(m.createdAt).toLocaleString()}</p>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <Modal open={Boolean(forwardMsg)} onClose={() => setForwardMsg(null)} title="Forward Message" maxWidthClass="max-w-sm">
        <div className="space-y-3">
          {forwardMsg && (
            <p className="text-xs text-cbox-muted bg-cbox-elevated/50 p-2.5 rounded-xl border border-cbox-border line-clamp-2">
              {forwardMsg.content || 'Media message'}
            </p>
          )}
          <div className="divide-y divide-cbox-border max-h-64 overflow-y-auto">
            {friends.filter((f) => f.conversationId).map((f) => (
              <button
                key={f.friend.id}
                type="button"
                onClick={async () => {
                  if (!forwardMsg || !f.conversationId) return;
                  try {
                    await apiFetch(`/api/chat/messages/${forwardMsg.id}/forward`, {
                      method: 'POST',
                      body: JSON.stringify({ targetConversationId: f.conversationId }),
                    });
                    onNotify(`Forwarded to ${f.friend.primaryNickname}!`, 'success');
                    setForwardMsg(null);
                  } catch (err) {
                    onNotify(err instanceof Error ? err.message : 'Forward failed.', 'error');
                  }
                }}
                className="w-full py-2.5 px-2 flex items-center justify-between gap-2 hover:bg-cbox-elevated/50 rounded-xl text-left"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Avatar src={f.friend.avatarUrl} name={f.friend.primaryNickname} size="sm" />
                  <span className="text-xs font-bold text-cbox-text truncate">{f.friend.primaryNickname}</span>
                </div>
                <span className="text-[11px] font-bold text-cbox-accent">Send</span>
              </button>
            ))}
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(viewOncePopup)} onClose={() => setViewOncePopup(null)} title="1x View-Once Media" maxWidthClass="max-w-md">
        {viewOncePopup && (
          <div className="space-y-3 text-center">
            {viewOncePopup.kind === 'VIDEO' ? (
              <video src={viewOncePopup.url} controls autoPlay className="max-h-80 w-full rounded-xl bg-black" />
            ) : (
              <img src={viewOncePopup.url} alt="View once" className="max-h-80 mx-auto rounded-xl object-contain" />
            )}
            <p className="text-[11px] text-amber-400 font-semibold">Once closed, this media cannot be viewed again.</p>
          </div>
        )}
      </Modal>

      <Modal open={scheduleModalOpen} onClose={() => setScheduleModalOpen(false)} title="Schedule Message ⏰" maxWidthClass="max-w-md">
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!activeConversationId || !schedText.trim() || !schedTime) return;
              try {
                const res = await apiFetch<{ scheduled: ScheduledMessageItem }>(`/api/chat/conversations/${activeConversationId}/scheduled`, {
                  method: 'POST',
                  body: JSON.stringify({ content: schedText.trim(), sendAt: new Date(schedTime).toISOString() }),
                });
                setScheduledList((prev) => [...prev, res.scheduled]);
                setSchedText('');
                setSchedTime('');
                onNotify('Message scheduled! ⏰', 'success');
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Could not schedule message.', 'error');
              }
            }}
            className="space-y-2.5"
          >
            <input
              type="text"
              required
              maxLength={2000}
              value={schedText}
              onChange={(e) => setSchedText(e.target.value)}
              placeholder="Write message to auto-send..."
              className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text"
            />
            <input
              type="datetime-local"
              required
              value={schedTime}
              onChange={(e) => setSchedTime(e.target.value)}
              className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text"
            />
            <button type="submit" className="w-full py-2 rounded-xl bg-cbox-accent text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5">
              <Clock className="h-3.5 w-3.5" /> Schedule Message
            </button>
          </form>

          {scheduledList.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-cbox-border">
              <p className="text-[11px] font-bold text-cbox-muted uppercase">Pending Scheduled ({scheduledList.length})</p>
              {scheduledList.map((s) => (
                <div key={s.id} className="p-2.5 rounded-xl bg-cbox-elevated/50 border border-cbox-border flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="text-cbox-text truncate">{s.content}</p>
                    <p className="text-[10px] text-cbox-accent">{new Date(s.sendAt).toLocaleString()}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/chat/scheduled/${s.id}`, { method: 'DELETE' }).catch(() => {});
                      setScheduledList((prev) => prev.filter((x) => x.id !== s.id));
                    }}
                    className="p-1 text-cbox-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      <Modal open={mediaGalleryOpen} onClose={() => setMediaGalleryOpen(false)} title="Shared Media & Links Gallery" maxWidthClass="max-w-lg">
        <div className="space-y-4 max-h-[65vh] overflow-y-auto">
          <div className="space-y-2">
            <p className="text-xs font-bold text-cbox-text">Photos & Videos ({galleryData.media.length})</p>
            {galleryData.media.length === 0 ? (
              <p className="text-xs text-cbox-muted">No shared media in this chat yet.</p>
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                {galleryData.media.map((item) => (
                  <a key={item.id} href={item.url} target="_blank" rel="noreferrer" className="aspect-square rounded-xl overflow-hidden border border-cbox-border bg-cbox-elevated block">
                    {item.kind === 'VIDEO' ? (
                      <video src={item.url} className="h-full w-full object-cover" />
                    ) : (
                      <img src={item.url} alt={item.caption || 'Shared'} loading="lazy" className="h-full w-full object-cover" />
                    )}
                  </a>
                ))}
              </div>
            )}
          </div>
          <div className="space-y-2 pt-2 border-t border-cbox-border">
            <p className="text-xs font-bold text-cbox-text">Shared Links ({galleryData.links.length})</p>
            {galleryData.links.length === 0 ? (
              <p className="text-xs text-cbox-muted">No links shared yet.</p>
            ) : (
              <div className="space-y-1.5">
                {galleryData.links.map((l) => (
                  <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" className="block p-2 rounded-xl bg-cbox-elevated/60 border border-cbox-border text-xs text-cbox-accent underline truncate">
                    🔗 {l.url}
                  </a>
                ))}
              </div>
            )}
          </div>
          {activeFriend && (
            <div className="space-y-2 pt-2 border-t border-cbox-border">
              <p className="text-xs font-bold text-cbox-text">Custom Chat Nickname for @{activeFriend.friend.username}</p>
              <input
                type="text"
                maxLength={32}
                value={customNicknames[activeFriend.friend.id] || ''}
                onChange={(e) => {
                  const next = { ...customNicknames, [activeFriend.friend.id]: e.target.value };
                  setCustomNicknames(next);
                  localStorage.setItem('cbox_custom_nicknames', JSON.stringify(next));
                }}
                placeholder={`Default: ${activeFriend.friend.primaryNickname}`}
                className="w-full rounded-xl bg-cbox-elevated border border-cbox-border px-3 py-2 text-xs text-cbox-text"
              />
            </div>
          )}
        </div>
      </Modal>

      <UserProfileModal username={profileUsername} onClose={() => setProfileUsername(null)} onNotify={onNotify} />

      <Modal open={pinModalOpen} onClose={() => setPinModalOpen(false)} title="Unlock Secret Vault" maxWidthClass="max-w-sm">
        <form onSubmit={handleUnlockVault} className="space-y-4">
          <input type="password" inputMode="numeric" maxLength={6} required autoFocus value={pinInput} onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))} placeholder="••••" className="w-full text-center text-lg tracking-[0.5em] rounded-xl bg-cbox-elevated border border-cbox-border px-4 py-3 text-cbox-text" />
          {pinError && <p className="text-xs text-cbox-danger text-center">{pinError}</p>}
          <button type="submit" className="w-full py-2.5 rounded-xl bg-cbox-violet text-white font-semibold text-sm">Unlock Vault</button>
        </form>
      </Modal>

      <ReportModal open={Boolean(reportUser)} targetLabel={reportUser ? `@${reportUser.username}` : 'user'} targetUserId={reportUser?.id} onClose={() => setReportUser(null)} onSubmitted={() => onNotify('Report submitted.', 'success')} />

      <Modal open={Boolean(blockTarget)} onClose={() => setBlockTarget(null)} title={`Block @${blockTarget?.username}?`} maxWidthClass="max-w-md">
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setBlockTarget(null)} className="px-4 py-2 rounded-xl text-sm border border-cbox-border">Cancel</button>
          <button type="button" disabled={blocking} onClick={handleConfirmBlock} className="px-4 py-2 rounded-xl text-sm font-semibold bg-cbox-danger text-white">
            {blocking ? 'Blocking…' : 'Block user'}
          </button>
        </div>
      </Modal>
    </div>
  );
};

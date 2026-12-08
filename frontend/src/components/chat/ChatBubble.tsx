import { isStickerMessage, isCustomStickerMessage } from '../ui/RankBadge';
import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { apiFetch } from '../../lib/api';
import {
  RotateCcw,
  Clock,
  Check,
  CheckCheck,
  Reply,
  Pencil,
  Trash2,
  Ban,
  Eye,
  Forward,
  Star,
  Pin,
  Play,
  Pause,
  BarChart2,
  ExternalLink,
  Copy,
} from 'lucide-react';
import type { ChatMessage } from '../../types';

const QUICK_EMOJIS = ['❤️', '😂', '🔥', '👍', '😮', '😢'];
const POLL_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣'];

function parsePollMessage(content: string): { question: string; options: string[] } | null {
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

function getDomainInfo(url: string): { host: string; badge: string } {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, '');
    if (host.includes('youtube') || host === 'youtu.be') return { host: 'YouTube', badge: '▶ Video' };
    if (host.includes('instagram')) return { host: 'Instagram', badge: '📸 Post' };
    if (host.includes('github')) return { host: 'GitHub', badge: '💻 Repo' };
    if (host.includes('x.com') || host.includes('twitter')) return { host: 'X / Twitter', badge: '💬 Post' };
    return { host, badge: '🔗 Link' };
  } catch {
    return { host: 'Web Link', badge: '🔗 Link' };
  }
}

interface ChatBubbleProps {
  message: ChatMessage;
  isOwn: boolean;
  currentUserId: string;
  friendName: string;
  isFirstInGroup?: boolean;
  isLastInGroup?: boolean;
  onRetry?: () => void;
  onReply?: () => void;
  onReact?: (emoji: string) => void;
  onEdit?: (newContent: string) => Promise<void>;
  onDelete?: () => Promise<void>;
  onStar?: () => void;
  onForward?: () => void;
  onOpenViewOnce?: () => void;
  onPin?: () => void;
}

export const ChatBubble: React.FC<ChatBubbleProps> = ({
  message,
  isOwn,
  currentUserId,
  friendName,
  isFirstInGroup = true,
  isLastInGroup = true,
  onRetry,
  onReply,
  onReact,
  onEdit,
  onDelete,
  onStar,
  onForward,
  onOpenViewOnce,
  onPin,
}) => {
  const [showActions, setShowActions] = useState(false);
  const [copied, setCopied] = useState(false);
  const [translatedText, setTranslatedText] = useState<string | null>(null);
  const [translating, setTranslating] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState(message.content);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioPct, setAudioPct] = useState(0);
  const [audioDur, setAudioDur] = useState('');
  const [heartPop, setHeartPop] = useState(false);
  const [swipeOffset, setSwipeOffset] = useState(0);
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<number, boolean>>({});
  const touchStartX = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const isDeleted = Boolean(message.deletedAt);
  const timeLabel = new Date(message.createdAt).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });

  function cycleSpeed() {
    const next = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
    setSpeed(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    const clean = draftText.trim();
    if (!clean || !onEdit) return;
    await onEdit(clean);
    setEditing(false);
  }

  function renderRichText(text: string) {
    const parts = text.split(/(\|\|[^|]+\|\|)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('||') && part.endsWith('||') && part.length > 4) {
        const inner = part.slice(2, -2);
        const revealed = Boolean(revealedSpoilers[idx]);
        return (
          <span
            key={idx}
            onClick={(e) => {
              e.stopPropagation();
              setRevealedSpoilers((prev) => ({ ...prev, [idx]: !prev[idx] }));
            }}
            title={revealed ? 'Tap to hide spoiler' : 'Tap to reveal spoiler'}
            className={revealed ? 'cb-spoiler-revealed' : 'cb-spoiler-hidden'}
          >
            {inner}
          </span>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  }

  // Dynamic iMessage / Telegram grouped bubble corners
  const radiusClass = isDeleted
    ? 'rounded-2xl'
    : isOwn
      ? `${isFirstInGroup ? 'rounded-t-[22px]' : 'rounded-tl-[22px] rounded-tr-[7px]'} ${
          isLastInGroup ? 'rounded-bl-[22px] rounded-br-[5px]' : 'rounded-bl-[22px] rounded-br-[7px]'
        }`
      : `${isFirstInGroup ? 'rounded-t-[22px]' : 'rounded-tr-[22px] rounded-tl-[7px]'} ${
          isLastInGroup ? 'rounded-br-[22px] rounded-bl-[5px]' : 'rounded-br-[22px] rounded-bl-[7px]'
        }`;

  const poll = !isDeleted && message.content ? parsePollMessage(message.content) : null;
  const visibleReactions = (message.reactions || []).filter((r) => !(poll && POLL_EMOJIS.includes(r.emoji)));

  const inlineMeta = (
    <span
      className={`inline-flex items-center gap-1 text-[10px] leading-none select-none shrink-0 ml-auto pl-2.5 pt-0.5 translate-y-[1px] ${
        isOwn ? 'text-white/75' : 'text-cbox-muted/85'
      }`}
    >
      {message.isStarred && <Star className="h-2.5 w-2.5 fill-amber-300 text-amber-300" />}
      {!isDeleted && message.editedAt && <span className="italic">edited</span>}
      <span>{timeLabel}</span>
      {isOwn && !isDeleted && (
        <>
          {message.deliveryState === 'SENDING' && <Clock className="h-2.5 w-2.5" />}
          {message.deliveryState === 'SENT' && <Check className="h-3 w-3" />}
          {message.deliveryState === 'DELIVERED' && <CheckCheck className="h-3 w-3 opacity-80" />}
          {message.deliveryState === 'READ' && <CheckCheck aria-label="Seen" className="h-3 w-3 text-sky-200" />}
        </>
      )}
    </span>
  );

  return (
    <div
      className={`group cb-msg-in flex flex-col ${isOwn ? 'items-end' : 'items-start'} ${isFirstInGroup ? 'mt-3' : 'mt-[3px]'}`}

    >
      <div
        style={swipeOffset > 0 ? { transform: `translateX(${Math.min(swipeOffset, 56)}px)` } : undefined}
        className={`relative flex items-end gap-1.5 max-w-[85%] sm:max-w-[72%] transition-transform duration-150 ${
          isOwn ? 'flex-row-reverse' : 'flex-row'
        }`}
        onDoubleClick={() => {
          if (!isDeleted && onReact) {
            onReact('❤️');
            setHeartPop(true);
            window.setTimeout(() => setHeartPop(false), 750);
          }
        }}
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0].clientX;
        }}
        onTouchMove={(e) => {
          if (touchStartX.current !== null && !isDeleted && onReply) {
            const dx = e.touches[0].clientX - touchStartX.current;
            if (dx > 10 && dx < 72) setSwipeOffset(dx);
          }
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current !== null && !isDeleted && onReply) {
            const dx = e.changedTouches[0].clientX - touchStartX.current;
            if (dx > 48) onReply();
          }
          touchStartX.current = null;
          setSwipeOffset(0);
        }}
        onClick={() => setShowActions((v) => !v)}
      >
        {swipeOffset > 18 && (
          <div className="absolute -left-8 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full bg-cbox-accent/15 text-cbox-accent flex items-center justify-center">
            <Reply className="h-3.5 w-3.5" />
          </div>
        )}

        <div
          className={`${radiusClass} px-3.5 py-2 text-[14px] leading-[1.38] tracking-[-0.01em] antialiased break-words ${
            isDeleted
              ? 'bg-cbox-elevated/55 text-cbox-muted italic border border-cbox-border/70 px-3 py-1.5 text-xs'
              : isOwn
                ? 'relative cb-cobalt-bubble font-normal'
                : 'relative cb-incoming-bubble text-cbox-text font-normal'
          } ${message.deliveryState === 'FAILED' ? 'opacity-80 ring-1 ring-cbox-danger' : ''}`}
        >
          {heartPop && <span className="pointer-events-none absolute -top-3 right-2 text-xl cb-heart-burst">❤️</span>}

          {/* Quoted Reply Preview */}
          {!isDeleted && message.replyTo && (
            <div
              className={`relative overflow-hidden mb-1.5 pl-3 pr-2.5 py-1.5 rounded-xl text-xs ${
                isOwn
                  ? 'bg-white/15 text-white/95'
                  : 'bg-cbox-elevated/75 text-cbox-muted'
              }`}
            >
              <span
                className={`absolute left-0 inset-y-0 w-[3px] ${
                  isOwn ? 'bg-white/85' : 'bg-cbox-accent'
                }`}
              />
              <span className={`font-semibold block text-[11px] leading-tight ${isOwn ? 'text-white' : 'text-cbox-accent'}`}>
                {message.replyTo.senderId === currentUserId ? 'You' : friendName}
              </span>
              <span className="line-clamp-1 opacity-85 text-[11.5px] mt-0.5">{message.replyTo.content}</span>
            </div>
          )}

          {isDeleted ? (
            <span className="inline-flex items-center gap-1.5 text-[11px]">
              <Ban className="h-3 w-3" /> This message was deleted
              <span className="opacity-70 ml-1 text-[10px]">{timeLabel}</span>
            </span>
          ) : editing ? (
            <form onSubmit={handleSaveEdit} className="space-y-2 min-w-[200px]">
              <input
                type="text"
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                autoFocus
                className="w-full rounded-xl bg-cbox-surface text-cbox-text border border-cbox-border px-2.5 py-1.5 text-xs"
              />
              <div className="flex justify-end gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="px-2.5 py-1 rounded-lg bg-white/20 text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded-lg bg-white text-cbox-accent font-semibold"
                >
                  Save
                </button>
              </div>
            </form>
          ) : (
            <>
              {message.isViewOnce ? (
                message.viewedAt ? (
                  <div className="flex items-center gap-2 py-0.5 text-xs opacity-80 italic">
                    <Eye className="h-3.5 w-3.5" />
                    <span>Opened · View-Once expired</span>
                    {inlineMeta}
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenViewOnce?.();
                      }}
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition ${
                        isOwn ? 'border-white/35 bg-white/15 text-white' : 'border-cbox-accent/40 bg-cbox-accent/10 text-cbox-accent'
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>1x {message.mediaKind === 'VIDEO' ? 'Video' : 'Photo'} · Tap</span>
                    </button>
                    {inlineMeta}
                  </div>
                )
              ) : (
                <>
                  {/* In-Chat Image */}
                  {message.mediaKind === 'IMAGE' && message.mediaUrl && (
                    <a href={message.mediaUrl} target="_blank" rel="noreferrer" className="block mb-1">
                      <img
                        src={message.mediaUrl}
                        alt="Shared chat photo"
                        loading="lazy"
                        className="rounded-2xl max-h-64 w-auto object-cover border border-black/10"
                      />
                    </a>
                  )}

                  {/* In-Chat Short Video Clip */}
                  {message.mediaKind === 'VIDEO' && message.mediaUrl && (
                    <video
                      src={message.mediaUrl}
                      controls
                      preload="metadata"
                      className="mb-1 rounded-2xl max-h-64 w-full border border-black/10"
                    />
                  )}

                  {/* Custom Glass Voice-Note Waveform Player */}
                  {message.mediaKind === 'AUDIO' && message.mediaUrl && (
                    <div className="flex items-center gap-2.5 min-w-[225px] py-0.5">
                      <audio
                        ref={audioRef}
                        src={message.mediaUrl}
                        preload="metadata"
                        onLoadedMetadata={(e) => {
                          const d = e.currentTarget.duration;
                          if (Number.isFinite(d) && d > 0) {
                            const mins = Math.floor(d / 60);
                            const secs = Math.floor(d % 60);
                            setAudioDur(`${mins}:${String(secs).padStart(2, '0')}`);
                          }
                        }}
                        onTimeUpdate={(e) => {
                          const el = e.currentTarget;
                          if (el.duration) setAudioPct(Math.round((el.currentTime / el.duration) * 100));
                        }}
                        onEnded={() => {
                          setAudioPlaying(false);
                          setAudioPct(0);
                        }}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const el = audioRef.current;
                          if (!el) return;
                          if (audioPlaying) {
                            el.pause();
                            setAudioPlaying(false);
                          } else {
                            el.playbackRate = speed;
                            el.play().then(() => setAudioPlaying(true)).catch(() => {});
                          }
                        }}
                        className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 shadow-sm transition ${
                          isOwn ? 'bg-white text-cbox-accent' : 'bg-cbox-accent text-white'
                        }`}
                      >
                        {audioPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
                      </button>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-[3px] h-6">
                          {[35, 65, 95, 50, 80, 100, 60, 40, 85, 70, 95, 45, 75, 55, 90, 60, 40, 65].map((h, i) => {
                            const activeBar = (i / 18) * 100 <= audioPct;
                            return (
                              <span
                                key={i}
                                style={{ height: `${Math.max(22, h)}%` }}
                                className={`w-[3px] rounded-full transition-colors ${
                                  activeBar
                                    ? isOwn
                                      ? 'bg-white'
                                      : 'bg-cbox-accent'
                                    : isOwn
                                      ? 'bg-white/40'
                                      : 'bg-cbox-muted/40'
                                }`}
                              />
                            );
                          })}
                        </div>
                        <div className="flex items-center justify-between text-[10px] opacity-75">
                          <span>{audioDur || 'Voice note'}</span>
                          <span>{timeLabel}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          cycleSpeed();
                        }}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                          isOwn ? 'bg-white/20 text-white' : 'bg-cbox-elevated text-cbox-text border border-cbox-border'
                        }`}
                      >
                        {speed}x
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* Poll Card */}
              {poll ? (
                <div className="min-w-[235px] space-y-2 py-0.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider opacity-85">
                    <BarChart2 className="h-3.5 w-3.5" />
                    <span>Live Poll</span>
                  </div>
                  <p className="font-semibold text-[14px] leading-snug">{poll.question}</p>
                  <div className="space-y-1.5">
                    {(() => {
                      const counts = poll.options.map((_, i) => {
                        const r = (message.reactions || []).find((x) => x.emoji === POLL_EMOJIS[i]);
                        return r ? r.userIds.length : 0;
                      });
                      const total = counts.reduce((a, b) => a + b, 0);
                      return poll.options.map((opt, i) => {
                        const r = (message.reactions || []).find((x) => x.emoji === POLL_EMOJIS[i]);
                        const voted = Boolean(r?.userIds.includes(currentUserId));
                        const pct = total > 0 ? Math.round((counts[i] / total) * 100) : 0;
                        return (
                          <button
                            key={i}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onReact?.(POLL_EMOJIS[i]);
                            }}
                            className={`relative w-full overflow-hidden rounded-xl px-3 py-2 text-left text-xs font-medium border transition ${
                              isOwn
                                ? voted
                                  ? 'border-white bg-white/25 text-white'
                                  : 'border-white/25 bg-white/10 text-white/95 hover:bg-white/20'
                                : voted
                                  ? 'border-cbox-accent bg-cbox-accent/15 text-cbox-text'
                                  : 'border-cbox-border bg-cbox-elevated/60 text-cbox-text hover:border-cbox-accent/50'
                            }`}
                          >
                            <div
                              style={{ width: `${pct}%` }}
                              className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                                isOwn ? 'bg-white/20' : 'bg-cbox-accent/15'
                              }`}
                            />
                            <div className="relative flex items-center justify-between gap-2">
                              <span className="truncate">
                                {voted ? '✓ ' : ''}
                                {opt}
                              </span>
                              <span className="text-[10px] font-bold opacity-85 shrink-0">{pct}%</span>
                            </div>
                          </button>
                        );
                      });
                    })()}
                  </div>
                  <div className="flex items-center justify-between text-[10px] opacity-75 pt-0.5">
                    <span>Tap an option to vote</span>
                    {inlineMeta}
                  </div>
                </div>
              ) : message.content ? (
                (() => {
                  const cst = isCustomStickerMessage(message.content);
                  if (cst) {
                    return (
                      <div className="flex flex-col items-end">
                        <img
                          src={cst.url}
                          alt={cst.label}
                          loading="lazy"
                          decoding="async"
                          className="h-32 w-32 object-contain rounded-2xl drop-shadow-md my-0.5 cb-pop-in"
                        />
                        {inlineMeta}
                      </div>
                    );
                  }
                  const st = isStickerMessage(message.content);
                  if (st) {
                    return (
                      <div className="flex items-end justify-between gap-2 py-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-3xl">{st.emoji}</span>
                          <span className="text-sm font-bold">{st.label}</span>
                        </div>
                        {inlineMeta}
                      </div>
                    );
                  }
                  const urlMatch = message.content.match(/https?:\/\/[^\s]+/i);
                  const ytId = urlMatch ? extractYouTubeId(urlMatch[0]) : null;
                  const domain = urlMatch ? getDomainInfo(urlMatch[0]) : null;

                  return (
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-end justify-between gap-x-1">
                        <div className="space-y-1"><p className="whitespace-pre-wrap">{renderRichText(message.content)}</p>{translatedText && <p className="text-xs opacity-90 italic border-t border-current/20 pt-1">🌐 {translatedText}</p>}</div>
                        {inlineMeta}
                      </div>
                      {urlMatch && domain && (
                        <a
                          href={urlMatch[0]}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className={`block overflow-hidden rounded-2xl border transition hover:opacity-95 ${
                            isOwn
                              ? 'bg-white/15 border-white/25 text-white'
                              : 'bg-cbox-elevated/80 border-cbox-border text-cbox-text'
                          }`}
                        >
                          {ytId && (
                            <img
                              src={`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`}
                              alt="YouTube preview"
                              loading="lazy"
                              className="w-full max-h-36 object-cover"
                            />
                          )}
                          <div className="px-3 py-2 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[10px] font-bold uppercase tracking-wider opacity-80 block">
                                {domain.badge} · {domain.host}
                              </span>
                              <span className="text-xs font-medium truncate block opacity-95">{urlMatch[0]}</span>
                            </div>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-75" />
                          </div>
                        </a>
                      )}
                    </div>
                  );
                })()
              ) : (
                !message.isViewOnce &&
                message.mediaKind !== 'AUDIO' && <div className="flex justify-end">{inlineMeta}</div>
              )}
            </>
          )}
        </div>

        {/* VisionOS 2-Tier Compact Context Menu rendered via Portal to document.body (zero z-index/transform clipping) */}
        {showActions && !isDeleted && message.deliveryState !== 'SENDING' && message.deliveryState !== 'FAILED' && typeof document !== 'undefined' && createPortal(
          <div
            onClick={(e) => {
              e.stopPropagation();
              setShowActions(false);
            }}
            className="fixed inset-0 z-[9999] bg-slate-950/25 backdrop-blur-[4px] flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-[216px] space-y-2 cb-pop-in"
            >
              {/* Tier 1: Compact Quick Reactions Glass Pill */}
              {onReact && (
                <div className="flex items-center justify-between px-2 py-1.5 rounded-full cb-apple-glass-card shadow-2xl">
                  {QUICK_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        onReact(emoji);
                        setShowActions(false);
                      }}
                      className="h-7 w-7 rounded-full hover:bg-cbox-elevated/80 flex items-center justify-center text-base transition-transform hover:scale-125 active:scale-95"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}

              {/* Tier 2: Compact Labeled Translucent Glass Action Sheet */}
              <div className="rounded-2xl cb-apple-glass-card shadow-2xl overflow-hidden divide-y divide-cbox-border/45 text-xs font-semibold text-cbox-text">
                {onReply && (
                  <button
                    type="button"
                    onClick={() => {
                      onReply();
                      setShowActions(false);
                    }}
                    className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-cbox-surface/65 transition"
                  >
                    <span>Reply</span>
                    <span className="h-6 w-6 rounded-full bg-sky-500/15 text-sky-500 flex items-center justify-center">
                      <Reply className="h-3 w-3" />
                    </span>
                  </button>
                )}

                {message.content && !poll && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(message.content).catch(() => {});
                      setCopied(true);
                      window.setTimeout(() => {
                        setCopied(false);
                        setShowActions(false);
                      }, 450);
                    }}
                    className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-cbox-surface/65 transition"
                  >
                    <span>{copied ? 'Copied!' : 'Copy'}</span>
                    <span className="h-6 w-6 rounded-full bg-slate-500/15 text-cbox-muted flex items-center justify-center">
                      {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                    </span>
                  </button>
                )}

                {message.content && !poll && (
                  <button
                    type="button"
                    disabled={translating}
                    onClick={async () => {
                      setTranslating(true);
                      try {
                        const r = await apiFetch<{ result: string }>('/api/chat/ai/transform', {
                          method: 'POST',
                          body: JSON.stringify({ text: message.content, mode: 'translate' }),
                        });
                        setTranslatedText(r.result);
                      } catch {} finally {
                        setTranslating(false);
                        setShowActions(false);
                      }
                    }}
                    className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-cbox-surface/65 transition"
                  >
                    <span>{translating ? 'Translating…' : 'Translate (AI)'}</span>
                    <span className="h-6 w-6 rounded-full bg-violet-500/15 text-violet-500 flex items-center justify-center text-[11px]">
                      🌐
                    </span>
                  </button>
                )}

                {onStar && (
                  <button
                    type="button"
                    onClick={() => {
                      onStar();
                      setShowActions(false);
                    }}
                    className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-cbox-surface/65 transition"
                  >
                    <span>{message.isStarred ? 'Unstar' : 'Star'}</span>
                    <span className="h-6 w-6 rounded-full bg-amber-500/15 text-amber-500 flex items-center justify-center">
                      <Star className={`h-3 w-3 ${message.isStarred ? 'fill-amber-400' : ''}`} />
                    </span>
                  </button>
                )}

                {onPin && (
                  <button
                    type="button"
                    onClick={() => {
                      onPin();
                      setShowActions(false);
                    }}
                    className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-cbox-surface/65 transition"
                  >
                    <span>Pin</span>
                    <span className="h-6 w-6 rounded-full bg-indigo-500/15 text-indigo-500 flex items-center justify-center">
                      <Pin className="h-3 w-3" />
                    </span>
                  </button>
                )}

                {onForward && !message.isViewOnce && (
                  <button
                    type="button"
                    onClick={() => {
                      onForward();
                      setShowActions(false);
                    }}
                    className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-cbox-surface/65 transition"
                  >
                    <span>Forward</span>
                    <span className="h-6 w-6 rounded-full bg-cbox-accent/15 text-cbox-accent flex items-center justify-center">
                      <Forward className="h-3 w-3" />
                    </span>
                  </button>
                )}

                {isOwn && onEdit && !message.mediaKind && !poll && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftText(message.content);
                      setEditing(true);
                      setShowActions(false);
                    }}
                    className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-cbox-surface/65 transition"
                  >
                    <span>Edit</span>
                    <span className="h-6 w-6 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
                      <Pencil className="h-3 w-3" />
                    </span>
                  </button>
                )}

                {isOwn && onDelete && (
                  <button
                    type="button"
                    onClick={() => {
                      onDelete();
                      setShowActions(false);
                    }}
                    className="w-full px-3.5 py-2 flex items-center justify-between text-cbox-danger hover:bg-cbox-danger/10 transition"
                  >
                    <span>Delete</span>
                    <span className="h-6 w-6 rounded-full bg-cbox-danger/15 text-cbox-danger flex items-center justify-center">
                      <Trash2 className="h-3 w-3" />
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
      </div>

      {/* Reactions Pill Row */}
      {!isDeleted && visibleReactions.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-1 px-1">
          {visibleReactions.map((r) => {
            const reactedByMe = r.userIds.includes(currentUserId);
            return (
              <button
                key={r.emoji}
                type="button"
                onClick={() => onReact?.(r.emoji)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border transition shadow-sm ${
                  reactedByMe
                    ? 'bg-cbox-accent/15 border-cbox-accent/40 text-cbox-text'
                    : 'bg-cbox-surface/90 border-cbox-border text-cbox-muted hover:text-cbox-text'
                }`}
              >
                <span>{r.emoji}</span>
                <span className="text-[11px] font-semibold">{r.userIds.length}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Failed delivery retry button (only shown on error) */}
      {isOwn && !isDeleted && message.deliveryState === 'FAILED' && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 inline-flex items-center gap-1 text-[11px] text-cbox-danger font-semibold hover:underline px-1"
        >
          <RotateCcw className="h-3 w-3" /> Failed — Tap to Retry
        </button>
      )}
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  ImagePlus,
  Mic,
  Square,
  X,
  Eye,
  Clock,
  Zap,
  Plus,
  Smile,
  BarChart2,
  EyeOff,
} from 'lucide-react';
import type { ChatMessage } from '../../types';
import { EmojiStickerPicker } from '../ui/RankBadge';

interface MessageComposerProps {
  disabled?: boolean;
  offline?: boolean;
  replyTo?: ChatMessage | null;
  replyAuthorName?: string;
  onCancelReply?: () => void;
  onTypingChange?: (isTyping: boolean) => void;
  onSend: (text: string) => void;
  onSendMedia?: (file: File, caption: string, isViewOnce?: boolean) => Promise<void>;
  onOpenSchedule?: () => void;
}

export const MessageComposer: React.FC<MessageComposerProps> = ({
  disabled = false,
  offline = false,
  replyTo,
  replyAuthorName,
  onCancelReply,
  onTypingChange,
  onSend,
  onSendMedia,
  onOpenSchedule,
}) => {
  const [text, setText] = useState(() => localStorage.getItem('cbox_chat_draft') || '');
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [viewOnce, setViewOnce] = useState(false);

  // Clean collapsible drawers
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [quickRepliesOpen, setQuickRepliesOpen] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQ, setPollQ] = useState('');
  const [pollOpts, setPollOpts] = useState(['', '']);

  const QUICK_SNIPPETS = [
    'On my way! 🚀',
    'Busy right now, call you later 📞',
    'Sounds awesome! 🔥',
    'GG WP! 🎮',
  ];

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (text) localStorage.setItem('cbox_chat_draft', text);
    else localStorage.removeItem('cbox_chat_draft');
  }, [text]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    };
  }, []);

  function closeAllDrawers() {
    setPlusMenuOpen(false);
    setStickerOpen(false);
    setQuickRepliesOpen(false);
    setPollOpen(false);
  }

  function notifyTyping(active: boolean) {
    if (!onTypingChange) return;
    onTypingChange(active);
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    if (active) {
      typingTimeoutRef.current = window.setTimeout(() => onTypingChange(false), 2500);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || disabled || uploadingMedia) return;
    onSend(trimmed);
    setText('');
    closeAllDrawers();
    notifyTyping(false);
  }

  function handleSendPoll(e: React.FormEvent) {
    e.preventDefault();
    const q = pollQ.trim().replace(/\|/g, '/');
    const opts = pollOpts.map((o) => o.trim().replace(/\|/g, '/')).filter(Boolean);
    if (!q || opts.length < 2) return;
    onSend(`[POLL:${q}|${opts.join('|')}]`);
    setPollQ('');
    setPollOpts(['', '']);
    setPollOpen(false);
    setPlusMenuOpen(false);
  }

  async function handlePhotoPicked(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !onSendMedia) return;
    e.target.value = '';
    setPlusMenuOpen(false);
    setUploadingMedia(true);
    try {
      await onSendMedia(file, text.trim(), viewOnce);
      setViewOnce(false);
      setText('');
    } finally {
      setUploadingMedia(false);
    }
  }

  async function startRecording() {
    if (!navigator.mediaDevices?.getUserMedia || !onSendMedia || recording) return;
    closeAllDrawers();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/ogg')
          ? 'audio/ogg'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (chunksRef.current.length === 0) return;
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const ext = (recorder.mimeType || 'audio/webm').includes('ogg') ? 'ogg' : 'webm';
        const file = new File([blob], `voice-note.${ext}`, { type: blob.type });
        setUploadingMedia(true);
        try {
          await onSendMedia(file, '');
        } finally {
          setUploadingMedia(false);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    } catch {
      setRecording(false);
    }
  }

  function stopRecording(cancel = false) {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (cancel) chunksRef.current = [];
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  }

  return (
    <div className="px-2.5 pb-2.5 pt-1.5 pb-safe shrink-0 bg-transparent">
      {/* Collapsible Sticker & Emoji Drawer */}
      {stickerOpen && (
        <div className="mb-2 rounded-3xl cb-bento-card p-2.5 shadow-lg animate-fade-slide">
          <div className="flex items-center justify-between px-1 pb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-cbox-muted">
              Emojis & Stickers
            </span>
            <button
              type="button"
              onClick={() => setStickerOpen(false)}
              className="p-1 rounded-full text-cbox-muted hover:text-cbox-text"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <EmojiStickerPicker
            onPickEmoji={(em) => {
              setText((prev) => prev + em);
              inputRef.current?.focus();
            }}
            onPickSticker={(st) => {
              onSend(st);
              setStickerOpen(false);
            }}
          />
        </div>
      )}

      {/* Collapsible Quick Reply Snippets */}
      {quickRepliesOpen && (
        <div className="mb-2 flex items-center gap-1.5 px-2.5 py-2 rounded-2xl cb-bento-card overflow-x-auto animate-fade-slide">
          {QUICK_SNIPPETS.map((sn) => (
            <button
              key={sn}
              type="button"
              onClick={() => {
                onSend(sn);
                setQuickRepliesOpen(false);
                setPlusMenuOpen(false);
              }}
              className="px-3 py-1.5 rounded-full bg-cbox-surface border border-cbox-border text-[11px] font-semibold text-cbox-text hover:border-cbox-accent whitespace-nowrap shrink-0"
            >
              ⚡ {sn}
            </button>
          ))}
        </div>
      )}

      {/* Collapsible Quick Poll Creator */}
      {pollOpen && (
        <form
          onSubmit={handleSendPoll}
          className="mb-2 p-3 rounded-3xl cb-bento-card space-y-2 shadow-lg animate-fade-slide"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-cbox-accent flex items-center gap-1.5">
              <BarChart2 className="h-3.5 w-3.5" /> Create Live Poll
            </span>
            <button
              type="button"
              onClick={() => setPollOpen(false)}
              className="p-1 rounded-full text-cbox-muted hover:text-cbox-text"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <input
            type="text"
            required
            maxLength={120}
            value={pollQ}
            onChange={(e) => setPollQ(e.target.value)}
            placeholder="Ask a question..."
            className="w-full rounded-xl bg-cbox-elevated/80 border border-cbox-border px-3 py-1.5 text-xs text-cbox-text"
          />
          <div className="grid grid-cols-2 gap-1.5">
            {pollOpts.map((opt, idx) => (
              <input
                key={idx}
                type="text"
                required={idx < 2}
                maxLength={50}
                value={opt}
                onChange={(e) => {
                  const next = [...pollOpts];
                  next[idx] = e.target.value;
                  setPollOpts(next);
                }}
                placeholder={`Option ${idx + 1}`}
                className="rounded-xl bg-cbox-elevated/80 border border-cbox-border px-2.5 py-1.5 text-xs text-cbox-text"
              />
            ))}
          </div>
          <div className="flex items-center justify-between pt-0.5">
            {pollOpts.length < 4 ? (
              <button
                type="button"
                onClick={() => setPollOpts((prev) => [...prev, ''])}
                className="text-[11px] font-semibold text-cbox-accent hover:underline"
              >
                + Add option
              </button>
            ) : (
              <span />
            )}
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-full cb-cobalt-bubble text-xs font-bold"
            >
              Send Poll
            </button>
          </div>
        </form>
      )}

      {/* Collapsible + Attachment Glass Tray */}
      {plusMenuOpen && (
        <div className="mb-2 p-2.5 rounded-3xl cb-bento-card grid grid-cols-3 sm:grid-cols-5 gap-1.5 shadow-lg animate-fade-slide">
          {onSendMedia && (
            <button
              type="button"
              disabled={disabled || offline || uploadingMedia}
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-col items-center gap-1 p-2 rounded-2xl hover:bg-cbox-elevated/80 transition"
            >
              <span className="h-9 w-9 rounded-full bg-sky-500/15 text-sky-500 flex items-center justify-center">
                <ImagePlus className="h-4 w-4" />
              </span>
              <span className="text-[10px] font-semibold text-cbox-text">Media</span>
            </button>
          )}
          {onSendMedia && (
            <button
              type="button"
              onClick={() => setViewOnce((v) => !v)}
              className={`flex flex-col items-center gap-1 p-2 rounded-2xl transition ${
                viewOnce ? 'bg-amber-400/20 ring-1 ring-amber-400' : 'hover:bg-cbox-elevated/80'
              }`}
            >
              <span
                className={`h-9 w-9 rounded-full flex items-center justify-center ${
                  viewOnce ? 'bg-amber-400 text-slate-950' : 'bg-amber-500/15 text-amber-500'
                }`}
              >
                <Eye className="h-4 w-4" />
              </span>
              <span className="text-[10px] font-semibold text-cbox-text">
                {viewOnce ? '1x Armed' : '1x Once'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setPollOpen((v) => !v);
              setQuickRepliesOpen(false);
            }}
            className="flex flex-col items-center gap-1 p-2 rounded-2xl hover:bg-cbox-elevated/80 transition"
          >
            <span className="h-9 w-9 rounded-full bg-violet-500/15 text-violet-500 flex items-center justify-center">
              <BarChart2 className="h-4 w-4" />
            </span>
            <span className="text-[10px] font-semibold text-cbox-text">Poll</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setText((prev) => (prev ? `${prev} ||secret||` : '||spoiler text||'));
              setPlusMenuOpen(false);
              inputRef.current?.focus();
            }}
            className="flex flex-col items-center gap-1 p-2 rounded-2xl hover:bg-cbox-elevated/80 transition"
          >
            <span className="h-9 w-9 rounded-full bg-rose-500/15 text-rose-500 flex items-center justify-center">
              <EyeOff className="h-4 w-4" />
            </span>
            <span className="text-[10px] font-semibold text-cbox-text">Spoiler</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setQuickRepliesOpen((v) => !v);
              setPollOpen(false);
            }}
            className="flex flex-col items-center gap-1 p-2 rounded-2xl hover:bg-cbox-elevated/80 transition"
          >
            <span className="h-9 w-9 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
              <Zap className="h-4 w-4" />
            </span>
            <span className="text-[10px] font-semibold text-cbox-text">Quick</span>
          </button>
          {onOpenSchedule && (
            <button
              type="button"
              onClick={() => {
                setPlusMenuOpen(false);
                onOpenSchedule();
              }}
              className="flex flex-col items-center gap-1 p-2 rounded-2xl hover:bg-cbox-elevated/80 transition"
            >
              <span className="h-9 w-9 rounded-full bg-indigo-500/15 text-indigo-500 flex items-center justify-center">
                <Clock className="h-4 w-4" />
              </span>
              <span className="text-[10px] font-semibold text-cbox-text">Schedule</span>
            </button>
          )}
        </div>
      )}

      {/* Floating Glass Pill Container */}
      <div className="rounded-[28px] cb-bento-card shadow-md overflow-hidden">
        {/* Reply-to preview strip */}
        {replyTo && (
          <div className="flex items-center justify-between gap-2 px-4 py-2 bg-cbox-elevated/70 border-b border-cbox-border/60 text-xs">
            <div className="min-w-0 border-l-2 border-cbox-accent pl-2.5">
              <span className="font-semibold text-cbox-accent block">
                Replying to {replyAuthorName || 'message'}
              </span>
              <span className="text-cbox-muted line-clamp-1">
                {replyTo.mediaKind === 'IMAGE'
                  ? replyTo.content || '📷 Photo'
                  : replyTo.mediaKind === 'AUDIO'
                    ? '🎤 Voice note'
                    : replyTo.content}
              </span>
            </div>
            <button
              type="button"
              onClick={onCancelReply}
              aria-label="Cancel reply"
              className="p-1 rounded-full text-cbox-muted hover:text-cbox-text"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {viewOnce && !recording && (
          <div className="flex items-center justify-between px-4 py-1 bg-amber-400/15 border-b border-amber-400/30 text-[11px] font-bold text-amber-600 dark:text-amber-300">
            <span className="flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5" /> 1x View-Once armed for next media
            </span>
            <button type="button" onClick={() => setViewOnce(false)} className="underline text-[10px]">
              Turn off
            </button>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
          onChange={handlePhotoPicked}
          className="hidden"
        />

        {recording ? (
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
            <div className="flex items-center gap-2.5 text-sm text-cbox-danger font-semibold">
              <span className="h-2.5 w-2.5 rounded-full bg-cbox-danger animate-pulse" />
              <div className="flex items-center gap-0.5 h-4 text-cbox-danger">
                <span className="cb-eq-bar" style={{ animationDelay: '0ms' }} />
                <span className="cb-eq-bar" style={{ animationDelay: '150ms' }} />
                <span className="cb-eq-bar" style={{ animationDelay: '300ms' }} />
              </div>
              <span className="tabular-nums text-xs">
                {Math.floor(recordSeconds / 60)}:{String(recordSeconds % 60).padStart(2, '0')}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stopRecording(true)}
                className="px-3 py-1.5 rounded-full text-xs font-semibold border border-cbox-border text-cbox-muted hover:text-cbox-text"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => stopRecording(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full cb-cobalt-bubble text-xs font-bold"
              >
                <Square className="h-3 w-3 fill-current" /> Send
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex items-end gap-2 p-2">
            {/* Single + Glass Menu Toggle */}
            <button
              type="button"
              disabled={disabled || uploadingMedia}
              onClick={() => {
                setPlusMenuOpen((v) => !v);
                setStickerOpen(false);
              }}
              aria-label="Open attachments menu"
              className={`h-10 w-10 shrink-0 rounded-full flex items-center justify-center transition-all ${
                plusMenuOpen
                  ? 'bg-cbox-accent text-white rotate-45 shadow-sm'
                  : 'bg-cbox-elevated/90 border border-cbox-border/80 text-cbox-text hover:text-cbox-accent'
              }`}
            >
              <Plus className="h-5 w-5" />
            </button>

            {/* Spacious Pill Input with inline Emoji/Sticker button */}
            <div className="flex-1 flex items-end gap-1 rounded-[22px] bg-cbox-elevated/75 border border-cbox-border/80 px-3 py-1 focus-within:border-cbox-accent transition">
              <textarea
                ref={inputRef}
                rows={1}
                value={text}
                maxLength={2000}
                disabled={disabled || uploadingMedia}
                onChange={(e) => {
                  setText(e.target.value);
                  notifyTyping(e.target.value.trim().length > 0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit(e);
                  }
                }}
                placeholder={
                  uploadingMedia
                    ? 'Uploading media…'
                    : offline
                      ? 'Offline — reconnect to send…'
                      : 'Message…'
                }
                aria-label="Message input"
                className="flex-1 resize-none max-h-28 bg-transparent py-1.5 text-[15px] sm:text-sm text-cbox-text placeholder:text-cbox-muted focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  setStickerOpen((v) => !v);
                  setPlusMenuOpen(false);
                }}
                aria-label="Emojis and Stickers"
                className={`p-1.5 mb-0.5 rounded-full transition shrink-0 ${
                  stickerOpen ? 'text-cbox-accent bg-cbox-accent/10' : 'text-cbox-muted hover:text-cbox-text'
                }`}
              >
                <Smile className="h-5 w-5" />
              </button>
            </div>

            {/* Morphing Send / Hold-or-Tap Mic Button */}
            {text.trim() ? (
              <button
                type="submit"
                disabled={disabled || uploadingMedia}
                aria-label="Send message"
                className="h-10 w-10 shrink-0 rounded-full cb-cobalt-bubble disabled:opacity-40 flex items-center justify-center transition"
              >
                <Send className="h-4 w-4" />
              </button>
            ) : onSendMedia ? (
              <button
                type="button"
                disabled={disabled || offline || uploadingMedia}
                onClick={startRecording}
                title="Tap to record voice note"
                aria-label="Record voice note"
                className="h-10 w-10 shrink-0 rounded-full bg-cbox-accent/15 text-cbox-accent border border-cbox-accent/30 hover:bg-cbox-accent/25 disabled:opacity-40 flex items-center justify-center transition"
              >
                <Mic className="h-4 w-4" />
              </button>
            ) : null}
          </form>
        )}
      </div>
    </div>
  );
};

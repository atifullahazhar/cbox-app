import React, { useEffect, useState } from 'react';
import { Plus, Images } from 'lucide-react';
import type { PostAudience, PostItem, StoryItem } from '../types';
import { apiFetch } from '../lib/api';
import { PostCard } from '../components/posts/PostCard';
import { PostComposer } from '../components/posts/PostComposer';
import { StoryBar } from '../components/stories/StoryBar';
import { UserProfileModal } from '../components/profile/UserProfileModal';
import { ReportModal } from '../components/ui/ReportModal';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton';

interface PostsScreenProps {
  onStatsChanged: () => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export const PostsScreen: React.FC<PostsScreenProps> = ({ onStatsChanged, onNotify }) => {
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedFilter, setFeedFilter] = useState<'all' | 'trending' | 'friends' | 'saved'>('all');
  const [activeTag, setActiveTag] = useState<string>('');
  const [activeHashtag, setActiveHashtag] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [profileUsername, setProfileUsername] = useState<string | null>(null);
  const [reportPost, setReportPost] = useState<PostItem | null>(null);

  async function loadFeed() {
    setLoading(true);
    try {
      const [pRes, sRes] = await Promise.all([
        apiFetch<{ posts: PostItem[] }>('/api/posts/feed'),
        apiFetch<{ stories: StoryItem[] }>('/api/stories'),
      ]);
      setPosts(pRes.posts);
      setStories(sRes.stories);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load feed.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFeed();
  }, []);

  async function handleEdit(postId: string, caption: string, audience: PostAudience) {
    try {
      const res = await apiFetch<{ post: PostItem }>(`/api/posts/${postId}`, {
        method: 'PATCH',
        body: JSON.stringify({ caption, audience }),
      });
      setPosts((prev) => prev.map((p) => (p.id === postId ? res.post : p)));
      onNotify('Post updated.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update post.', 'error');
    }
  }

  async function handleDelete(postId: string) {
    try {
      await apiFetch(`/api/posts/${postId}`, { method: 'DELETE' });
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      onStatsChanged();
      onNotify('Post deleted.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete post.', 'error');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-cbox-text">Posts & Stories</h1>
          <p className="text-xs text-cbox-muted">
            24-hour stories, public posts, and friends-only photos.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setComposerOpen(true)}
          aria-label="Create new post"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cbox-accent text-slate-950 hover:bg-cbox-accentHover text-sm font-semibold shadow-sm transition"
        >
          <Plus className="h-4 w-4" />
          <span>New Post</span>
        </button>
      </div>

      <StoryBar
        stories={stories}
        onStoryCreated={(s) => setStories((prev) => [s, ...prev])}
        onStoryDeleted={(id) => setStories((prev) => prev.filter((s) => s.id !== id))}
        onStoryViewed={(id) =>
          setStories((prev) => prev.map((s) => (s.id === id ? { ...s, viewedByMe: true } : s)))
        }
        onNotify={onNotify}
      />
      {/* CB1.2 Smart Feed Tabs & Clickable #Hashtags */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {([
            { id: 'all', label: '✨ For You' },
            { id: 'trending', label: '🔥 Trending' },
            { id: 'friends', label: '👥 Friends' },
            { id: 'saved', label: '🔖 Saved' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFeedFilter(t.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition ${
                feedFilter === t.id ? 'cb-cobalt-bubble border-transparent' : 'cb-bento-card text-cbox-muted hover:text-cbox-text'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {(() => {
          const tags = Array.from(new Set(posts.flatMap((p) => (p.caption.match(/#[a-zA-Z0-9_]+/g) || [])))).slice(0, 8);
          if (tags.length === 0) return null;
          return (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {activeTag && (
                <button type="button" onClick={() => setActiveTag('')} className="px-2.5 py-0.5 rounded-full bg-cbox-danger/15 text-cbox-danger text-[11px] font-bold">
                  ✕ Clear
                </button>
              )}
              {tags.map((tg) => (
                <button
                  key={tg}
                  type="button"
                  onClick={() => setActiveTag(activeTag === tg ? '' : tg)}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border transition ${
                    activeTag === tg ? 'bg-cbox-accent text-white border-cbox-accent' : 'bg-cbox-surface/70 border-cbox-border text-cbox-accent'
                  }`}
                >
                  {tg}
                </button>
              ))}
            </div>
          );
        })()}
      </div>



      {loading ? (
        <LoadingSkeleton variant="card" rows={2} />
      ) : posts.length === 0 ? (
        <EmptyState
          icon={<Images className="h-6 w-6" />}
          title="Your feed is quiet"
          description="Share a photo post with your friends or publicly, or accept friend requests to see friends-only updates."
          action={
            <button
              type="button"
              onClick={() => setComposerOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cbox-accent text-slate-950 text-sm font-semibold"
            >
              <Plus className="h-4 w-4" /> Create first post
            </button>
          }
        />
      ) : (
        <div className="space-y-5">
          {(() => {
            const tagCounts = new Map<string, number>();
            posts.forEach((p) => {
              const matches = p.caption.match(/#[a-zA-Z0-9_]+/g) || [];
              matches.forEach((t) => {
                const k = t.toLowerCase();
                tagCounts.set(k, (tagCounts.get(k) || 0) + 1);
              });
            });
            const trending = Array.from(tagCounts.entries())
              .sort((a, b) => b[1] - a[1])
              .map(([tag]) => tag)
              .slice(0, 8);
            const displayTags = trending.length > 0 ? trending : ['#gaming', '#minecraft', '#vibes', '#chatterbox'];
            return (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setActiveHashtag(null)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap ${
                    !activeHashtag ? 'bg-cbox-accent text-slate-950 border-cbox-accent' : 'bg-cbox-surface border-cbox-border text-cbox-muted'
                  }`}
                >
                  🔥 Explore All
                </button>
                {displayTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setActiveHashtag(activeHashtag === tag ? null : tag)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap ${
                      activeHashtag === tag ? 'bg-cbox-violet text-white border-cbox-violet' : 'bg-cbox-surface border-cbox-border text-cbox-text'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            );
          })()}
          {(activeHashtag
            ? posts.filter((p) => p.caption.toLowerCase().includes(activeHashtag))
            : posts
          ).map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onEdit={handleEdit}
              onDelete={handleDelete}
              onOpenProfile={(uname) => setProfileUsername(uname)}
              onReportSoon={() => setReportPost(post)}
            />
          ))}
        </div>
      )}

      <PostComposer
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        onCreated={(created) => {
          setPosts((prev) => [created, ...prev]);
          onStatsChanged();
          onNotify('Post published.', 'success');
        }}
      />

      <UserProfileModal username={profileUsername} onClose={() => setProfileUsername(null)} />

      <ReportModal
        open={Boolean(reportPost)}
        targetLabel={reportPost ? `@${reportPost.author.username}'s post` : 'post'}
        targetPostId={reportPost?.id}
        targetUserId={reportPost?.author.id}
        onClose={() => setReportPost(null)}
        onSubmitted={() => onNotify('Post report submitted for safety review.', 'success')}
      />
    </div>
  );
};

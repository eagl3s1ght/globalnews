import { useEffect, useState } from 'react';
import { ExternalLink, MessageSquare, Send, X } from 'lucide-react';
import type { ArticleComment, NewsArticle, Silo } from '../../shared/types';
import { REACTION_EMOJIS } from '../../shared/types';
import { api } from '../lib/api';
import { extractDomain, formatRelativeTime } from '../lib/format';
import { EmotionBadge } from './EmotionBadge';

export function ArticleDetailModal({
  articleId,
  initialArticle,
  silos,
  onClose,
  onArticleUpdated,
  onSelectSource,
  onSelectTag,
  onSelectCategory,
}: {
  articleId: string;
  initialArticle?: NewsArticle;
  silos: Silo[];
  onClose: () => void;
  onArticleUpdated?: (article: NewsArticle) => void;
  onSelectSource?: (domain: string) => void;
  onSelectTag?: (tag: string) => void;
  onSelectCategory?: (category: NewsArticle['category']) => void;
}) {
  const [article, setArticle] = useState<NewsArticle | null>(initialArticle || null);
  const [comments, setComments] = useState<ArticleComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [authorName, setAuthorName] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getArticle(articleId)
      .then((res) => {
        if (!active) return;
        setArticle(res.article);
        setComments(res.comments);
        onArticleUpdated?.(res.article);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      active = false;
      window.removeEventListener('keydown', onKey);
    };
  }, [articleId]);

  const handleReact = async (emoji: string) => {
    if (!article) return;
    try {
      const res = await api.reactToArticle(article.id, emoji);
      const updated = { ...article, reactions: res.reactions };
      setArticle(updated);
      onArticleUpdated?.(updated);
    } catch (err) {
      console.error(err);
    }
  };

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!article || !commentBody.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.postComment(article.id, authorName || 'Reader', commentBody.trim());
      setComments((prev) => [res.comment, ...prev]);
      setCommentBody('');
      const updated = { ...article, commentsCount: article.commentsCount + 1 };
      setArticle(updated);
      onArticleUpdated?.(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post comment');
    } finally {
      setSubmitting(false);
    }
  };

  const silo = silos.find((s) => s.code === article?.silo);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-6 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="gn-card relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div
          className="flex items-center justify-between border-b px-5 py-3.5"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            {silo && (
              <span>
                {silo.flag} {silo.name}
              </span>
            )}
            <span>·</span>
            {article && onSelectSource && article.sourceDomain ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSelectSource(article.sourceDomain);
                }}
                className="font-semibold hover:underline cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                {article.source} ({article.sourceDomain})
              </button>
            ) : (
              <span>{article?.source || 'GlobalNews'}</span>
            )}
            {article && (
              <>
                <span>·</span>
                <span>{formatRelativeTime(article.publishedAt)}</span>
              </>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 hover:opacity-75 cursor-pointer"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 space-y-5">
          {article ? (
            <>
              {article.imageUrl && (
                <img
                  src={article.imageUrl}
                  alt=""
                  className="aspect-[16/9] w-full rounded-lg object-cover gn-muted"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              )}

              <div className="flex flex-wrap items-center gap-2">
                <EmotionBadge emotion={article.emotion} />
                <span className="rounded-full gn-muted px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider">
                  {article.timeFocus === 'future' ? 'Next / Forecast' : article.timeFocus === 'past' ? 'Archive' : 'Now'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (onSelectCategory) {
                      onClose();
                      onSelectCategory(article.category);
                    }
                  }}
                  className="rounded-full gn-muted px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider hover:underline cursor-pointer"
                >
                  {article.category}
                </button>
                {article.tags?.map((tag) => (
                  <button
                    type="button"
                    key={tag}
                    onClick={() => {
                      if (onSelectTag) {
                        onClose();
                        onSelectTag(tag);
                      }
                    }}
                    className="rounded-full border px-2 py-0.5 text-[11px] font-medium hover:underline cursor-pointer"
                    style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                  >
                    #{tag}
                  </button>
                ))}
              </div>

              <h2 className="font-display text-2xl font-bold leading-tight">{article.title}</h2>

              <p className="text-sm sm:text-base leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {article.summary}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <a
                  href={article.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="gn-accent-btn inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold hover:opacity-90 transition-opacity"
                >
                  Read full dispatch on {extractDomain(article.url)}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {article.reads} reads
                </span>
              </div>

              {/* Reactions */}
              <div className="border-t pt-4" style={{ borderColor: 'var(--border)' }}>
                <div className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--text-muted)' }}>
                  React to this story
                </div>
                <div className="flex flex-wrap gap-2">
                  {REACTION_EMOJIS.map((emoji) => {
                    const count = article.reactions.find((r) => r.emoji === emoji)?.count ?? 0;
                    return (
                      <button
                        key={emoji}
                        onClick={() => handleReact(emoji)}
                        className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-transform active:scale-95 cursor-pointer"
                        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-muted)' }}
                      >
                        <span>{emoji}</span>
                        <span>{count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Comments */}
              <div className="border-t pt-4 space-y-4" style={{ borderColor: 'var(--border)' }}>
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  <MessageSquare className="h-3.5 w-3.5" />
                  Reader Discussion ({comments.length})
                </div>

                <form onSubmit={handleComment} className="space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={authorName}
                      onChange={(e) => setAuthorName(e.target.value)}
                      placeholder="Your name (optional)"
                      maxLength={40}
                      className="w-40 rounded-lg border px-3 py-1.5 text-xs bg-transparent outline-none"
                      style={{ borderColor: 'var(--border)' }}
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={commentBody}
                      onChange={(e) => setCommentBody(e.target.value)}
                      placeholder="Share a grounded perspective..."
                      maxLength={600}
                      required
                      className="flex-1 rounded-lg border px-3 py-2 text-xs sm:text-sm bg-transparent outline-none"
                      style={{ borderColor: 'var(--border)' }}
                    />
                    <button
                      type="submit"
                      disabled={submitting || !commentBody.trim()}
                      className="gn-accent-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" /> Post
                    </button>
                  </div>
                  {error && <p className="text-xs text-rose-500">{error}</p>}
                </form>

                {loading && comments.length === 0 ? (
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Loading discussion...</p>
                ) : comments.length === 0 ? (
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    No comments yet. Be the first to weigh in.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {comments.map((cm) => (
                      <div
                        key={cm.id}
                        className="rounded-lg p-3 text-xs sm:text-sm"
                        style={{ backgroundColor: 'var(--surface-muted)' }}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-semibold">{cm.authorName}</span>
                          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {formatRelativeTime(cm.createdAt)}
                          </span>
                        </div>
                        <p className="leading-relaxed">{cm.body}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
              {error || 'Loading article...'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

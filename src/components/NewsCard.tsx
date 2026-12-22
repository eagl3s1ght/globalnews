import { Clock, Eye, MessageSquare, Pin, Sparkles, UserCheck } from 'lucide-react';
import type { NewsArticle, Silo } from '../../shared/types';
import { formatRelativeTime } from '../lib/format';
import { EmotionBadge } from './EmotionBadge';

const FOCUS_LABELS = {
  now: { label: 'NOW', cls: 'bg-sky-500/15 text-sky-600 dark:text-sky-300' },
  future: { label: 'NEXT', cls: 'bg-violet-500/15 text-violet-600 dark:text-violet-300' },
  past: { label: 'ARCHIVE', cls: 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-300' },
};

export function NewsCard({
  article,
  silo,
  onSelect,
  onSelectSource,
  onSelectTag,
}: {
  article: NewsArticle;
  silo?: Silo;
  onSelect: (article: NewsArticle) => void;
  onSelectSource?: (domain: string) => void;
  onSelectTag?: (tag: string) => void;
}) {
  const focus = FOCUS_LABELS[article.timeFocus] || FOCUS_LABELS.now;
  const totalReactions = article.reactions.reduce((acc, r) => acc + r.count, 0);

  return (
    <article
      onClick={() => onSelect(article)}
      className="gn-card group flex flex-col overflow-hidden cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-md"
    >
      {article.imageUrl && (
        <div className="relative aspect-[16/9] w-full overflow-hidden gn-muted">
          <img
            src={article.imageUrl}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            onError={(e) => {
              (e.currentTarget.parentElement as HTMLElement).style.display = 'none';
            }}
          />
          {article.pinned && (
            <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
              <Pin className="h-3 w-3" /> Pinned
            </span>
          )}
        </div>
      )}

      <div className="flex flex-1 flex-col p-4 gap-2.5">
        {/* Top meta row */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5">
            <EmotionBadge emotion={article.emotion} size="xs" />
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${focus.cls}`}>
              {focus.label}
            </span>
            {article.sourceType === 'citizen' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-teal-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-teal-600 dark:text-teal-300">
                <UserCheck className="h-2.5 w-2.5" /> Citizen
              </span>
            )}
          </div>
          {silo && (
            <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              {silo.flag} {silo.code.toUpperCase()}
            </span>
          )}
        </div>

        {/* Title */}
        <h3 className="font-display text-base sm:text-lg font-bold leading-snug line-clamp-3 group-hover:underline decoration-1 underline-offset-2">
          {!article.imageUrl && article.pinned && (
            <Pin className="inline h-3.5 w-3.5 mr-1 text-amber-500" />
          )}
          {article.title}
        </h3>

        {/* Summary */}
        <p className="text-xs sm:text-sm leading-relaxed line-clamp-3 flex-1" style={{ color: 'var(--text-muted)' }}>
          {article.summary}
        </p>

        {/* Tags */}
        {article.tags && article.tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {article.tags.slice(0, 4).map((tag) =>
              onSelectTag ? (
                <button
                  type="button"
                  key={tag}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectTag(tag);
                  }}
                  title={`Show all #${tag} articles`}
                  className="rounded px-1.5 py-0.5 text-[10px] font-medium gn-muted hover:underline cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  #{tag}
                </button>
              ) : (
                <span
                  key={tag}
                  className="rounded px-1.5 py-0.5 text-[10px] font-medium gn-muted"
                  style={{ color: 'var(--text-muted)' }}
                >
                  #{tag}
                </span>
              )
            )}
          </div>
        )}

        {/* Footer */}
        <div
          className="mt-1 flex items-center justify-between border-t pt-2.5 text-[11px]"
          style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {onSelectSource && article.sourceDomain ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectSource(article.sourceDomain);
                }}
                title={`View critical breakdown for ${article.sourceDomain}`}
                className="font-semibold truncate max-w-[140px] hover:underline cursor-pointer"
                style={{ color: 'var(--text)' }}
              >
                {article.source}
              </button>
            ) : (
              <span className="font-semibold truncate max-w-[140px]" style={{ color: 'var(--text)' }}>
                {article.source}
              </span>
            )}
            <span className="inline-flex items-center gap-1 shrink-0">
              <Clock className="h-3 w-3" />
              {formatRelativeTime(article.publishedAt)}
            </span>
            {article.aiEnriched && (
              <span title="AI-verified summary & classification">
                <Sparkles className="h-3 w-3 text-violet-500 shrink-0" />
              </span>
            )}
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            {totalReactions > 0 && <span>✨ {totalReactions}</span>}
            {article.commentsCount > 0 && (
              <span className="inline-flex items-center gap-0.5">
                <MessageSquare className="h-3 w-3" /> {article.commentsCount}
              </span>
            )}
            <span className="inline-flex items-center gap-0.5">
              <Eye className="h-3 w-3" /> {article.reads}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}

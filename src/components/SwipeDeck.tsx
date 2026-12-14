import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Bookmark, ExternalLink, RotateCcw } from 'lucide-react';
import type { NewsArticle, Silo } from '../../shared/types';
import { formatRelativeTime } from '../lib/format';
import { EmotionBadge } from './EmotionBadge';

export function SwipeDeck({
  articles,
  silos,
  onOpenArticle,
}: {
  articles: NewsArticle[];
  silos: Silo[];
  onOpenArticle: (article: NewsArticle) => void;
}) {
  const [index, setIndex] = useState(0);
  const [savedIds, setSavedIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('gn_saved_articles') || '[]');
    } catch {
      return [];
    }
  });

  const current = articles[index];

  const advance = () => setIndex((i) => Math.min(i + 1, articles.length));
  const rewind = () => setIndex((i) => Math.max(i - 1, 0));

  const toggleSave = (id: string) => {
    setSavedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      localStorage.setItem('gn_saved_articles', JSON.stringify(next));
      return next;
    });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') advance();
      if (e.key === 'ArrowLeft') rewind();
      if (e.key === 'Enter' && current) onOpenArticle(current);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, articles.length]);

  if (articles.length === 0) {
    return (
      <div className="gn-card p-10 text-center space-y-2">
        <p className="font-display text-lg font-bold">No stories in this deck yet</p>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          Try broadening your silo or emotion filters.
        </p>
      </div>
    );
  }

  if (!current) {
    return (
      <div className="mx-auto max-w-lg gn-card p-10 text-center space-y-4">
        <h2 className="font-display text-2xl font-bold">You’re all caught up!</h2>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          You reviewed all {articles.length} stories in this deck. Saved stories: {savedIds.length}.
        </p>
        <button
          onClick={() => setIndex(0)}
          className="gn-accent-btn inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" /> Restart Deck
        </button>
      </div>
    );
  }

  const silo = silos.find((s) => s.code === current.silo);
  const isSaved = savedIds.includes(current.id);

  return (
    <section className="mx-auto max-w-xl space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">Swipe Deck</h1>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Use ← / → keys or buttons below to skim headlines fast.
          </p>
        </div>
        <span className="text-xs font-mono font-semibold" style={{ color: 'var(--text-muted)' }}>
          {index + 1} / {articles.length}
        </span>
      </div>

      {/* Progress bar */}
      <div className="h-1.5 w-full rounded-full gn-muted overflow-hidden">
        <div
          className="h-full transition-all duration-300"
          style={{
            width: `${((index + 1) / articles.length) * 100}%`,
            backgroundColor: 'var(--accent)',
          }}
        />
      </div>

      {/* Active Card */}
      <div className="gn-card overflow-hidden shadow-lg">
        {current.imageUrl && (
          <img
            src={current.imageUrl}
            alt=""
            className="aspect-[16/9] w-full object-cover gn-muted"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        )}
        <div className="p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <EmotionBadge emotion={current.emotion} />
              <span className="rounded-full gn-muted px-2.5 py-0.5 text-[11px] font-bold uppercase">
                {current.timeFocus === 'future' ? 'NEXT' : current.timeFocus.toUpperCase()}
              </span>
            </div>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {silo ? `${silo.flag} ${silo.name}` : current.silo} · {formatRelativeTime(current.publishedAt)}
            </span>
          </div>

          <h2 className="font-display text-2xl font-bold leading-snug">{current.title}</h2>
          <p className="text-sm sm:text-base leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {current.summary}
          </p>

          <div className="flex items-center justify-between pt-2 text-xs" style={{ color: 'var(--text-muted)' }}>
            <span className="font-semibold" style={{ color: 'var(--text)' }}>
              {current.source}
            </span>
            <button
              onClick={() => onOpenArticle(current)}
              className="inline-flex items-center gap-1 font-semibold hover:underline cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              Open full story <ExternalLink className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between gap-3">
        <button
          onClick={rewind}
          disabled={index === 0}
          className="gn-card flex-1 inline-flex items-center justify-center gap-2 py-3 text-sm font-semibold disabled:opacity-40 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" /> Previous
        </button>

        <button
          onClick={() => toggleSave(current.id)}
          className="gn-card px-4 py-3 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          style={isSaved ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined}
        >
          <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
          {isSaved ? 'Saved' : 'Save'}
        </button>

        <button
          onClick={advance}
          className="gn-accent-btn flex-1 inline-flex items-center justify-center gap-2 py-3 text-sm font-semibold cursor-pointer"
        >
          Next <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}

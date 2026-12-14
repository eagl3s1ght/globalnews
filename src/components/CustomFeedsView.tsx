import { useEffect, useState } from 'react';
import { ArrowLeft, Plus, Sliders, Trash2 } from 'lucide-react';
import type { CategoryId, CustomFeed, Emotion, NewsArticle, Silo, TimeFocus } from '../../shared/types';
import { CATEGORIES, EMOTION_META } from '../../shared/types';
import { api } from '../lib/api';
import { NewsCard } from './NewsCard';

export function CustomFeedsView({
  silos,
  onSelectArticle,
}: {
  silos: Silo[];
  onSelectArticle: (article: NewsArticle) => void;
}) {
  const [feeds, setFeeds] = useState<CustomFeed[]>([]);
  const [activeFeed, setActiveFeed] = useState<CustomFeed | null>(null);
  const [feedArticles, setFeedArticles] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  // Builder state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedSilos, setSelectedSilos] = useState<string[]>([]);
  const [selectedEmotions, setSelectedEmotions] = useState<Emotion[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<CategoryId[]>([]);
  const [selectedFoci, setSelectedFoci] = useState<TimeFocus[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadFeeds = async () => {
    setLoading(true);
    try {
      const res = await api.getFeeds();
      setFeeds(res.feeds);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFeeds();
  }, []);

  const openFeed = async (feed: CustomFeed) => {
    setActiveFeed(feed);
    const res = await api.getArticles({
      silo: feed.silos.length ? feed.silos.join(',') : undefined,
      emotion: feed.emotions.length ? feed.emotions.join(',') : undefined,
      category: feed.categories.length ? feed.categories.join(',') : undefined,
      timeFocus: feed.timeFoci.length ? feed.timeFoci.join(',') : undefined,
      sourceType: feed.sourceType !== 'both' ? feed.sourceType : undefined,
      limit: 48,
    });
    setFeedArticles(res.articles);
  };

  const toggleItem = <T,>(list: T[], item: T, set: (v: T[]) => void) => {
    set(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.createFeed({
        name,
        description,
        silos: selectedSilos,
        emotions: selectedEmotions,
        categories: selectedCategories,
        timeFoci: selectedFoci,
        sourceType: 'both',
      });
      setFeeds((prev) => [res.feed, ...prev]);
      setName('');
      setDescription('');
      setSelectedSilos([]);
      setSelectedEmotions([]);
      setSelectedCategories([]);
      setSelectedFoci([]);
      setCreating(false);
      openFeed(res.feed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create feed');
    }
  };

  const handleDelete = async (id: string) => {
    await api.deleteFeed(id);
    setFeeds((prev) => prev.filter((f) => f.id !== id));
    if (activeFeed?.id === id) setActiveFeed(null);
  };

  if (activeFeed) {
    return (
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <button
              onClick={() => setActiveFeed(null)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              <ArrowLeft className="h-3.5 w-3.5" /> All Custom Feeds
            </button>
            <h1 className="font-display text-2xl sm:text-3xl font-bold">{activeFeed.name}</h1>
            {activeFeed.description && (
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                {activeFeed.description}
              </p>
            )}
          </div>
          <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            {feedArticles.length} matching stories
          </span>
        </div>

        {feedArticles.length === 0 ? (
          <div className="gn-card p-10 text-center">
            <p className="font-display font-bold">No stories match this feed yet.</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {feedArticles.map((article) => (
              <NewsCard
                key={article.id}
                article={article}
                silo={silos.find((s) => s.code === article.silo)}
                onSelect={onSelectArticle}
              />
            ))}
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold">Custom Feeds</h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Combine silos, emotions, categories, and time horizons into reusable news streams.
          </p>
        </div>
        <button
          onClick={() => setCreating((v) => !v)}
          className="gn-accent-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer"
        >
          <Plus className="h-4 w-4" /> {creating ? 'Cancel' : 'New Custom Feed'}
        </button>
      </div>

      {creating && (
        <form onSubmit={handleCreate} className="gn-card p-5 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold mb-1">Feed Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Nordic Tech Optimism"
                className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent outline-none"
                style={{ borderColor: 'var(--border)' }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Description</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional short note"
                className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent outline-none"
                style={{ borderColor: 'var(--border)' }}
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold">Silos (leave empty for all)</div>
            <div className="flex flex-wrap gap-1.5">
              {silos.map((s) => {
                const active = selectedSilos.includes(s.code);
                return (
                  <button
                    type="button"
                    key={s.code}
                    onClick={() => toggleItem(selectedSilos, s.code, setSelectedSilos)}
                    className="rounded-full border px-3 py-1 text-xs font-medium cursor-pointer"
                    style={
                      active
                        ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)', borderColor: 'transparent' }
                        : { borderColor: 'var(--border)' }
                    }
                  >
                    {s.flag} {s.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <div className="text-xs font-semibold">Emotions</div>
              <div className="flex flex-wrap gap-1.5">
                {(['joy', 'fear', 'hate'] as Emotion[]).map((em) => {
                  const active = selectedEmotions.includes(em);
                  return (
                    <button
                      type="button"
                      key={em}
                      onClick={() => toggleItem(selectedEmotions, em, setSelectedEmotions)}
                      className="rounded-full border px-3 py-1 text-xs font-medium cursor-pointer"
                      style={
                        active
                          ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)', borderColor: 'transparent' }
                          : { borderColor: 'var(--border)' }
                      }
                    >
                      {EMOTION_META[em].emoji} {EMOTION_META[em].label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold">Categories</div>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((cat) => {
                  const active = selectedCategories.includes(cat.id);
                  return (
                    <button
                      type="button"
                      key={cat.id}
                      onClick={() => toggleItem(selectedCategories, cat.id, setSelectedCategories)}
                      className="rounded-full border px-3 py-1 text-xs font-medium cursor-pointer"
                      style={
                        active
                          ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)', borderColor: 'transparent' }
                          : { borderColor: 'var(--border)' }
                      }
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold">Time Horizon</div>
              <div className="flex flex-wrap gap-1.5">
                {(['now', 'future', 'past'] as TimeFocus[]).map((tf) => {
                  const active = selectedFoci.includes(tf);
                  return (
                    <button
                      type="button"
                      key={tf}
                      onClick={() => toggleItem(selectedFoci, tf, setSelectedFoci)}
                      className="rounded-full border px-3 py-1 text-xs font-medium uppercase cursor-pointer"
                      style={
                        active
                          ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)', borderColor: 'transparent' }
                          : { borderColor: 'var(--border)' }
                      }
                    >
                      {tf === 'future' ? 'Next' : tf}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {error && <p className="text-xs text-rose-500">{error}</p>}

          <button
            type="submit"
            className="gn-accent-btn px-5 py-2 text-xs font-semibold cursor-pointer"
          >
            Save &amp; Open Feed
          </button>
        </form>
      )}

      {loading ? (
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Loading custom feeds...</p>
      ) : feeds.length === 0 ? (
        <div className="gn-card p-10 text-center space-y-2">
          <Sliders className="h-8 w-8 mx-auto opacity-50" />
          <p className="font-display font-bold">No custom feeds yet</p>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Create your first feed above to slice global news by country, mood, and topic.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {feeds.map((feed) => (
            <div key={feed.id} className="gn-card p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-display text-lg font-bold">{feed.name}</h2>
                  <button
                    onClick={() => handleDelete(feed.id)}
                    className="p-1 opacity-50 hover:opacity-100 cursor-pointer"
                    title="Delete feed"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                {feed.description && (
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {feed.description}
                  </p>
                )}
                <div className="flex flex-wrap gap-1 pt-1">
                  {feed.silos.map((s) => (
                    <span key={s} className="rounded-full gn-muted px-2 py-0.5 text-[10px] font-semibold uppercase">
                      {s}
                    </span>
                  ))}
                  {feed.emotions.map((em) => (
                    <span key={em} className="rounded-full gn-muted px-2 py-0.5 text-[10px] font-semibold uppercase">
                      {EMOTION_META[em]?.emoji} {em}
                    </span>
                  ))}
                  {feed.categories.map((cat) => (
                    <span key={cat} className="rounded-full gn-muted px-2 py-0.5 text-[10px] font-semibold uppercase">
                      {cat}
                    </span>
                  ))}
                </div>
              </div>
              <button
                onClick={() => openFeed(feed)}
                className="gn-accent-btn w-full py-2 text-xs font-semibold cursor-pointer"
              >
                Open Feed
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

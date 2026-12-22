import { useCallback, useEffect, useState } from 'react';
import { Flame, RefreshCw, Shield, X } from 'lucide-react';
import type { AuthUser, CategoryId, Emotion, NewsArticle, Silo, SourceType, ThemeType, TimeFocus } from '../shared/types';
import { CATEGORIES, EMOTION_META } from '../shared/types';
import { api } from './lib/api';
import { formatRelativeTime } from './lib/format';
import { Header, type ViewId } from './components/Header';
import { NewsCard } from './components/NewsCard';
import { ArticleDetailModal } from './components/ArticleDetailModal';
import { SiloDirectory } from './components/SiloDirectory';
import { SourcesView } from './components/SourcesView';
import { SwipeDeck } from './components/SwipeDeck';
import { CustomFeedsView } from './components/CustomFeedsView';
import { PulseStatsView } from './components/PulseStatsView';
import { TipStudioView } from './components/TipStudioView';
import { AdminNewsroom } from './components/AdminNewsroom';

function parseRoute(): { view: ViewId; sourceDomain: string | null } {
  const path = window.location.pathname.replace(/^\/+|\/+$/g, '');
  if (path === 'silos') return { view: 'silos', sourceDomain: null };
  if (path === 'sources') return { view: 'sources', sourceDomain: null };
  if (path.startsWith('sources/')) {
    return { view: 'sources', sourceDomain: decodeURIComponent(path.slice('sources/'.length)) };
  }
  if (path === 'swipe') return { view: 'swipe', sourceDomain: null };
  if (path === 'feeds') return { view: 'feeds', sourceDomain: null };
  if (path === 'pulse') return { view: 'pulse', sourceDomain: null };
  if (path === 'tips') return { view: 'tips', sourceDomain: null };
  if (path === 'admin') return { view: 'admin', sourceDomain: null };
  return { view: 'feed', sourceDomain: null };
}

export function App() {
  const initialRoute = parseRoute();
  const [view, setView] = useState<ViewId>(initialRoute.view);
  const [selectedSourceDomain, setSelectedSourceDomain] = useState<string | null>(initialRoute.sourceDomain);
  const [theme, setTheme] = useState<ThemeType>(() => {
    const saved = localStorage.getItem('gn_theme') as ThemeType | null;
    return saved && ['millennial', 'zoomer', 'boomer'].includes(saved) ? saved : 'millennial';
  });

  const [silos, setSilos] = useState<Silo[]>([]);
  const [favoriteSilos, setFavoriteSilos] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('gn_fav_silos') || '["global","se","us"]');
    } catch {
      return ['global', 'se', 'us'];
    }
  });

  // Filters
  const [activeSilo, setActiveSilo] = useState<string>('all');
  const [activeFocus, setActiveFocus] = useState<'all' | TimeFocus>('all');
  const [activeEmotion, setActiveEmotion] = useState<'all' | Emotion>('all');
  const [activeCategory, setActiveCategory] = useState<'all' | CategoryId>(() => {
    const p = new URLSearchParams(window.location.search).get('category') as CategoryId | null;
    return p && CATEGORIES.some((c) => c.id === p) ? p : 'all';
  });
  const [activeTag, setActiveTag] = useState<string>(
    () => new URLSearchParams(window.location.search).get('tag') || ''
  );
  const [activeSourceDomain, setActiveSourceDomain] = useState<string>(
    () => new URLSearchParams(window.location.search).get('source') || ''
  );
  const [sourceType, setSourceType] = useState<'both' | SourceType>('both');
  const [sort, setSort] = useState<'latest' | 'trending'>('latest');
  const [searchQuery, setSearchQuery] = useState('');

  // Auth
  const [user, setUser] = useState<AuthUser | null>(null);
  const [googleClientId, setGoogleClientId] = useState<string>('');

  // Data
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<NewsArticle | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('gn_theme', theme);
  }, [theme]);

  const navigate = (next: ViewId, sourceDomain: string | null = null) => {
    setView(next);
    setSelectedSourceDomain(next === 'sources' ? sourceDomain : null);
    const targetPath =
      next === 'feed'
        ? '/'
        : next === 'sources' && sourceDomain
          ? `/sources/${encodeURIComponent(sourceDomain)}`
          : `/${next}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const onPop = () => {
      const r = parseRoute();
      setView(r.view);
      setSelectedSourceDomain(r.sourceDomain);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const loadMetadata = useCallback(async () => {
    const [siloRes, healthRes, authRes] = await Promise.all([
      api.getSilos(),
      api.getHealth(),
      api.getAuthMe().catch(() => ({ user: null, googleClientId: '' })),
    ]);
    setSilos(siloRes.silos);
    setLastSyncAt(healthRes.lastSyncAt);
    setUser(authRes.user);
    setGoogleClientId(authRes.googleClientId);
  }, []);

  const handleGoogleCredential = useCallback(async (credential: string) => {
    try {
      const res = await api.loginWithGoogle(credential);
      setUser(res.user);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Google sign-in failed');
    }
  }, []);

  const handleLogout = useCallback(async () => {
    await api.logout().catch(() => {});
    setUser(null);
  }, []);

  const loadArticles = useCallback(async (append = false, currentOffset = 0) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    try {
      const res = await api.getArticles({
        silo: activeSilo !== 'all' ? activeSilo : undefined,
        timeFocus: activeFocus !== 'all' ? activeFocus : undefined,
        emotion: activeEmotion !== 'all' ? activeEmotion : undefined,
        category: activeCategory !== 'all' ? activeCategory : undefined,
        tag: activeTag || undefined,
        sourceDomain: activeSourceDomain || undefined,
        sourceType: sourceType !== 'both' ? sourceType : undefined,
        q: searchQuery.trim() || undefined,
        sort,
        limit: 42,
        offset: currentOffset,
      });
      setArticles((prev) => (append ? [...prev, ...res.articles] : res.articles));
      setTotal(res.total);
    } catch (err) {
      console.error('Failed to load articles:', err);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [activeSilo, activeFocus, activeEmotion, activeCategory, activeTag, activeSourceDomain, sourceType, searchQuery, sort]);

  const applyFeedFilter = (opts: { sourceDomain?: string; category?: CategoryId; tag?: string }) => {
    setActiveSilo('all');
    setActiveFocus('all');
    setActiveEmotion('all');
    setActiveCategory(opts.category ?? 'all');
    setActiveTag(opts.tag ?? '');
    setActiveSourceDomain(opts.sourceDomain ?? '');
    setSearchQuery('');
    const params = new URLSearchParams();
    if (opts.category) params.set('category', opts.category);
    if (opts.tag) params.set('tag', opts.tag);
    if (opts.sourceDomain) params.set('source', opts.sourceDomain);
    const qs = params.toString();
    setView('feed');
    setSelectedSourceDomain(null);
    window.history.pushState({}, '', qs ? `/?${qs}` : '/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadArticles();
    }, searchQuery ? 220 : 0);
    return () => clearTimeout(timer);
  }, [loadArticles, searchQuery]);

  const toggleFavoriteSilo = (code: string) => {
    setFavoriteSilos((prev) => {
      const next = prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code];
      localStorage.setItem('gn_fav_silos', JSON.stringify(next));
      return next;
    });
  };

  const orderedSilos = [...silos].sort((a, b) => {
    const af = favoriteSilos.includes(a.code) ? 1 : 0;
    const bf = favoriteSilos.includes(b.code) ? 1 : 0;
    if (af !== bf) return bf - af;
    return b.priority - a.priority;
  });

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        activeView={view}
        onNavigate={navigate}
        theme={theme}
        onThemeChange={setTheme}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        user={user}
        googleClientId={googleClientId}
        onGoogleCredential={handleGoogleCredential}
        onLogout={handleLogout}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 space-y-6">
        {view === 'feed' && (
          <>
            {/* Duality + Filters Hero Strip */}
            <section className="gn-card p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Duality Toggle: All / Now / Next / Archive */}
                <div
                  className="inline-flex items-center rounded-xl p-1 border"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-muted)' }}
                >
                  {(
                    [
                      ['all', 'All Time'],
                      ['now', 'Now'],
                      ['future', 'Next'],
                      ['past', 'Archive'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      onClick={() => setActiveFocus(id)}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
                      style={
                        activeFocus === id
                          ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }
                          : { color: 'var(--text-muted)' }
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {/* Source & Sort */}
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    className="inline-flex items-center rounded-lg p-0.5 border text-xs"
                    style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-muted)' }}
                  >
                    {(
                      [
                        ['both', 'All Sources'],
                        ['mainstream', 'Wires'],
                        ['citizen', 'Citizen'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        onClick={() => setSourceType(id)}
                        className="px-2.5 py-1 rounded-md font-medium cursor-pointer"
                        style={
                          sourceType === id
                            ? { backgroundColor: 'var(--surface)', color: 'var(--text)' }
                            : { color: 'var(--text-muted)' }
                        }
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <button
                    onClick={() => setSort((s) => (s === 'latest' ? 'trending' : 'latest'))}
                    className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    style={{
                      borderColor: 'var(--border)',
                      color: sort === 'trending' ? 'var(--accent)' : 'var(--text-muted)',
                    }}
                  >
                    <Flame className="h-3.5 w-3.5" />
                    {sort === 'trending' ? 'Trending' : 'Latest'}
                  </button>

                  <button
                    onClick={() => loadArticles()}
                    className="rounded-lg border p-1.5 cursor-pointer hover:opacity-75"
                    style={{ borderColor: 'var(--border)' }}
                    title="Refresh feed"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Silo Strip */}
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
                <button
                  onClick={() => setActiveSilo('all')}
                  className="shrink-0 rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer"
                  style={
                    activeSilo === 'all'
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)', borderColor: 'transparent' }
                      : { borderColor: 'var(--border)', color: 'var(--text-muted)' }
                  }
                >
                  🌍 All Silos
                </button>
                {orderedSilos.map((s) => (
                  <button
                    key={s.code}
                    onClick={() => setActiveSilo(s.code)}
                    className="shrink-0 rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer"
                    style={
                      activeSilo === s.code
                        ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)', borderColor: 'transparent' }
                        : { borderColor: 'var(--border)', color: 'var(--text-muted)' }
                    }
                  >
                    {s.flag} {s.name}
                    {typeof s.articleCount === 'number' && s.articleCount > 0 ? ` (${s.articleCount})` : ''}
                  </button>
                ))}
              </div>

              {/* Emotion + Category Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t" style={{ borderColor: 'var(--border)' }}>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => setActiveEmotion('all')}
                    className="rounded-full px-2.5 py-1 text-xs font-semibold cursor-pointer"
                    style={
                      activeEmotion === 'all'
                        ? { backgroundColor: 'var(--text)', color: 'var(--bg)' }
                        : { color: 'var(--text-muted)' }
                    }
                  >
                    All Moods
                  </button>
                  {(['joy', 'fear', 'hate'] as Emotion[]).map((em) => (
                    <button
                      key={em}
                      onClick={() => setActiveEmotion(activeEmotion === em ? 'all' : em)}
                      className="rounded-full px-2.5 py-1 text-xs font-semibold cursor-pointer"
                      style={
                        activeEmotion === em
                          ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }
                          : { color: 'var(--text-muted)' }
                      }
                    >
                      {EMOTION_META[em].emoji} {EMOTION_META[em].label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <button
                    onClick={() => setActiveCategory('all')}
                    className="rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer"
                    style={
                      activeCategory === 'all'
                        ? { backgroundColor: 'var(--surface-muted)', color: 'var(--text)' }
                        : { color: 'var(--text-muted)' }
                    }
                  >
                    All Topics
                  </button>
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      onClick={() => setActiveCategory(activeCategory === cat.id ? 'all' : cat.id)}
                      className="rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer"
                      style={
                        activeCategory === cat.id
                          ? { backgroundColor: 'var(--surface-muted)', color: 'var(--text)' }
                          : { color: 'var(--text-muted)' }
                      }
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Results summary & active tag/source chips */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
              <div className="flex flex-wrap items-center gap-2">
                <span>
                  Showing <strong>{articles.length}</strong> of <strong>{total}</strong> stories
                  {searchQuery ? ` matching "${searchQuery}"` : ''}
                </span>
                {activeTag && (
                  <button
                    type="button"
                    onClick={() => setActiveTag('')}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold cursor-pointer"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    #{activeTag} <X className="h-3 w-3" />
                  </button>
                )}
                {activeSourceDomain && (
                  <button
                    type="button"
                    onClick={() => setActiveSourceDomain('')}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold cursor-pointer"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    source: {activeSourceDomain} <X className="h-3 w-3" />
                  </button>
                )}
              </div>
              {lastSyncAt && <span>Wire updated {formatRelativeTime(lastSyncAt)}</span>}
            </div>

            {/* Article Grid */}
            {loading && articles.length === 0 ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="gn-card h-72 animate-pulse gn-muted" />
                ))}
              </div>
            ) : articles.length === 0 ? (
              <div className="gn-card p-12 text-center space-y-3">
                <h2 className="font-display text-xl font-bold">No stories match these filters</h2>
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  Try resetting your filters or switching to All Silos.
                </p>
                <button
                  onClick={() => {
                    setActiveSilo('all');
                    setActiveFocus('all');
                    setActiveEmotion('all');
                    setActiveCategory('all');
                    setActiveTag('');
                    setActiveSourceDomain('');
                    setSourceType('both');
                    setSearchQuery('');
                  }}
                  className="gn-accent-btn px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {articles.map((article) => (
                    <NewsCard
                      key={article.id}
                      article={article}
                      silo={silos.find((s) => s.code === article.silo)}
                      onSelect={setSelectedArticle}
                      onSelectSource={(domain) => navigate('sources', domain)}
                      onSelectTag={(tag) => applyFeedFilter({ tag })}
                    />
                  ))}
                </div>
                {articles.length < total && (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      disabled={loadingMore}
                      onClick={() => loadArticles(true, articles.length)}
                      className="gn-card px-6 py-2.5 text-xs font-semibold hover:opacity-80 disabled:opacity-50 cursor-pointer"
                    >
                      {loadingMore
                        ? 'Loading more...'
                        : `Load more stories (${total - articles.length} remaining)`}
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {view === 'silos' && (
          <SiloDirectory
            silos={silos}
            favoriteSilos={favoriteSilos}
            onToggleFavorite={toggleFavoriteSilo}
            onSelectSilo={(code) => {
              setActiveSilo(code);
              navigate('feed');
            }}
          />
        )}

        {view === 'sources' && (
          <SourcesView
            selectedDomain={selectedSourceDomain}
            silos={silos}
            onSelectDomain={(domain) => navigate('sources', domain)}
            onSelectArticle={setSelectedArticle}
            onFilterFeed={applyFeedFilter}
          />
        )}

        {view === 'swipe' && (
          <SwipeDeck
            articles={articles}
            silos={silos}
            onOpenArticle={setSelectedArticle}
          />
        )}

        {view === 'feeds' && (
          <CustomFeedsView silos={silos} onSelectArticle={setSelectedArticle} />
        )}

        {view === 'pulse' && (
          <PulseStatsView silos={silos} onSelectArticle={setSelectedArticle} />
        )}

        {view === 'tips' && <TipStudioView silos={silos} />}

        {view === 'admin' && (
          <AdminNewsroom
            silos={silos}
            user={user}
            googleClientId={googleClientId}
            onGoogleCredential={handleGoogleCredential}
            onLogout={handleLogout}
            onDataChanged={() => {
              loadMetadata();
              loadArticles();
            }}
          />
        )}
      </main>

      {/* Footer */}
      <footer
        className="mt-12 border-t py-6 text-xs"
        style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-2">
            <span className="font-brand font-bold tracking-wider" style={{ color: 'var(--text)' }}>
              GLOBALNEWS
            </span>
            <span>v3.0 · The Duality of Now and Next</span>
          </div>
          <div className="flex items-center gap-4">
            <span>Hosted on Cloudflare Workers &amp; D1</span>
            <button
              onClick={() => navigate('admin')}
              className="inline-flex items-center gap-1 hover:underline cursor-pointer"
            >
              <Shield className="h-3 w-3" /> Newsroom
            </button>
          </div>
        </div>
      </footer>

      {selectedArticle && (
        <ArticleDetailModal
          articleId={selectedArticle.id}
          initialArticle={selectedArticle}
          silos={silos}
          onClose={() => setSelectedArticle(null)}
          onSelectSource={(domain) => navigate('sources', domain)}
          onSelectTag={(tag) => applyFeedFilter({ tag })}
          onSelectCategory={(category) => applyFeedFilter({ category })}
          onArticleUpdated={(updated) => {
            setArticles((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
          }}
        />
      )}
    </div>
  );
}

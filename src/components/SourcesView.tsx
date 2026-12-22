import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  Scale,
  Search,
  Tag,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Emotion, NewsArticle, Silo, SourceBreakdown, SourceSummary } from '../../shared/types';
import { EMOTION_META } from '../../shared/types';
import { api } from '../lib/api';
import { formatRelativeTime } from '../lib/format';
import { EmotionBadge } from './EmotionBadge';
import { NewsCard } from './NewsCard';

const EMOTION_COLORS: Record<Emotion, string> = {
  joy: '#10b981',
  fear: '#f59e0b',
  hate: '#f43f5e',
};

function MoodBar({ pcts }: { pcts: Record<Emotion, number> }) {
  return (
    <div className="space-y-1.5">
      <div className="flex h-2.5 w-full overflow-hidden rounded-full gn-muted">
        {pcts.joy > 0 && (
          <div style={{ width: `${pcts.joy}%`, backgroundColor: EMOTION_COLORS.joy }} title={`Joy ${pcts.joy}%`} />
        )}
        {pcts.fear > 0 && (
          <div style={{ width: `${pcts.fear}%`, backgroundColor: EMOTION_COLORS.fear }} title={`Fear ${pcts.fear}%`} />
        )}
        {pcts.hate > 0 && (
          <div style={{ width: `${pcts.hate}%`, backgroundColor: EMOTION_COLORS.hate }} title={`Conflict ${pcts.hate}%`} />
        )}
      </div>
      <div className="flex items-center justify-between text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
        <span className="text-emerald-600 dark:text-emerald-400">✨ Joy {pcts.joy}%</span>
        <span className="text-amber-600 dark:text-amber-400">⚡ Fear {pcts.fear}%</span>
        <span className="text-rose-600 dark:text-rose-400">🔥 Conflict {pcts.hate}%</span>
      </div>
    </div>
  );
}

export function SourcesView({
  selectedDomain,
  silos,
  onSelectDomain,
  onSelectArticle,
  onFilterFeed,
}: {
  selectedDomain: string | null;
  silos: Silo[];
  onSelectDomain: (domain: string | null) => void;
  onSelectArticle: (article: NewsArticle) => void;
  onFilterFeed?: (opts: { sourceDomain?: string; category?: NewsArticle['category']; tag?: string }) => void;
}) {
  const [sources, setSources] = useState<SourceSummary[]>([]);
  const [totals, setTotals] = useState<{ all: number; day: number; month: number; year: number } | null>(null);
  const [breakdown, setBreakdown] = useState<SourceBreakdown | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');
  const [sortBy, setSortBy] = useState<'articles' | 'fear' | 'hate' | 'joy'>('articles');

  useEffect(() => {
    if (selectedDomain) {
      setLoading(true);
      setBreakdown(null);
      api
        .getSourceBreakdown(selectedDomain)
        .then(setBreakdown)
        .catch(() => setBreakdown(null))
        .finally(() => setLoading(false));
    } else {
      setLoading(true);
      api
        .getSources()
        .then((res) => {
          setSources(res.sources);
          setTotals(res.totals);
        })
        .finally(() => setLoading(false));
    }
  }, [selectedDomain]);

  // ==================== SINGLE SOURCE CRITICAL BREAKDOWN ====================
  if (selectedDomain) {
    if (loading) {
      return (
        <div className="gn-card p-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          Analyzing {selectedDomain}...
        </div>
      );
    }

    if (!breakdown) {
      return (
        <div className="gn-card p-10 text-center space-y-3">
          <p className="font-display text-lg font-bold">Source "{selectedDomain}" not found</p>
          <button
            onClick={() => onSelectDomain(null)}
            className="gn-accent-btn px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            Back to All Sources
          </button>
        </div>
      );
    }

    const emotionChartData = (['joy', 'fear', 'hate'] as Emotion[]).map((em) => ({
      key: em,
      name: EMOTION_META[em].label,
      value: breakdown.emotions[em],
      pct: breakdown.emotionPercentages[em],
      delta: Math.round((breakdown.emotionPercentages[em] - breakdown.globalEmotionBaseline[em]) * 10) / 10,
    }));

    return (
      <section className="space-y-6">
        {/* Header */}
        <div className="space-y-2">
          <button
            onClick={() => onSelectDomain(null)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline cursor-pointer"
            style={{ color: 'var(--accent)' }}
          >
            <ArrowLeft className="h-3.5 w-3.5" /> All Tracked Sources
          </button>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-2xl sm:text-3xl font-bold">{breakdown.domain}</h1>
                <EmotionBadge emotion={breakdown.dominantEmotion} />
              </div>
              <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Primary outlet label: <strong>{breakdown.displayName}</strong>
                {breakdown.latestPublishedAt && (
                  <> · Latest article {formatRelativeTime(breakdown.latestPublishedAt)}</>
                )}
              </p>
            </div>
            <a
              href={`https://${breakdown.domain}`}
              target="_blank"
              rel="noopener noreferrer"
              className="gn-card inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold hover:opacity-80"
            >
              Visit {breakdown.domain} <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        {/* Critical Editorial Assessment Banner */}
        <div className="gn-card p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
            <Scale className="h-4 w-4" /> Critical Editorial Overview
          </div>
          <p className="font-display text-lg font-bold">{breakdown.editorialVerdict}</p>
          <MoodBar pcts={breakdown.emotionPercentages} />
          <div className="flex flex-wrap gap-3 pt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            {emotionChartData.map((d) => (
              <span key={d.key}>
                {d.name}:{' '}
                <strong style={{ color: 'var(--text)' }}>
                  {d.delta > 0 ? `+${d.delta}%` : `${d.delta}%`}
                </strong>{' '}
                vs global avg ({breakdown.globalEmotionBaseline[d.key]}%)
              </span>
            ))}
          </div>
        </div>

        {/* Share of Recorded News: Day / Month / Year / All Time */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              ['Today (UTC)', breakdown.day],
              ['This Month', breakdown.month],
              ['This Year', breakdown.year],
              [
                'All Recorded',
                {
                  count: breakdown.totalArticles,
                  totalAllSources: Math.round(
                    breakdown.percentageOfAll > 0
                      ? (breakdown.totalArticles * 100) / breakdown.percentageOfAll
                      : breakdown.totalArticles
                  ),
                  percentage: breakdown.percentageOfAll,
                },
              ],
            ] as const
          ).map(([label, stat]) => (
            <div key={label} className="gn-card p-4 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                {label}
              </div>
              <div className="flex items-baseline justify-between">
                <span className="font-display text-2xl font-bold">{stat.count}</span>
                <span
                  className="rounded-full px-2.5 py-0.5 text-xs font-bold"
                  style={{ backgroundColor: 'var(--surface-muted)', color: 'var(--accent)' }}
                >
                  {stat.percentage}% of all
                </span>
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                out of {stat.totalAllSources} total recorded
              </div>
            </div>
          ))}
        </div>

        {/* Mood + Time Horizon + Daily Trend */}
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="gn-card p-5 space-y-3">
            <h2 className="font-display text-lg font-bold">Mood Breakdown</h2>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={emotionChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    {emotionChartData.map((entry) => (
                      <Cell key={entry.key} fill={EMOTION_COLORS[entry.key]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              {emotionChartData.map((e) => (
                <div key={e.key} className="rounded-lg gn-muted p-2">
                  <div className="font-semibold">{e.name}</div>
                  <div className="font-display text-base font-bold">
                    {e.value} <span className="text-[11px] font-normal">({e.pct}%)</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="gn-card p-5 space-y-3">
            <h2 className="font-display text-lg font-bold flex items-center gap-2">
              <TrendingUp className="h-4 w-4" /> Daily Output &amp; Tone (Last 14 Days)
            </h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={breakdown.dailyTrend}>
                  <XAxis dataKey="date" tickFormatter={(d) => String(d).slice(5)} tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="joy" stackId="a" fill={EMOTION_COLORS.joy} name="Joy" />
                  <Bar dataKey="fear" stackId="a" fill={EMOTION_COLORS.fear} name="Fear" />
                  <Bar dataKey="hate" stackId="a" fill={EMOTION_COLORS.hate} name="Conflict" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Time Horizon + Categories + Silos + Tags */}
        <div className="grid gap-4 md:grid-cols-3">
          {/* Time Focus */}
          <div className="gn-card p-5 space-y-3">
            <h2 className="font-display text-base font-bold">Time Horizon</h2>
            <div className="space-y-2.5">
              {breakdown.byTimeFocus.map((tf) => (
                <div key={tf.timeFocus} className="space-y-1">
                  <div className="flex justify-between text-xs font-medium">
                    <span className="uppercase">
                      {tf.timeFocus === 'future' ? 'Next (Forecast)' : tf.timeFocus === 'past' ? 'Archive' : 'Now'}
                    </span>
                    <span>
                      {tf.count} ({tf.percentage}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full gn-muted overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${tf.percentage}%`, backgroundColor: 'var(--accent)' }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Categories & Silos */}
          <div className="gn-card p-5 space-y-3">
            <h2 className="font-display text-base font-bold">Topics &amp; Silo Reach</h2>
            <div className="space-y-2">
              {breakdown.byCategory.map((c) => (
                <button
                  type="button"
                  key={c.category}
                  onClick={() => onFilterFeed?.({ sourceDomain: breakdown.domain, category: c.category })}
                  className="w-full flex items-center justify-between text-xs hover:underline cursor-pointer"
                >
                  <span className="capitalize font-medium">{c.category}</span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    <strong>{c.count}</strong> ({c.percentage}%)
                  </span>
                </button>
              ))}
            </div>
            <div className="border-t pt-2.5 flex flex-wrap gap-1.5" style={{ borderColor: 'var(--border)' }}>
              {breakdown.bySilo.map((s) => (
                <span key={s.code} className="rounded-full gn-muted px-2.5 py-0.5 text-[11px] font-medium">
                  {s.flag} {s.name}: {s.count} ({s.percentage}%)
                </span>
              ))}
            </div>
          </div>

          {/* Top Tags */}
          <div className="gn-card p-5 space-y-3">
            <h2 className="font-display text-base font-bold flex items-center gap-1.5">
              <Tag className="h-4 w-4" /> Top Tags
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {breakdown.topTags.map((t) => (
                <button
                  type="button"
                  key={t.tag}
                  onClick={() => onFilterFeed?.({ sourceDomain: breakdown.domain, tag: t.tag })}
                  title={`View all #${t.tag} articles from ${breakdown.domain}`}
                  className="rounded-full border px-2.5 py-1 text-xs font-medium hover:underline cursor-pointer"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-muted)' }}
                >
                  #{t.tag} <span style={{ color: 'var(--text-muted)' }}>({t.count} · {t.percentage}%)</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Recent Articles from this source */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">
              Recent Articles from {breakdown.domain}
            </h2>
            {onFilterFeed && (
              <button
                type="button"
                onClick={() => onFilterFeed({ sourceDomain: breakdown.domain })}
                className="text-xs font-semibold hover:underline cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                Browse all {breakdown.totalArticles} articles →
              </button>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {breakdown.recentArticles.map((article) => (
              <NewsCard
                key={article.id}
                article={article}
                silo={silos.find((s) => s.code === article.silo)}
                onSelect={onSelectArticle}
                onSelectTag={(tag) => onFilterFeed?.({ tag })}
              />
            ))}
          </div>
        </div>
      </section>
    );
  }

  // ==================== ALL SOURCES DIRECTORY ====================
  const filtered = sources
    .filter(
      (s) =>
        !filter.trim() ||
        s.domain.toLowerCase().includes(filter.toLowerCase()) ||
        s.displayName.toLowerCase().includes(filter.toLowerCase())
    )
    .sort((a, b) => {
      if (sortBy === 'fear') return b.emotionPercentages.fear - a.emotionPercentages.fear;
      if (sortBy === 'hate') return b.emotionPercentages.hate - a.emotionPercentages.hate;
      if (sortBy === 'joy') return b.emotionPercentages.joy - a.emotionPercentages.joy;
      return b.totalArticles - a.totalArticles;
    });

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold">Source Accountability</h1>
          <p className="text-sm max-w-2xl" style={{ color: 'var(--text-muted)' }}>
            Critical overview of every tracked news outlet — volume share by day, month, and year, plus whether each source promotes fear, conflict, or joy-based reporting.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
          >
            <Search className="h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter source (e.g. svt.se)..."
              className="w-44 bg-transparent text-xs outline-none"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="rounded-lg border px-2.5 py-1.5 text-xs font-semibold"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
          >
            <option value="articles">Sort: Most Articles</option>
            <option value="fear">Sort: Highest Fear %</option>
            <option value="hate">Sort: Highest Conflict %</option>
            <option value="joy">Sort: Highest Joy %</option>
          </select>
        </div>
      </div>

      {totals && (
        <div className="flex flex-wrap gap-3 text-xs" style={{ color: 'var(--text-muted)' }}>
          <span>Tracked outlets: <strong>{sources.length}</strong></span>
          <span>·</span>
          <span>Today: <strong>{totals.day}</strong> articles</span>
          <span>·</span>
          <span>This Month: <strong>{totals.month}</strong></span>
          <span>·</span>
          <span>This Year: <strong>{totals.year}</strong></span>
        </div>
      )}

      {loading ? (
        <div className="gn-card p-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          Loading source accountability data...
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((s) => (
            <div
              key={s.domain}
              onClick={() => onSelectDomain(s.domain)}
              className="gn-card p-5 flex flex-col justify-between gap-4 cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-display text-lg font-bold truncate">{s.domain}</h2>
                    <div className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                      {s.displayName} · <strong>{s.totalArticles}</strong> articles ({s.percentageOfAll}%)
                    </div>
                  </div>
                  <EmotionBadge emotion={s.dominantEmotion} size="xs" />
                </div>

                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {s.editorialVerdict}
                </p>

                <MoodBar pcts={s.emotionPercentages} />
              </div>

              <div
                className="grid grid-cols-3 gap-2 border-t pt-3 text-center text-[11px]"
                style={{ borderColor: 'var(--border)' }}
              >
                <div>
                  <div style={{ color: 'var(--text-muted)' }}>Day</div>
                  <div className="font-bold">
                    {s.day.count} ({s.day.percentage}%)
                  </div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)' }}>Month</div>
                  <div className="font-bold">
                    {s.month.count} ({s.month.percentage}%)
                  </div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)' }}>Year</div>
                  <div className="font-bold">
                    {s.year.count} ({s.year.percentage}%)
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
